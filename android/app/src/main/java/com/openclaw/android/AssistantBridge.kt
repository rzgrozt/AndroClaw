package com.openclaw.android

import android.content.Context
import android.content.Intent
import android.webkit.JavascriptInterface
import com.google.gson.Gson
import com.google.gson.JsonObject
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.io.File
import java.security.SecureRandom

/** Product-only native API. All operations are named and arguments stay out of the shell. */
class AssistantBridge(
    private val activity: MainActivity,
    private val events: EventBridge,
) {
    private val gson = Gson()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val prefs = activity.getSharedPreferences(OpenClawService.PREFS, Context.MODE_PRIVATE)
    private val notifications = AssistantNotifications(activity)

    @JavascriptInterface
    fun request(
        id: String,
        operation: String,
        arguments: String,
    ) {
        if (!id.matches(Regex("[a-zA-Z0-9_-]{1,100}")) || arguments.length > MAX_ARGUMENT_CHARS) return
        scope.launch {
            val result =
                runCatching {
                    dispatch(
                        operation,
                        gson.fromJson(arguments, JsonObject::class.java) ?: JsonObject(),
                    )
                }
            // No raw exception, process output, credentials or full configuration in failure messages.
            events.emit(
                "assistant_result",
                if (result.isSuccess) {
                    mapOf("id" to id, "value" to result.getOrNull())
                } else {
                    mapOf("id" to id, "error" to "This action could not finish. Check the runtime status and retry.")
                },
            )
        }
    }

    private suspend fun dispatch(
        operation: String,
        args: JsonObject,
    ): Any =
        when (operation) {
            "appUpdates" -> AppUpdates.catalog()
            "runtimeCompatibility" -> AppUpdates.runtime(activity)
            "runtime" ->
                mapOf(
                    "state" to OpenClawService.snapshot,
                    "enabled" to prefs.getBoolean(OpenClawService.ENABLED, false),
                    "boot" to prefs.getBoolean(OpenClawService.BOOT, false),
                    "wakeLock" to prefs.getBoolean(OpenClawService.WAKE_LOCK, false),
                    "preferOfflineVoice" to prefs.getBoolean("voice_prefer_offline", true),
                )
            "start" -> {
                OpenClawService.request(activity, true)
                true
            }
            "pause" -> {
                OpenClawService.request(activity, false)
                true
            }
            "preferences" -> {
                args.get("boot")?.let { prefs.edit().putBoolean(OpenClawService.BOOT, it.asBoolean).apply() }
                args.get("wakeLock")?.let { prefs.edit().putBoolean(OpenClawService.WAKE_LOCK, it.asBoolean).apply() }
                args
                    .get(
                        "preferOfflineVoice",
                    )?.let { prefs.edit().putBoolean("voice_prefer_offline", it.asBoolean).apply() }
                OpenClawService.request(activity, prefs.getBoolean(OpenClawService.ENABLED, false))
                true
            }
            "initialize" -> initialize()
            "connection" -> connection()
            "dictate" -> activity.dictate(prefs.getBoolean("voice_prefer_offline", true))
            "copy" -> transferText(args, share = false)
            "share" -> transferText(args, share = true)
            else -> interactionOperation(operation, args)
        }

    private fun appearance(args: JsonObject): Boolean {
        val theme = args.get("theme")?.asString ?: "system"
        require(theme in setOf("light", "dark", "system"))
        activity.runOnUiThread { activity.applyAppearance(theme) }
        return true
    }

    private fun interactionOperation(
        operation: String,
        args: JsonObject,
    ): Any =
        when (operation) {
            "backupStatus" -> BackupController.status()
            "runtimeChangeStatus" -> RuntimeChanges.status(activity.applicationContext)
            "runtimeChangePrepare" -> RuntimeChanges.begin(activity.applicationContext, events)
            "runtimeChangeApply" -> RuntimeChanges.confirm(args.get("id").asString)
            "runtimeChangeCancel" -> RuntimeChanges.cancel()
            "runtimeChangeRollback" -> {
                check(args.get("confirmDataRollback")?.asBoolean == true)
                RuntimeChanges.begin(activity.applicationContext, events, rollback = true)
            }
            "backupBegin" -> {
                val mode = args.get("mode").asString
                val password = args.remove("passphrase").asString.toCharArray()
                if (BackupController.begin(mode, password, events)) activity.chooseBackupDocument(mode)
                BackupController.status()
            }
            "backupConfirm" -> {
                BackupController.confirm(activity.applicationContext, args.get("id").asString)
                BackupController.status()
            }
            "backupCancel" -> BackupController.cancel(activity.applicationContext)
            "appearance" -> appearance(args)
            "notificationSettings" -> notifications.status()
            "notificationPreferences" -> {
                notifications.update(args)
                OpenClawService.request(activity, prefs.getBoolean(OpenClawService.ENABLED, false))
                true
            }
            "consumeNotificationRoute" -> mapOf("route" to activity.consumeNotificationRoute())
            "openNotificationSettings" -> {
                activity.runOnUiThread {
                    activity.startActivity(
                        Intent(
                            android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS,
                        ).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, activity.packageName),
                    )
                }
                true
            }
            else -> error("Unknown operation")
        }

    private fun transferText(
        args: JsonObject,
        share: Boolean,
    ): Boolean {
        val text =
            args
                .get("text")
                ?.asString
                .orEmpty()
                .take(MAX_TEXT_CHARS)
        activity.runOnUiThread {
            if (share) {
                activity.startActivity(
                    Intent.createChooser(
                        Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text),
                        "Share response",
                    ),
                )
            } else {
                val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                clipboard.setPrimaryClip(android.content.ClipData.newPlainText("AndroClaw", text))
            }
        }
        return true
    }

    private fun initialize(): Boolean {
        check(RunLease.tryAcquire(RunLease.CONFIGURE)) { "Another runtime operation is in progress" }
        try {
            return initializeState()
        } finally {
            RunLease.release(RunLease.CONFIGURE)
        }
    }

    private fun initializeState(): Boolean {
        check(File(activity.filesDir, "home/.openclaw-android/.post-setup-done").isFile)
        val root =
            File(activity.filesDir, "home/.openclaw").apply {
                mkdirs()
                setReadable(false, false)
                setReadable(true, true)
                setWritable(false, false)
                setWritable(true, true)
                setExecutable(false, false)
                setExecutable(true, true)
            }
        val config = File(root, "openclaw.json")
        val initial = if (config.isFile) gson.fromJson(config.readText(), JsonObject::class.java) else JsonObject()
        configureGateway(initial)
        configureWorkspace(initial, root)
        val tmp = File.createTempFile("config-", ".tmp", root)
        try {
            tmp.writeText(gson.toJson(initial))
            tmp.setReadable(false, false)
            tmp.setReadable(true, true)
            tmp.setWritable(false, false)
            tmp.setWritable(true, true)
            check(tmp.renameTo(config))
        } finally {
            tmp.delete()
        }
        OpenClawService.request(activity, true)
        return true
    }

    private fun configureGateway(initial: JsonObject) {
        val gateway = initial.getAsJsonObject("gateway") ?: JsonObject().also { initial.add("gateway", it) }
        gateway.addProperty("mode", "local")
        gateway.addProperty("bind", "loopback")
        gateway.addProperty("port", GATEWAY_PORT)
        val auth = gateway.getAsJsonObject("auth") ?: JsonObject().also { gateway.add("auth", it) }
        if (!auth.has("token") && !auth.has("password")) {
            val token =
                ByteArray(
                    TOKEN_BYTES,
                ).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
            auth.addProperty("mode", "token")
            auth.addProperty("token", token)
        }
        val control = gateway.getAsJsonObject("controlUi") ?: JsonObject().also { gateway.add("controlUi", it) }
        val origins =
            control.getAsJsonArray("allowedOrigins")
                ?: com.google.gson
                    .JsonArray()
                    .also { control.add("allowedOrigins", it) }
        if (origins.none { it.asString == TrustedAppContent.ORIGIN }) origins.add(TrustedAppContent.ORIGIN)
    }

    private fun configureWorkspace(
        initial: JsonObject,
        root: File,
    ) {
        val agents = initial.getAsJsonObject("agents") ?: JsonObject().also { initial.add("agents", it) }
        val defaults = agents.getAsJsonObject("defaults") ?: JsonObject().also { agents.add("defaults", it) }
        if (!defaults.has("workspace")) defaults.addProperty("workspace", File(root, "workspace").absolutePath)
    }

    private fun connection(): Any {
        if (RunLease.owner() == RunLease.RUNTIME_CHANGE) return mapOf("configured" to false, "maintenance" to true)
        val config = File(activity.filesDir, "home/.openclaw/openclaw.json")
        if (!config.isFile) return mapOf("configured" to false)
        val json = gson.fromJson(config.readText(), JsonObject::class.java)
        val auth = json.getAsJsonObject("gateway")?.getAsJsonObject("auth")
        return mapOf(
            "configured" to true,
            "url" to "ws://127.0.0.1:18789",
            "token" to auth?.get("token")?.asString,
            "password" to auth?.get("password")?.asString,
        )
    }

    private companion object {
        const val MAX_ARGUMENT_CHARS = 1_048_576
        const val MAX_TEXT_CHARS = 100_000
        const val GATEWAY_PORT = 18789
        const val TOKEN_BYTES = 32
    }

    fun close() {
        scope.cancel()
    }
}
