package com.openclaw.android

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import java.io.File
import java.io.IOException

/** Complete consumer-state snapshot selection; unknown external storage is refused, never omitted. */
internal data class BackupSnapshotPlan(
    val assets: List<Source>,
) {
    data class Source(
        val kind: String,
        val directory: File,
    )

    companion object {
        fun create(
            home: File,
            config: JsonObject,
        ): BackupSnapshotPlan {
            denyIncludes(config)
            val privateHome = home.canonicalFile
            val state = File(privateHome, ".openclaw")
            val workspaces = mutableListOf<File>()
            val agents = config.getAsJsonObject("agents")
            agents?.getAsJsonObject("defaults")?.let { defaults ->
                defaults.get("workspace")?.let { workspaces.add(resolve(privateHome, it.asString)) }
            }
            val agentEntries =
                agents?.getAsJsonArray("list")?.map { it.asJsonObject }.orEmpty() +
                    agents
                        ?.getAsJsonObject("entries")
                        ?.entrySet()
                        ?.map { it.value.asJsonObject }
                        .orEmpty()
            for (agent in agentEntries) {
                agent.get("workspace")?.let { workspaces.add(resolve(privateHome, it.asString)) }
                agent.get("agentDir")?.let {
                    guard(
                        inside(resolve(privateHome, it.asString), state),
                        "Custom agent storage is outside the backup",
                    )
                }
            }
            config.getAsJsonObject("session")?.get("store")?.let {
                guard(inside(resolve(privateHome, it.asString), state), "Custom session storage is outside the backup")
            }
            val selected = mutableListOf(Source("state", state))
            for (workspace in workspaces.distinct().sortedBy { it.path.length }) {
                if (!inside(workspace, state)) {
                    guard(inside(workspace, privateHome), "A workspace is outside Android private storage")
                    guard(!inside(state, workspace), "A workspace contains the engine state")
                    if (selected.none { inside(workspace, it.directory) }) selected.add(Source("workspace", workspace))
                }
            }
            guard(selected.size <= MAX_ASSETS, "Too many workspace locations")
            selected.forEach {
                guard(it.directory.isDirectory, "A backup source directory is unavailable")
                guard(it.directory.canonicalFile == it.directory, "A backup source directory is a symbolic link")
            }
            return BackupSnapshotPlan(selected)
        }

        private fun denyIncludes(
            value: JsonElement,
            depth: Int = 0,
        ) {
            guard(depth <= MAX_CONFIG_DEPTH, "Backup configuration is nested too deeply")
            when {
                value.isJsonObject -> {
                    guard(!value.asJsonObject.has("\$include"), "External configuration includes are unsupported")
                    value.asJsonObject.entrySet().forEach { denyIncludes(it.value, depth + 1) }
                }
                value.isJsonArray -> value.asJsonArray.forEach { denyIncludes(it, depth + 1) }
            }
        }

        private fun resolve(
            home: File,
            value: String,
        ): File {
            guard(value.isNotEmpty() && !value.any(Char::isISOControl), "Invalid backup storage path")
            val expanded = if (value == "~" || value.startsWith("~/")) home.path + value.removePrefix("~") else value
            val file = if (expanded.startsWith('/')) File(expanded) else File(home, expanded)
            guard(file.normalize() == file, "A storage path contains unsupported traversal")
            return file
        }

        private fun inside(
            child: File,
            parent: File,
        ): Boolean = child == parent || child.path.startsWith(parent.path + File.separator)

        private fun guard(
            condition: Boolean,
            message: String,
        ) {
            if (!condition) throw IOException(message)
        }

        private const val MAX_ASSETS = 33
        private const val MAX_CONFIG_DEPTH = 32
    }
}
