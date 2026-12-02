package com.openclaw.android.compose.data

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.openclaw.android.compose.gateway.GatewayEvent

internal data class ToolExecution(
    val key: String,
    val name: String,
    val phase: String,
    val isError: Boolean,
)

internal data class Conversation(
    val sessionKey: String,
    val messages: List<JsonObject> = emptyList(),
    val stream: String = "",
    val runId: String = "",
    val tools: List<String> = emptyList(),
    val toolEvents: List<ToolExecution> = emptyList(),
    val error: String = "",
    val readError: String = "",
)

internal fun messageText(message: JsonObject): String {
    val content = message.get("content") ?: return ""
    if (content.isJsonPrimitive && content.asJsonPrimitive.isString) return content.asString
    if (content.isJsonArray) {
        return content.asJsonArray
            .filter {
                it.isJsonObject &&
                    it.asJsonObject.text("type") == "text"
            }.joinToString("\n") { it.asJsonObject.text("text") }
    }
    return ""
}

internal fun adoptHistory(
    state: Conversation,
    history: JsonObject,
    unchangedSinceRead: Boolean,
): Conversation {
    val next =
        state.copy(
            messages = history.array("messages").filter(JsonElement::isJsonObject).map(JsonElement::getAsJsonObject),
            readError = "",
        )
    if (!unchangedSinceRead) return next
    val run = history.obj("inFlightRun")
    var restored =
        next.copy(
            stream = run.text("text"),
            runId = run.text("runId"),
            tools = emptyList(),
            toolEvents = emptyList(),
        )
    run.array("events").filter(JsonElement::isJsonObject).forEach { event ->
        restored =
            projectConversation(
                restored,
                GatewayEvent(
                    "agent",
                    event.asJsonObject.deepCopy().apply {
                        addProperty("sessionKey", state.sessionKey)
                    },
                ),
            )
    }
    return restored
}

internal fun projectConversation(
    state: Conversation,
    event: GatewayEvent,
): Conversation {
    val p = event.payload
    if (p.text("sessionKey") != state.sessionKey) return state
    if (state.runId.isNotEmpty() && p.text("runId").isNotEmpty() && state.runId != p.text("runId")) return state
    if (event.event == "chat") {
        when (p.text("state")) {
            "final", "error", "aborted" -> return state.copy(
                runId = "",
                stream =
                    if (p.text("state") ==
                        "final"
                    ) {
                        messageText(p.obj("message")).ifEmpty { state.stream }
                    } else {
                        ""
                    },
                error =
                    if (p.text("state") ==
                        "error"
                    ) {
                        "The model could not finish. Check the conversation and provider before retrying."
                    } else {
                        ""
                    },
            )
            "delta" -> return state.copy(
                runId =
                    p.text("runId").ifEmpty {
                        state.runId
                    },
                stream = messageText(p.obj("message")),
                error = "",
            )
        }
    }
    val tool = p.obj("data")
    if (event.event == "agent" && p.text("stream") == "tool" && tool.text("name").isNotEmpty()) {
        val item =
            ToolExecution(
                tool.text("toolCallId").ifEmpty {
                    "${tool.text("name")}:${tool.text("phase").ifEmpty { "event" }}"
                },
                tool.text("name"),
                tool.text("phase").ifEmpty { "event" },
                tool.bool("isError"),
            )
        val index = state.toolEvents.indexOfFirst { it.key == item.key }
        val next =
            if (index >=
                0
            ) {
                state.toolEvents.mapIndexed { i, old ->
                    if (i ==
                        index
                    ) {
                        item
                    } else {
                        old
                    }
                }
            } else {
                (state.toolEvents + item).takeLast(20)
            }
        return state.copy(
            runId = p.text("runId").ifEmpty { state.runId },
            tools =
                (
                    state.tools +
                        "${tool.text("name")} · ${tool.text("phase").ifEmpty { "running" }}"
                ).takeLast(10),
            toolEvents = next,
        )
    }
    return state
}
