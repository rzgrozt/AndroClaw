package com.openclaw.android

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.gson.Gson
import com.google.gson.JsonObject
import java.security.MessageDigest
import java.util.Calendar

internal class AssistantNotifications(
    private val context: Context,
) {
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val receipts = context.getSharedPreferences("androclaw_notification_receipts", Context.MODE_PRIVATE)
    private val seen =
        LinkedHashSet(
            receipts
                .getString("seen", "")
                .orEmpty()
                .split('\n')
                .filter { it.isNotBlank() },
        )
    private var alerts = 0
    private var windowAt = 0L
    private var runtimeIssue = false
    val since: Long =
        receipts.getLong("since", System.currentTimeMillis()).also {
            if (!receipts.contains("since")) receipts.edit().putLong("since", it).apply()
        }

    init {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(NotificationManager::class.java)
            KINDS.forEach { (id, name) ->
                manager.createNotificationChannel(
                    NotificationChannel(channel(id), name, NotificationManager.IMPORTANCE_DEFAULT),
                )
                // Quiet hours must also survive Android's automatic notification grouping.
                // A silent child in an alerting channel can otherwise acquire an alerting summary.
                manager.createNotificationChannel(
                    NotificationChannel(channel(id, true), "$name · Quiet", NotificationManager.IMPORTANCE_LOW).apply {
                        setSound(null, null)
                        enableVibration(false)
                    },
                )
            }
        }
    }

    fun settings(): NoticeSettings = Gson().fromJson(prefs.getString("settings", "{}"), NoticeSettings::class.java)

    fun allowed(): Boolean = NotificationManagerCompat.from(context).areNotificationsEnabled()

    fun status(): Map<String, Any> =
        mapOf(
            "preferences" to settings(),
            "systemAllowed" to allowed(),
            "observer" to GatewayEventObserver.snapshot,
        )

    fun update(args: JsonObject): Boolean {
        val current = Gson().toJsonTree(settings()).asJsonObject
        for ((key, value) in args.entrySet()) {
            require(current.has(key))
            if (key == "quietStart" || key == "quietEnd") {
                require(
                    value.isJsonPrimitive &&
                        value.asJsonPrimitive.isNumber &&
                        value.asInt in 0 until NoticeSettings.MINUTES_PER_DAY,
                )
            } else {
                require(value.isJsonPrimitive && value.asJsonPrimitive.isBoolean)
            }
            current.add(key, value)
        }
        prefs.edit().putString("settings", current.toString()).apply()
        return true
    }

    @Synchronized fun hasSeen(notice: AssistantNotice): Boolean = digest(notice.kind + ":" + notice.id) in seen

    @SuppressLint("MissingPermission")
    @Synchronized
    fun deliver(notice: AssistantNotice) {
        if (!notice.route.valid() || hasSeen(notice)) return
        val options = settings()
        if (!options.allows(notice.kind) || !allowed()) return
        // No notification for a conversation reply already visible in the foreground app.
        val suppressed = notice.kind == "replies" && NativeUiPresence.visible
        if (!suppressed) {
            val minute =
                Calendar.getInstance().let {
                    it.get(Calendar.HOUR_OF_DAY) * NoticeSettings.MINUTES_PER_HOUR +
                        it.get(Calendar.MINUTE)
                }
            val now = System.currentTimeMillis()
            if (now - windowAt >= ALERT_WINDOW_MS) {
                windowAt = now
                alerts = 0
            }
            val silent = options.quietAt(minute) || NativeUiPresence.visible || alerts >= MAX_ALERTS
            val title = KINDS.getValue(notice.kind)
            val builder =
                NotificationCompat
                    .Builder(context, channel(notice.kind, silent))
                    .setSmallIcon(R.drawable.ic_notification)
                    .setContentTitle(title)
                    .setContentText(BODIES.getValue(notice.kind))
                    .setContentIntent(openIntent(notice.route))
                    .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                    .setAutoCancel(true)
                    .setCategory(
                        if (notice.kind ==
                            "approvals"
                        ) {
                            NotificationCompat.CATEGORY_RECOMMENDATION
                        } else {
                            NotificationCompat.CATEGORY_MESSAGE
                        },
                    ).setSilent(silent)
                    .setOnlyAlertOnce(false)
                    .setAllowSystemGeneratedContextualActions(false)
            notice.route.approvalId?.let { builder.setTimeoutAfter(APPROVAL_TIMEOUT_MS) }
            NotificationManagerCompat.from(context).notify(tag(notice), NOTICE_ID, builder.build())
            if (!silent) alerts++
        }
        remember(notice)
    }

    @Synchronized fun remember(notice: AssistantNotice) {
        seen.add(digest(notice.kind + ":" + notice.id))
        while (seen.size > MAX_RECEIPTS) seen.remove(seen.first())
        receipts.edit().putString("seen", seen.joinToString("\n")).apply()
    }

    fun cancelApproval(id: String) {
        NotificationManagerCompat.from(context).cancel("approvals:" + digest(id), NOTICE_ID)
    }

    fun runtime(state: RuntimeSupervisor.State) {
        val issue = state.phase == "recovering" || state.phase == "conflict"
        if (issue &&
            !runtimeIssue
        ) {
            deliver(
                AssistantNotice("runtime", "runtime:${System.currentTimeMillis()}", NotificationRoute("settings")),
            )
        }
        if (!issue && state.phase == "running") NotificationManagerCompat.from(context).cancel("runtime", NOTICE_ID)
        runtimeIssue = issue
    }

    private fun openIntent(route: NotificationRoute): PendingIntent =
        PendingIntent.getActivity(
            context,
            0,
            Intent(context, NotificationLaunchActivity::class.java)
                .setData(Uri.parse("androclaw://notification/${digest(Gson().toJson(route))}"))
                .putExtra(NotificationLaunchActivity.ROUTE, Gson().toJson(route)),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    private fun tag(notice: AssistantNotice): String =
        when (notice.kind) {
            "runtime" -> "runtime"
            "approvals" -> "approvals:" + digest(notice.id)
            else -> notice.kind + ":" + digest(notice.route.sessionKey ?: notice.route.jobId ?: notice.id)
        }

    companion object {
        const val PREFS = "androclaw_notifications"
        private const val NOTICE_ID = 2
        private const val MAX_RECEIPTS = 256
        private const val MAX_ALERTS = 6
        private const val ALERT_WINDOW_MS = 60_000L
        private const val APPROVAL_TIMEOUT_MS = 30L * 60 * 1000
        private val KINDS =
            linkedMapOf(
                "replies" to "Assistant replies",
                "tasks" to "Scheduled tasks",
                "approvals" to "Approval needed",
                "discoveries" to "Assistant discoveries",
                "runtime" to "Assistant needs attention",
            )
        private val BODIES =
            mapOf(
                "replies" to "A reply is ready. Open the conversation to read it.",
                "tasks" to "A scheduled task has a result. Open Activity to review it.",
                "approvals" to "Review a request before your assistant can continue.",
                "discoveries" to "Your assistant has something for you to review.",
                "runtime" to "Open runtime settings to review the assistant's status.",
            )

        private fun channel(
            kind: String,
            quiet: Boolean = false,
        ) = "androclaw_notice_$kind" + if (quiet) "_quiet" else ""

        private fun digest(value: String) =
            MessageDigest.getInstance("SHA-256").digest(value.toByteArray()).joinToString("") {
                "%02x".format(it)
            }
    }
}
