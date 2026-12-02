package com.openclaw.android.compose.gateway

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.openclaw.android.compose.data.array
import com.openclaw.android.compose.data.bool
import com.openclaw.android.compose.data.json
import com.openclaw.android.compose.data.text

/** Connection-owned baselines; append-only frames without a baseline trigger history recovery. */
internal class ChatStreamProjection {
    data class Projection(
        val event: GatewayEvent,
        val missingBaseline: Boolean = false,
    )

    private data class Baseline(
        val sessionKey: String,
        val agentId: JsonElement?,
        val message: JsonElement,
    )

    private val runs = mutableMapOf<String, Baseline>()

    fun project(event: GatewayEvent): Projection {
        if (event.event != "chat") return Projection(event)
        val payload = event.payload
        val runId = payload.text("runId")
        if (payload.get("runId")?.isJsonPrimitive != true ||
            payload.get("sessionKey")?.isJsonPrimitive != true
        ) {
            return Projection(event)
        }
        if (payload.text("state") == "delta") {
            val previous =
                runs[runId]?.takeIf {
                    it.sessionKey == payload.text("sessionKey") &&
                        it.agentId == payload.get("agentId")
                }
            val message = merge(previous?.message, payload)
            if (message != null) runs[runId] = Baseline(payload.text("sessionKey"), payload.get("agentId"), message)
            val projected = payload.deepCopy()
            if (message != null) projected.add("message", message) else projected.remove("message")
            return Projection(event.copy(payload = projected), missingBaseline = message == null)
        }
        if (payload.text("state") in setOf("final", "error", "aborted")) runs.remove(runId)
        return Projection(event)
    }

    companion object {
        fun merge(
            previous: JsonElement?,
            payload: JsonObject,
        ): JsonElement? {
            if (payload.has("message")) return payload.get("message").deepCopy()
            if (!payload.has("deltaText") ||
                !payload.get("deltaText").isJsonPrimitive ||
                !payload.get("deltaText").asJsonPrimitive.isString
            ) {
                return previous
            }
            val delta = payload.text("deltaText")
            val replace = payload.bool("replace")
            if (delta.isEmpty() && !replace) return previous
            if (previous?.isJsonObject != true && !replace) return null
            val message = previous?.takeIf { it.isJsonObject }?.asJsonObject?.deepCopy() ?: json("role" to "assistant")
            val content = message.get("content")
            if (content?.isJsonPrimitive == true && content.asJsonPrimitive.isString) {
                message.addProperty("content", if (replace) delta else content.asString + delta)
                return message
            }
            val blocks = message.array("content").deepCopy()
            if (replace) {
                val next = com.google.gson.JsonArray()
                next.add(json("type" to "text", "text" to delta))
                blocks.filterNot { it.isJsonObject && it.asJsonObject.text("type") == "text" }.forEach(next::add)
                message.add("content", next)
            } else {
                val last = blocks.lastOrNull { it.isJsonObject && it.asJsonObject.text("type") == "text" }?.asJsonObject
                if (last != null) {
                    last.addProperty("text", last.text("text") + delta)
                } else {
                    blocks.add(json("type" to "text", "text" to delta))
                }
                message.add("content", blocks)
            }
            return message
        }
    }
}
