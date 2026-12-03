package com.openclaw.android

import android.content.Context
import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.stream.JsonReader
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Read-only release metadata. Runtime admission stays in the signed APK; no remote code is executed. */
internal object AppUpdates {
    private const val REPOSITORY = "rzgrozt/AndroClaw"
    private const val MAX_BYTES = 1_048_576
    private const val TIMEOUT_MS = 5_000
    private val gson = Gson()
    private val version = Regex("[0-9]{1,9}\\.[0-9]{1,9}\\.[0-9]{1,9}(?:[-+][A-Za-z0-9.-]{1,32})?")

    fun catalog(): Map<String, Any> {
        val connection = URL("https://api.github.com/repos/$REPOSITORY/releases?per_page=20").openConnection() as HttpURLConnection
        return try {
            connection.connectTimeout = TIMEOUT_MS
            connection.readTimeout = TIMEOUT_MS
            connection.instanceFollowRedirects = false
            connection.setRequestProperty("Accept", "application/vnd.github+json")
            connection.setRequestProperty("User-Agent", "AndroClaw")
            when (connection.responseCode) {
                403, 429 -> mapOf("error" to "rate_limit")
                200 -> {
                    check(connection.contentLengthLong <= MAX_BYTES)
                    val bytes = ByteArrayOutputStream()
                    connection.inputStream.use { input ->
                        val buffer = ByteArray(4096)
                        while (true) {
                            val count = input.read(buffer)
                            if (count == -1) break
                            check(bytes.size() + count <= MAX_BYTES)
                            bytes.write(buffer, 0, count)
                        }
                    }
                    val entries = gson.fromJson(bytes.toString("UTF-8"), JsonArray::class.java)
                    check(entries.size() <= 20)
                    mapOf("releases" to entries.mapNotNull { value -> project(value as? JsonObject) })
                }
                else -> mapOf("error" to "unavailable")
            }
        } catch (_: Exception) {
            mapOf("error" to "unavailable")
        } finally {
            connection.disconnect()
        }
    }

    private fun project(entry: JsonObject?): Map<String, Any>? {
        if (entry == null) return null
        val tag = entry.get("tag_name")?.takeIf { it.isJsonPrimitive }?.asString ?: return null
        if (!tag.matches(Regex("v?[0-9][A-Za-z0-9.+-]{0,63}"))) return null
        val url = "https://github.com/$REPOSITORY/releases/tag/$tag"
        if (entry.get("html_url")?.asString != url) return null
        val draft = entry.get("draft")?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isBoolean }?.asBoolean ?: return null
        val preview = entry.get("prerelease")?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isBoolean }?.asBoolean ?: return null
        val assets = entry.get("assets")?.takeIf { it.isJsonArray }?.asJsonArray ?: return null
        val apk = assets.any { value ->
            val asset = value as? JsonObject ?: return@any false
            val name = asset.get("name")?.asString
            name == "AndroClaw-${tag.removePrefix("v")}.apk" &&
                asset.get("state")?.asString == "uploaded" &&
                (asset.get("size")?.asLong ?: 0) > 0 &&
                asset.get("browser_download_url")?.asString == "https://github.com/$REPOSITORY/releases/download/$tag/$name"
        }
        return mapOf("tag" to tag, "url" to url, "draft" to draft, "preview" to preview, "hasApk" to apk)
    }

    fun runtime(context: Context): Map<String, Any?> {
        val policy = context.assets.open("runtime-policy.json").bufferedReader().use { gson.fromJson(it, JsonObject::class.java) }
        check(policy.get("schemaVersion").asInt == 1)
        val admittedEngine = policy.get("engine").asString
        val admittedNode = policy.get("node").asString
        check(version.matches(admittedEngine) && version.matches(admittedNode))
        val home = File(context.filesDir, "home")
        val packageFile = File(context.filesDir, "usr/lib/node_modules/openclaw/package.json")
        val installedEngine = packageVersion(packageFile)
        val env = EnvironmentBuilder.build(context)
        val node = CommandRunner.findExecutable("node", env)
        val installedNode =
            if (node == null || !home.isDirectory) {
                null
            } else {
                val result = CommandRunner.runExecutable(node.path, listOf("--version"), env, home, TIMEOUT_MS.toLong())
                result.stdout.trim().removePrefix("v").takeIf { result.exitCode == 0 && version.matches(it) }
            }
        return mapOf(
            "appVersion" to (context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "unknown"),
            "engine" to installedEngine,
            "node" to installedNode,
            "admittedEngine" to admittedEngine,
            "admittedNode" to admittedNode,
            "matchesPolicy" to (installedEngine == admittedEngine && installedNode == admittedNode),
        )
    }

    /** The admitted package manifest is about 149 KB; small generic settings limits do not apply. */
    internal fun packageVersion(file: File): String? =
        runCatching {
            check(file.canonicalFile == file && file.isFile && file.length() in 1..MAX_BYTES)
            file.reader().use { input ->
                val reader = JsonReader(input).apply { nestingLimit = 32 }
                gson.fromJson<JsonObject>(reader, JsonObject::class.java).get("version").asString.takeIf(version::matches)
            }
        }.getOrNull()

    /** Compatibility response for the earlier diagnostics screen; stable releases only. */
    fun legacyInfo(current: String): Map<String, Any?> {
        val catalog = catalog()
        catalog["error"]?.let { return mapOf("error" to "Release information is unavailable. Try App & engine updates in Settings.") }
        val entries = catalog["releases"] as? List<*> ?: emptyList<Any>()
        val latest =
            entries.mapNotNull { it as? Map<*, *> }
                .filter { it["draft"] == false && it["preview"] == false && it["hasApk"] == true }
                .mapNotNull { (it["tag"] as? String)?.removePrefix("v") }
                .filter { it.matches(Regex("[0-9]{1,9}\\.[0-9]{1,9}(?:\\.[0-9]{1,9})?")) }
                .maxWithOrNull { a, b -> compare(a, b) }
        return mapOf("currentVersion" to current, "latestVersion" to (latest ?: current), "updateAvailable" to (latest != null && compare(latest, current) > 0))
    }

    private fun compare(a: String, b: String): Int {
        val left = a.split('.').map { it.toLongOrNull() ?: return 0 }
        val right = b.split('.').map { it.toLongOrNull() ?: return 0 }
        return (0..2).map { left.getOrElse(it) { 0 }.compareTo(right.getOrElse(it) { 0 }) }.firstOrNull { it != 0 } ?: 0
    }
}
