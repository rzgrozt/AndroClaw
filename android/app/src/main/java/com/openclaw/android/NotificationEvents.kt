package com.openclaw.android

import com.google.gson.JsonObject

/** Maps authoritative event identities into generic alerts; never copies prompts or secrets. */
internal object NotificationEvents {
    fun from(
        event: String,
        payload: JsonObject,
        now: Long,
        since: Long,
    ): AssistantNotice? =
        when (event) {
            "exec.approval.requested" -> approval(payload, now)
            "chat" ->
                if (payload.text("state") == "error" ||
                    payload.text("state") == "final" &&
                    hasReply(payload.objectOrNull("message"))
                ) {
                    completion(payload.text("sessionKey"), payload.text("runId"))
                } else {
                    null
                }
            "sessions.changed" -> session(payload.objectOrNull("session") ?: payload, since)
            "cron" -> cron(payload)
            "task.suggestion", "session.suggestion" ->
                payload.text("id")?.let {
                    AssistantNotice(
                        "discoveries",
                        "suggestion:$it",
                        NotificationRoute("activity", payload.text("sessionKey")),
                    )
                }
            else -> null
        }

    fun approval(
        payload: JsonObject,
        now: Long,
    ): AssistantNotice? {
        if ((payload.long("expiresAtMs") ?: now + 1) <= now) return null
        val id = payload.text("id") ?: return null
        return AssistantNotice(
            "approvals",
            id,
            NotificationRoute("activity", payload.objectOrNull("request")?.text("sessionKey"), approvalId = id),
        )
    }

    fun session(
        payload: JsonObject,
        since: Long,
    ): AssistantNotice? {
        if (payload.text("status") !in setOf("done", "error", "failed")) return null
        if ((payload.long("endedAt") ?: 0) < since) return null
        return completion(payload.text("key") ?: payload.text("sessionKey"), payload.text("lastRunId"))
    }

    fun cron(payload: JsonObject): AssistantNotice? {
        if (payload.text("action") != "finished" && !payload.has("ts")) return null
        val job = payload.text("jobId") ?: return null
        val run =
            payload.text("runId") ?: payload.long("runAtMs")?.toString() ?: payload.long("ts")?.toString()
                ?: return null
        return AssistantNotice(
            "tasks",
            "cron:$job:$run",
            NotificationRoute("activity", payload.text("sessionKey"), job),
        )
    }

    private fun completion(
        session: String?,
        run: String?,
    ): AssistantNotice? {
        if (session.isNullOrBlank() || run.isNullOrBlank()) return null
        // Cron has its own durable run result. Do not notify twice for the same scheduled work.
        if (":cron:" in session) return null
        return AssistantNotice("replies", "reply:$session:$run", NotificationRoute("assistant", session))
    }

    fun hasReply(message: JsonObject?): Boolean {
        val content = message?.get("content") ?: return false
        val text =
            if (content.isJsonPrimitive &&
                content.asJsonPrimitive.isString
            ) {
                content.asString
            } else if (content.isJsonArray) {
                content.asJsonArray
                    .filter { it.isJsonObject && it.asJsonObject.text("type") == "text" }
                    .mapNotNull { it.asJsonObject.text("text") }
                    .joinToString("\n")
            } else {
                ""
            }
        return text.trim().let { it.isNotEmpty() && it !in setOf("NO_REPLY", "HEARTBEAT_OK") }
    }
}

internal fun JsonObject.objectOrNull(name: String): JsonObject? = get(name)?.takeIf { it.isJsonObject }?.asJsonObject

internal fun JsonObject.text(name: String): String? =
    get(name)
        ?.takeIf {
            it.isJsonPrimitive &&
                it.asJsonPrimitive.isString
        }?.asString

internal fun JsonObject.long(name: String): Long? =
    get(name)
        ?.takeIf {
            it.isJsonPrimitive &&
                it.asJsonPrimitive.isNumber
        }?.asLong
