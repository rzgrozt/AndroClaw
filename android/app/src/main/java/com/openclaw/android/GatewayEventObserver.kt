package com.openclaw.android

import android.content.Context
import com.google.gson.Gson
import com.google.gson.JsonObject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.io.File
import java.io.IOException
import java.util.UUID
import java.util.concurrent.TimeUnit

/** Read-only native observer using signed device authentication on the private loopback Gateway. */
internal class GatewayEventObserver(
    private val context: Context,
    private val scope: CoroutineScope,
    private val notices: AssistantNotifications,
) {
    private var job: Job? = null
    private val client =
        OkHttpClient
            .Builder()
            .retryOnConnectionFailure(
                false,
            ).pingInterval(PING_SECONDS, TimeUnit.SECONDS)
            .build()

    @Synchronized fun ready(value: Boolean) {
        val wanted = value && notices.settings().enabled && notices.allowed()
        if (!wanted) {
            job?.cancel()
            job = null
            snapshot = Status()
            return
        }
        if (job?.isActive == true) return
        job = scope.launch { observe() }
    }

    private suspend fun observe() {
        var backoff = INITIAL_BACKOFF_MS
        while (currentCoroutineContext().isActive) {
            val started = System.currentTimeMillis()
            try {
                connection()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                snapshot = Status("reconnecting", false, snapshot.lastEventAtMs)
            }
            if (System.currentTimeMillis() - started > STABLE_MS) backoff = INITIAL_BACKOFF_MS
            delay(backoff)
            backoff = (backoff * 2).coerceAtMost(MAX_BACKOFF_MS)
        }
    }

    private suspend fun connection() {
        val inbox = Channel<String>(INBOX_CAPACITY)
        val listener =
            object : WebSocketListener() {
                override fun onMessage(
                    webSocket: WebSocket,
                    text: String,
                ) {
                    if (text.length > MAX_FRAME_CHARS ||
                        inbox.trySend(text).isFailure
                    ) {
                        inbox.close(IOException("Event stream needs resynchronization"))
                        webSocket.cancel()
                    }
                }

                override fun onFailure(
                    webSocket: WebSocket,
                    t: Throwable,
                    response: Response?,
                ) {
                    inbox.close(IOException("Local event connection closed"))
                }

                override fun onClosed(
                    webSocket: WebSocket,
                    code: Int,
                    reason: String,
                ) {
                    inbox.close()
                }

                override fun onClosing(
                    webSocket: WebSocket,
                    code: Int,
                    reason: String,
                ) {
                    webSocket.close(code, null)
                    inbox.close()
                }
            }
        val socket =
            client.newWebSocket(
                Request
                    .Builder()
                    .url("ws://127.0.0.1:18789")
                    .header("Origin", TrustedAppContent.ORIGIN)
                    .build(),
                listener,
            )
        try {
            val session = EventSession(context, socket, notices)
            withTimeout(HANDSHAKE_MS) {
                while (!session.connected) session.receive(inbox.receive())
            }
            snapshot = Status("connected", true, snapshot.lastEventAtMs)
            while (currentCoroutineContext().isActive) {
                withTimeout(IDLE_TIMEOUT_MS) { session.receive(inbox.receive()) }
            }
        } finally {
            socket.cancel()
            inbox.close()
        }
    }

    fun close() {
        job?.cancel()
        client.dispatcher.executorService.shutdown()
        client.connectionPool.evictAll()
        snapshot =
            Status()
    }

    data class Status(
        val phase: String = "offline",
        val connected: Boolean = false,
        val lastEventAtMs: Long = 0,
    )

    companion object {
        @Volatile var snapshot = Status()
            private set
        private const val MIN_PROTOCOL = 3
        private const val MAX_PROTOCOL = 4
        private const val SESSION_LIMIT = 100
        private const val CRON_LIMIT = 50
        private const val PING_SECONDS = 30L
        private const val INITIAL_BACKOFF_MS = 2_000L
        private const val MAX_BACKOFF_MS = 60_000L
        private const val STABLE_MS = 30_000L
        private const val HANDSHAKE_MS = 20_000L
        private const val IDLE_TIMEOUT_MS = 90_000L
        private const val INBOX_CAPACITY = 128
        private const val MAX_FRAME_CHARS = 1_048_576
        private val READ_METHODS =
            setOf("exec.approval.list", "sessions.subscribe", "sessions.list", "cron.runs", "chat.history")
    }

    private class EventSession(
        private val context: Context,
        private val socket: WebSocket,
        private val notices: AssistantNotifications,
    ) {
        var connected = false

        private data class Pending(
            val method: String,
            val notice: AssistantNotice?,
        )

        private val pending = mutableMapOf<String, Pending>()
        private var sequence: Long? = null

        fun receive(text: String) {
            val frame = Gson().fromJson(text, JsonObject::class.java)
            val payload = frame.get("payload")
            when (frame.text("type")) {
                "res" -> response(frame, payload)
                "event" -> eventFrame(frame, payload)
            }
        }

        private fun response(
            frame: JsonObject,
            payload: com.google.gson.JsonElement?,
        ) {
            val request = pending.remove(frame.text("id") ?: return) ?: return
            if (frame.get("ok")?.asBoolean != true) throw IOException("Notification API is unavailable")
            if (request.method == "connect") {
                val granted =
                    payload
                        ?.takeIf {
                            it.isJsonObject
                        }?.asJsonObject
                        ?.objectOrNull("auth")
                        ?.getAsJsonArray("scopes")
                        ?.map { it.asString }
                        .orEmpty()
                check(NativeDeviceSigner.SCOPES.all { it in granted }) { "Notification scopes were not granted" }
                connected = true
                hydrate()
            } else {
                recover(request, payload)
            }
        }

        private fun eventFrame(
            frame: JsonObject,
            payload: com.google.gson.JsonElement?,
        ) {
            val name = frame.text("event") ?: return
            if (name == "connect.challenge" && !connected) {
                authenticate(payload?.takeIf { it.isJsonObject }?.asJsonObject?.text("nonce") ?: return)
                return
            }
            if (!connected) return
            val next = frame.long("seq")
            if (next != null && sequence != null && next > sequence!! + 1) hydrate()
            if (next != null) sequence = next
            snapshot = Status("connected", true, System.currentTimeMillis())
            if (payload?.isJsonObject == true) event(name, payload.asJsonObject)
        }

        private fun authenticate(nonce: String) {
            val config =
                Gson().fromJson(
                    File(context.filesDir, "home/.openclaw/openclaw.json").readText(),
                    JsonObject::class.java,
                )
            val auth =
                config.getAsJsonObject("gateway")?.getAsJsonObject("auth")
                    ?: throw IOException("Missing local authentication")
            val credentials =
                JsonObject().apply {
                    auth.text("token")?.let { addProperty("token", it) }
                    auth.text("password")?.let { addProperty("password", it) }
                }
            check(credentials.size() > 0)
            request(
                "connect",
                JsonObject().apply {
                    addProperty("minProtocol", MIN_PROTOCOL)
                    addProperty("maxProtocol", MAX_PROTOCOL)
                    add(
                        "client",
                        Gson().toJsonTree(
                            mapOf(
                                "id" to NativeDeviceSigner.CLIENT_ID,
                                "version" to BuildConfig.VERSION_NAME,
                                "platform" to "android",
                                "deviceFamily" to "Android",
                                "mode" to NativeDeviceSigner.CLIENT_MODE,
                            ),
                        ),
                    )
                    addProperty("role", "operator")
                    add("scopes", Gson().toJsonTree(NativeDeviceSigner.SCOPES))
                    add("caps", Gson().toJsonTree(listOf("approvals", "health-summary")))
                    add("auth", credentials)
                    add(
                        "device",
                        Gson().toJsonTree(NativeDeviceIdentity(context).device(nonce, credentials.text("token"))),
                    )
                },
            )
        }

        private fun hydrate() {
            request("exec.approval.list")
            request("sessions.subscribe")
            request("sessions.list", Gson().toJsonTree(mapOf("limit" to SESSION_LIMIT)).asJsonObject)
            request("cron.runs", Gson().toJsonTree(mapOf("limit" to CRON_LIMIT)).asJsonObject)
        }

        private fun recover(
            request: Pending,
            payload: com.google.gson.JsonElement?,
        ) {
            if (request.method == "exec.approval.list" && payload?.isJsonArray == true) {
                payload.asJsonArray.forEach { item ->
                    if (item.isJsonObject) {
                        NotificationEvents
                            .approval(
                                item.asJsonObject,
                                System.currentTimeMillis(),
                            )?.let(notices::deliver)
                    }
                }
            }
            if (payload?.isJsonObject != true) return
            val data = payload.asJsonObject
            when (request.method) {
                "chat.history" -> recoverReply(request.notice, data)
                "sessions.list" ->
                    data.getAsJsonArray("sessions")?.forEach { item ->
                        if (item.isJsonObject) {
                            NotificationEvents
                                .session(
                                    item.asJsonObject,
                                    notices.since,
                                )?.let(::deliver)
                        }
                    }
                "cron.runs" -> recoverCron(data)
            }
        }

        private fun recoverReply(
            notice: AssistantNotice?,
            payload: JsonObject,
        ) {
            if (notice == null) return
            val last = payload.getAsJsonArray("messages")?.lastOrNull()
            if (last?.isJsonObject == true && NotificationEvents.hasReply(last.asJsonObject)) {
                notices.deliver(notice)
            } else {
                notices.remember(notice)
            }
        }

        private fun recoverCron(data: JsonObject) {
            data.getAsJsonArray("entries")?.forEach { item ->
                if (item.isJsonObject && (item.asJsonObject.long("ts") ?: 0) >= notices.since) {
                    NotificationEvents.cron(item.asJsonObject)?.let(notices::deliver)
                }
            }
        }

        private fun event(
            name: String,
            payload: JsonObject,
        ) {
            if (name == "exec.approval.resolved") payload.text("id")?.let(notices::cancelApproval)
            NotificationEvents.from(name, payload, System.currentTimeMillis(), notices.since)?.let(::deliver)
        }

        private fun deliver(notice: AssistantNotice) {
            if (notices.hasSeen(notice)) return
            if (notice.kind ==
                "replies"
            ) {
                request(
                    "chat.history",
                    Gson()
                        .toJsonTree(
                            mapOf(
                                "sessionKey" to notice.route.sessionKey,
                                "limit" to 1,
                            ),
                        ).asJsonObject,
                    notice,
                )
            } else {
                notices.deliver(notice)
            }
        }

        private fun request(
            method: String,
            params: JsonObject = JsonObject(),
            notice: AssistantNotice? = null,
        ) {
            require(method == "connect" || method in READ_METHODS)
            if (pending.values.any { it.method == method && it.notice?.id == notice?.id }) return
            val id = UUID.randomUUID().toString()
            pending[id] = Pending(method, notice)
            check(
                socket.send(Gson().toJson(mapOf("type" to "req", "id" to id, "method" to method, "params" to params))),
            )
        }
    }
}
