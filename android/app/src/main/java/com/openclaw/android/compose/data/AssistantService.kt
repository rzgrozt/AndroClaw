package com.openclaw.android.compose.data

import com.google.gson.JsonObject
import com.openclaw.android.compose.gateway.GatewayClient
import java.util.UUID

/** The engine owns sessions. Uncertain deliveries retain their original idempotency key. */
internal class AssistantService(
    private val client: GatewayClient,
    private val newId: () -> String = { UUID.randomUUID().toString() },
) {
    private data class Delivery(
        val signature: String,
        val key: String,
    )

    private val pending = mutableMapOf<String, Delivery>()

    suspend fun create(agentId: String = "main"): JsonObject =
        client
            .request(
                "sessions.create",
                json(
                    "displayName" to "New conversation",
                    "agentId" to agentId,
                    "permissionMode" to "guarded",
                    "idempotencyKey" to newId(),
                ),
            ).objectOrEmpty()

    suspend fun setModel(
        key: String,
        model: String,
    ) = client.request(
        "sessions.patch",
        json(
            "key" to key,
            "model" to model.takeIf(String::isNotEmpty),
        ),
    )

    suspend fun rename(
        key: String,
        label: String,
    ) = client.request(
        "sessions.patch",
        json(
            "key" to key,
            "label" to label.trim(),
        ),
    )

    suspend fun remove(key: String) {
        client.request("sessions.delete", json("key" to key, "deleteTranscript" to true))
        synchronized(pending) { pending.remove(key) }
    }

    suspend fun stop(
        sessionKey: String,
        runId: String,
    ) = client.request(
        "chat.abort",
        json(
            "sessionKey" to sessionKey,
            "runId" to runId,
        ),
    )

    suspend fun send(
        sessionKey: String,
        draft: Draft,
        guarded: Boolean = false,
    ): JsonObject {
        val message = draft.text.trim()
        val signature = json("message" to message, "files" to draft.attachments.map(Attachment::id)).toString()
        val delivery =
            synchronized(pending) {
                pending[sessionKey]?.takeIf { it.signature == signature }
                    ?: Delivery(signature, draft.deliveryId ?: newId()).also { pending[sessionKey] = it }
            }
        val params = json("sessionKey" to sessionKey, "message" to message, "idempotencyKey" to delivery.key)
        if (guarded) params.addProperty("expectedPermissionMode", "guarded")
        if (draft.attachments.isNotEmpty()) {
            params.add(
                "attachments",
                wireGson.toJsonTree(
                    draft.attachments.map {
                        json(
                            "type" to it.type,
                            "mimeType" to it.mimeType,
                            "fileName" to it.fileName,
                            "content" to it.content,
                            "sizeBytes" to it.sizeBytes,
                            "origin" to "file",
                        )
                    },
                ),
            )
        }
        val result = client.request("chat.send", params).objectOrEmpty()
        synchronized(pending) { if (pending[sessionKey] === delivery) pending.remove(sessionKey) }
        return result
    }

    suspend fun fork(
        sessionKey: String,
        entryId: String,
    ): Pair<String, Draft> {
        val result =
            client
                .request(
                    "sessions.fork",
                    json("sessionKey" to sessionKey, "entryId" to entryId),
                ).objectOrEmpty()
        val key = result.text("sessionKey")
        require(key.isNotEmpty())
        client.request("sessions.patch", json("key" to key, "permissionMode" to "guarded"))
        val items = result.array("editorAttachments")
        require(items.size() <= 4)
        var total = 0L
        val attachments =
            items.mapIndexed { index, item ->
                val file = item.asJsonObject
                val mime = file.text("mimeType")
                val data = file.text("data")
                require(
                    mime in setOf("image/png", "image/jpeg", "image/gif", "image/webp") && data.length <= 11_184_812,
                )
                val size =
                    org.bouncycastle.util.encoders.Base64
                        .decode(data)
                        .size
                        .toLong()
                total += size
                require(size <= 8 * 1024 * 1024 && total <= 12 * 1024 * 1024)
                Attachment(newId(), "image", mime, "Image ${index + 1}.${mime.substringAfter('/')}", data, size)
            }
        return key to Draft(result.text("editorText"), attachments = attachments)
    }
}
