package com.openclaw.android

/** Delivery policy only. The Gateway remains the source of tasks, approvals and transcripts. */
internal data class NoticeSettings(
    val enabled: Boolean = true,
    val replies: Boolean = true,
    val tasks: Boolean = true,
    val approvals: Boolean = true,
    val discoveries: Boolean = true,
    val runtime: Boolean = true,
    val quietEnabled: Boolean = false,
    val quietStart: Int = DEFAULT_QUIET_START,
    val quietEnd: Int = DEFAULT_QUIET_END,
) {
    fun quietAt(minute: Int): Boolean =
        quietEnabled &&
            when {
                quietStart == quietEnd -> true
                quietStart < quietEnd -> minute in quietStart until quietEnd
                else -> minute >= quietStart || minute < quietEnd
            }

    fun allows(kind: String): Boolean =
        enabled &&
            when (kind) {
                "replies" -> replies
                "tasks" -> tasks
                "approvals" -> approvals
                "discoveries" -> discoveries
                "runtime" -> runtime
                else -> false
            }

    companion object {
        private const val DEFAULT_QUIET_START = 22 * 60
        private const val DEFAULT_QUIET_END = 8 * 60
        const val MINUTES_PER_HOUR = 60
        const val MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR
    }
}

internal data class NotificationRoute(
    val destination: String,
    val sessionKey: String? = null,
    val jobId: String? = null,
    val approvalId: String? = null,
) {
    fun valid(): Boolean =
        destination in setOf("assistant", "activity", "settings") &&
            listOf(sessionKey, jobId, approvalId).all { value ->
                value == null || value.isNotBlank() && value.length <= MAX_PART && value.none { it.isISOControl() }
            }

    companion object {
        private const val MAX_PART = 2048
    }
}

internal data class AssistantNotice(
    val kind: String,
    val id: String,
    val route: NotificationRoute,
)
