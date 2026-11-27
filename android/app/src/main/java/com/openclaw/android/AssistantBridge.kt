package com.openclaw.android

import android.content.Context
import android.content.Intent
import android.webkit.JavascriptInterface
import com.google.gson.Gson
import com.google.gson.JsonObject
import kotlinx.coroutines.*
import java.io.File
import java.security.SecureRandom

/** Product-only native API. All operations are named and arguments stay out of the shell. */
class AssistantBridge(private val activity: MainActivity, private val events: EventBridge) {
    private val gson = Gson()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val prefs = activity.getSharedPreferences(OpenClawService.PREFS, Context.MODE_PRIVATE)

    @JavascriptInterface
    fun request(id: String, operation: String, arguments: String) {
        if (!id.matches(Regex("[a-zA-Z0-9_-]{1,100}")) || arguments.length > 1_048_576) return
        scope.launch {
            val result = runCatching { dispatch(operation, gson.fromJson(arguments, JsonObject::class.java) ?: JsonObject()) }
            // No raw exception, process output, credentials or full configuration in failure messages.
            events.emit("assistant_result", if (result.isSuccess) mapOf("id" to id, "value" to result.getOrNull())
                else mapOf("id" to id, "error" to "This action could not finish. Check the runtime status and retry."))
        }
    }

    private fun dispatch(operation: String, args: JsonObject): Any = when (operation) {
        "runtime" -> mapOf("state" to OpenClawService.snapshot, "enabled" to prefs.getBoolean(OpenClawService.ENABLED, false),
            "boot" to prefs.getBoolean(OpenClawService.BOOT, false), "wakeLock" to prefs.getBoolean(OpenClawService.WAKE_LOCK, false))
        "start" -> { OpenClawService.request(activity, true); true }
        "pause" -> { OpenClawService.request(activity, false); true }
        "preferences" -> {
            args.get("boot")?.let { prefs.edit().putBoolean(OpenClawService.BOOT, it.asBoolean).apply() }
            args.get("wakeLock")?.let { prefs.edit().putBoolean(OpenClawService.WAKE_LOCK, it.asBoolean).apply() }
            OpenClawService.request(activity, prefs.getBoolean(OpenClawService.ENABLED, false))
            true
        }
        "initialize" -> initialize()
        "connection" -> connection()
        "copy" -> {
            val text = args.get("text")?.asString.orEmpty().take(100_000)
            activity.runOnUiThread {
                val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                clipboard.setPrimaryClip(android.content.ClipData.newPlainText("AndroClaw", text))
            }
            true
        }
        "share" -> {
            val text = args.get("text")?.asString.orEmpty().take(100_000)
            activity.runOnUiThread { activity.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Share response")) }
            true
        }
        else -> error("Unknown operation")
    }

    private fun initialize(): Boolean {
        check(File(activity.filesDir, "home/.openclaw-android/.post-setup-done").isFile)
        val root = File(activity.filesDir, "home/.openclaw").apply { mkdirs() }
        val config = File(root, "openclaw.json")
        if (!config.exists()) {
            val token = ByteArray(32).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
            val initial = mapOf(
                "gateway" to mapOf("mode" to "local", "bind" to "loopback", "port" to 18789,
                    "auth" to mapOf("mode" to "token", "token" to token),
                    "controlUi" to mapOf("allowedOrigins" to listOf(TrustedAppContent.ORIGIN))),
                "agents" to mapOf("defaults" to mapOf("workspace" to File(root, "workspace").absolutePath)),
            )
            val tmp = File.createTempFile("config-", ".tmp", root)
            try {
                tmp.writeText(gson.toJson(initial))
                tmp.setReadable(false, false); tmp.setReadable(true, true)
                tmp.setWritable(false, false); tmp.setWritable(true, true)
                check(tmp.renameTo(config))
            } finally { tmp.delete() }
        }
        OpenClawService.request(activity, true)
        return true
    }

    private fun connection(): Any {
        val config = File(activity.filesDir, "home/.openclaw/openclaw.json")
        if (!config.isFile) return mapOf("configured" to false)
        val json = gson.fromJson(config.readText(), JsonObject::class.java)
        val auth = json.getAsJsonObject("gateway")?.getAsJsonObject("auth")
        return mapOf("configured" to true, "url" to "ws://127.0.0.1:18789", "token" to auth?.get("token")?.asString)
    }

    fun close() { scope.cancel() }
}
