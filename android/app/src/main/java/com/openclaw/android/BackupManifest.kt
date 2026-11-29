package com.openclaw.android

import com.google.gson.JsonObject
import java.io.IOException
import java.security.MessageDigest
import java.text.ParsePosition
import java.text.SimpleDateFormat
import java.util.Locale

/** Canonical OpenClaw manifest mapping. Archive-supplied absolute paths are never extraction targets. */
internal data class BackupManifest(
    val root: String,
    val createdAt: String,
    val runtimeVersion: String,
    val assets: List<Asset>,
) {
    data class Asset(
        val kind: String,
        val source: String,
        val archived: String,
        val target: String,
    )

    val manifestPath: String get() = "$root/manifest.json"

    /** A null result denotes only the manifest or a required parent directory, never arbitrary extra data. */
    fun targetFor(
        name: String,
        directory: Boolean,
    ): String? {
        val path = relativePath(name)
        if (path == manifestPath && !directory) return null
        for (asset in assets) {
            if (path == asset.archived) {
                if (!directory) throw IOException("A backup asset must be a directory")
                return asset.target
            }
            if (path.startsWith(asset.archived + "/")) {
                val suffix = path.removePrefix(asset.archived + "/")
                return listOf(asset.target, suffix).filter(String::isNotEmpty).joinToString("/")
            }
        }
        if (directory && assets.any { it.archived.startsWith("$path/") }) return null
        throw IOException("Archive entry is not declared in the backup manifest")
    }

    companion object {
        private const val MAX_ASSETS = 33
        private const val MAX_PATH = 4096
        private const val MAX_DEPTH = 128
        private const val HASH_BYTES = 16

        fun parse(data: JsonObject): BackupManifest {
            need(data["schemaVersion"]?.toString() == "1", "Unsupported backup schema")
            val root = text(data, "archiveRoot")
            need(root.matches(Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,160}")), "Invalid archive root")
            val created = text(data, "createdAt")
            need(validDate(created), "Invalid backup date")
            val runtime = text(data, "runtimeVersion")
            need(
                runtime.matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+(?:[-+][A-Za-z0-9.-]+)?")),
                "The backup does not identify its engine version",
            )
            val entries =
                data["assets"]?.takeIf { it.isJsonArray }?.asJsonArray
                    ?: throw IOException("Backup assets are missing")
            need(entries.size() in 1..MAX_ASSETS, "Unsupported number of backup assets")
            val assets =
                entries.map { entry ->
                    if (!entry.isJsonObject) throw IOException("Invalid backup asset")
                    asset(entry.asJsonObject, root)
                }
            need(
                assets.count { it.kind == "state" } == 1 && assets.map { it.archived }.distinct().size == assets.size,
                "A full backup must contain one unambiguous state asset",
            )
            val state = assets.single { it.kind == "state" }
            need(
                assets.none { it.kind == "workspace" && state.source.startsWith(it.source + "/") },
                "A workspace containing the engine state cannot be restored as a separate asset",
            )
            val mapped = mutableListOf<Asset>()
            for (asset in assets.sortedBy { it.source.length }) {
                val parent = mapped.filter { asset.source.startsWith(it.source + "/") }.maxByOrNull { it.source.length }
                val target =
                    if (parent == null) {
                        asset.target
                    } else {
                        listOf(parent.target, asset.source.removePrefix(parent.source + "/"))
                            .filter(String::isNotEmpty)
                            .joinToString("/")
                    }
                mapped.add(asset.copy(target = target))
            }
            return BackupManifest(root, created, runtime, mapped)
        }

        fun relativePath(value: String): String {
            val path = value.removeSuffix("/")
            val parts = path.split('/')
            need(path.isNotEmpty() && path.length <= MAX_PATH && !path.startsWith('/'), "Unsafe archive path")
            need('\\' !in path && !path.any(Char::isISOControl), "Unsafe archive path")
            need(parts.size <= MAX_DEPTH && parts.none { it in setOf("", ".", "..") }, "Unsafe archive path")
            return path
        }

        private fun asset(
            data: JsonObject,
            root: String,
        ): Asset {
            val kind = text(data, "kind")
            need(kind in setOf("state", "workspace"), "Unsupported backup asset type")
            val source = text(data, "sourcePath").removeSuffix("/")
            need(source.startsWith('/') && source != "/", "Invalid backup source path")
            relativePath(source.removePrefix("/"))
            val archived = relativePath(text(data, "archivePath"))
            need(archived == "$root/payload/posix$source", "Unsupported backup path mapping")
            val target = if (kind == "state") "" else "restored-workspaces/${digest(source)}"
            return Asset(kind, source, archived, target)
        }

        private fun text(
            data: JsonObject,
            key: String,
        ): String {
            val value = data[key]?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isString }?.asString
            if (value.isNullOrEmpty() || value.length > MAX_PATH || value.any(Char::isISOControl)) {
                throw IOException("Invalid backup metadata")
            }
            return value
        }

        private fun validDate(value: String): Boolean =
            listOf("yyyy-MM-dd'T'HH:mm:ss.SSSXXX", "yyyy-MM-dd'T'HH:mm:ssXXX").any { pattern ->
                val position = ParsePosition(0)
                val parsed = SimpleDateFormat(pattern, Locale.ROOT).apply { isLenient = false }.parse(value, position)
                parsed != null && position.index == value.length
            }

        private fun digest(value: String): String =
            MessageDigest
                .getInstance("SHA-256")
                .digest(value.toByteArray(Charsets.UTF_8))
                .take(HASH_BYTES)
                .joinToString("") { "%02x".format(it) }

        private fun need(
            condition: Boolean,
            message: String,
        ) {
            if (!condition) throw IOException(message)
        }
    }
}
