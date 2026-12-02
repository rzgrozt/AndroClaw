package com.openclaw.android.compose.gateway

import com.google.gson.JsonElement
import com.google.gson.JsonNull
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.openclaw.android.TrustedAppContent
import com.openclaw.android.compose.data.NativeUiStore
import com.openclaw.android.compose.data.array
import com.openclaw.android.compose.data.bool
import com.openclaw.android.compose.data.json
import com.openclaw.android.compose.data.number
import com.openclaw.android.compose.data.obj
import com.openclaw.android.compose.data.text
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.io.Closeable
import java.io.IOException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/** Foreground interactive connection. Requests are never replayed after a transport failure. */
internal class LoopbackGatewayClient(
    private val scope: CoroutineScope,
    private val store: NativeUiStore,
    private val credentials: suspend () -> GatewayCredentials,
    private val client: OkHttpClient = OkHttpClient.Builder().pingInterval(30, TimeUnit.SECONDS).build(),
) : GatewayClient,
    Closeable {
    private val mutableState = MutableStateFlow(GatewayState())
    override val state = mutableState.asStateFlow()
    private val mutableEvents = MutableSharedFlow<GatewayEvent>(extraBufferCapacity = 128)
    override val events = mutableEvents.asSharedFlow()
    private val pending = ConcurrentHashMap<String, CompletableDeferred<JsonElement>>()
    private var connection: Job? = null

    @Volatile private var socket: WebSocket? = null
    private var retryDeviceToken = false
    private var tokenRetryUsed = false
    private val generation = AtomicLong()

    @Synchronized fun connect() {
        if (connection?.isActive == true) return
        val owner = generation.incrementAndGet()
        connection =
            scope.launch {
                var backoff = 800L
                while (currentCoroutineContext().isActive && owner == generation.get()) {
                    mutableState.value =
                        mutableState.value.copy(status = "connecting", error = "", methods = emptySet())
                    try {
                        session()
                    } catch (cancelled: CancellationException) {
                        if (cancelled !is TimeoutCancellationException) throw cancelled
                        mutableState.value =
                            mutableState.value.copy(
                                status = "error",
                                error = "The local Gateway did not respond. Check runtime status and retry.",
                            )
                    } catch (_: Exception) {
                        mutableState.value =
                            mutableState.value.copy(
                                status = "error",
                                error = "The local Gateway connection was interrupted. Reconnecting…",
                            )
                    } finally {
                        if (owner == generation.get()) {
                            socket?.cancel()
                            socket = null
                            failPending()
                            mutableState.value =
                                mutableState.value.copy(
                                    status =
                                        if (mutableState.value.status ==
                                            "ready"
                                        ) {
                                            "offline"
                                        } else {
                                            mutableState.value.status
                                        },
                                    methods = emptySet(),
                                )
                        }
                    }
                    delay(backoff)
                    backoff = (backoff * 17 / 10).coerceAtMost(15_000)
                }
            }
    }

    private suspend fun session() {
        val inbox = Channel<String>(128)
        val webSocket =
            client.newWebSocket(
                Request
                    .Builder()
                    .url(URL)
                    .header("Origin", TrustedAppContent.ORIGIN)
                    .build(),
                object : WebSocketListener() {
                    override fun onMessage(
                        webSocket: WebSocket,
                        text: String,
                    ) {
                        if (text.length > MAX_FRAME_CHARS || inbox.trySend(text).isFailure) {
                            inbox.close(IOException("Gateway event stream needs resynchronization"))
                            webSocket.cancel()
                        }
                    }

                    override fun onFailure(
                        webSocket: WebSocket,
                        t: Throwable,
                        response: Response?,
                    ) {
                        inbox.close(IOException("Gateway connection closed"))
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
                    }
                },
            )
        socket = webSocket
        var connected = false
        var connectId = ""
        var auth: GatewayAuth? = null
        var selectedCredentials = GatewayCredentials()
        var stored: DeviceToken? = null
        var sequence: Long? = null
        val streams = ChatStreamProjection()

        suspend fun receive(text: String) {
            val frame = JsonParser.parseString(text).asJsonObject
            when (frame.text("type")) {
                "event" -> {
                    val name = frame.text("event")
                    val payload = frame.obj("payload")
                    if (name == "connect.challenge" && !connected && connectId.isEmpty()) {
                        selectedCredentials = credentials()
                        auth = GatewayAuth(store.seed())
                        val raw = store.get("androclaw.token.${auth!!.deviceId}")
                        stored =
                            raw
                                ?.let {
                                    JsonParser.parseString(it).asJsonObject
                                }?.let {
                                    DeviceToken(
                                        it.text("token"),
                                        it.array("scopes").map(JsonElement::getAsString),
                                    )
                                }
                        connectId = UUID.randomUUID().toString()
                        val parameters =
                            auth!!.plan(
                                selectedCredentials,
                                stored,
                                payload.text("nonce"),
                                payload.number("ts") ?: System.currentTimeMillis(),
                                retryDeviceToken,
                            )
                        check(
                            webSocket.send(
                                json(
                                    "type" to "req",
                                    "id" to connectId,
                                    "method" to "connect",
                                    "params" to parameters,
                                ).toString(),
                            ),
                        )
                        return
                    }
                    if (!connected) return
                    frame.number("seq")?.let { next ->
                        if (sequence != null && next <= sequence!!) return
                        if (sequence != null &&
                            next != sequence!! + 1
                        ) {
                            check(mutableEvents.tryEmit(GatewayEvent("androclaw.gap")))
                        }
                        sequence = next
                    }
                    val projected = streams.project(GatewayEvent(name, payload))
                    if (projected.missingBaseline) check(mutableEvents.tryEmit(GatewayEvent("androclaw.gap")))
                    check(mutableEvents.tryEmit(projected.event))
                }
                "res" -> {
                    val id = frame.text("id")
                    if (id == connectId) {
                        if (!frame.bool("ok")) {
                            val details = frame.obj("error").obj("details")
                            val canRetry =
                                details.bool("canRetryWithDeviceToken") ||
                                    details.text("code") == "AUTH_TOKEN_MISMATCH" ||
                                    details.text("recommendedNextStep") == "retry_with_device_token"
                            if (!tokenRetryUsed &&
                                !selectedCredentials.token.isNullOrBlank() &&
                                stored != null &&
                                canRetry
                            ) {
                                tokenRetryUsed = true
                                retryDeviceToken = true
                            }
                            throw GatewayFailure("CONNECT_REJECTED")
                        }
                        check(!connected)
                        val hello = frame.obj("payload")
                        val issued = hello.obj("auth")
                        if (issued.text("deviceToken").isNotBlank()) {
                            val scopes =
                                if (stored?.token ==
                                    issued.text("deviceToken")
                                ) {
                                    stored!!.scopes
                                } else {
                                    issued.array("scopes").map(JsonElement::getAsString)
                                }
                            store.put(
                                "androclaw.token.${auth!!.deviceId}",
                                json(
                                    "token" to issued.text("deviceToken"),
                                    "scopes" to scopes,
                                ).toString(),
                            )
                        }
                        connected = true
                        mutableState.value =
                            GatewayState(
                                "ready",
                                mutableState.value.epoch + 1,
                                hello
                                    .obj("features")
                                    .array("methods")
                                    .map(JsonElement::getAsString)
                                    .toSet(),
                                hello.obj("policy"),
                            )
                        check(mutableEvents.tryEmit(GatewayEvent("androclaw.reconnected")))
                    } else {
                        val waiting = pending.remove(id) ?: return
                        if (frame.bool("ok")) {
                            waiting.complete(frame.get("payload") ?: JsonNull.INSTANCE)
                        } else {
                            waiting.completeExceptionally(
                                GatewayFailure(
                                    frame.obj("error").text("code").takeIf { Regex("[A-Z0-9_]{1,100}").matches(it) }
                                        ?: "REQUEST_FAILED",
                                ),
                            )
                        }
                    }
                }
            }
        }
        try {
            withTimeout(15_000) { while (!connected) receive(inbox.receive()) }
            for (text in inbox) receive(text)
        } finally {
            inbox.cancel()
            webSocket.cancel()
        }
    }

    override suspend fun request(
        method: String,
        params: JsonObject,
        timeoutMs: Long?,
    ): JsonElement {
        val currentSocket = socket ?: throw GatewayFailure("OFFLINE")
        if (state.value.status != "ready") throw GatewayFailure("OFFLINE")
        if (state.value.methods.isNotEmpty() &&
            method !in state.value.methods
        ) {
            throw GatewayFailure("UNSUPPORTED_METHOD")
        }
        if (pending.size >= 256) throw GatewayFailure("TOO_MANY_REQUESTS")
        val id = UUID.randomUUID().toString()
        val frame = json("type" to "req", "id" to id, "method" to method, "params" to params).toString()
        val maximum = state.value.policy.number("maxPayload") ?: MAX_FRAME_CHARS.toLong()
        if (frame.toByteArray(Charsets.UTF_8).size > maximum) throw GatewayFailure("PAYLOAD_TOO_LARGE")
        val response = CompletableDeferred<JsonElement>()
        pending[id] = response
        try {
            if (!currentSocket.send(frame)) throw GatewayFailure("CONNECTION_CLOSED")
            return if (timeoutMs == null) response.await() else withTimeout(timeoutMs) { response.await() }
        } finally {
            pending.remove(id)
            response.cancel()
        }
    }

    private fun failPending() {
        pending.values.forEach { it.completeExceptionally(GatewayFailure("CONNECTION_CLOSED")) }
        pending.clear()
    }

    @Synchronized override fun close() {
        generation.incrementAndGet()
        connection?.cancel()
        connection = null
        socket?.cancel()
        socket = null
        failPending()
        retryDeviceToken = false
        tokenRetryUsed = false
        mutableState.value = mutableState.value.copy(status = "offline", methods = emptySet())
    }

    companion object {
        const val URL = "ws://127.0.0.1:18789"
        private const val MAX_FRAME_CHARS = 32 * 1024 * 1024
    }
}
