package com.openclaw.android

import android.content.Context
import com.google.gson.Gson
import com.google.gson.JsonObject
import com.google.gson.stream.JsonReader
import java.io.File
import java.io.FileOutputStream

/** Prepares private binaries only. The process-owned update coordinator must own maintenance and staging. */
internal class RuntimeCandidate(
    private val context: Context,
) {
    data class Prepared(
        val engine: String,
        val node: String,
        val inventoryEntries: Int,
    )

    private val root = context.filesDir.canonicalFile
    private val work = File(root, RuntimeChangeTransaction.DIRECTORY)
    private val gson = Gson()

    fun prepare(): Prepared {
        check(RunLease.owner() == RunLease.RUNTIME_CHANGE)
        check(work.canonicalFile == work && work.isDirectory)
        val incoming = File(work, "incoming")
        check(incoming.canonicalFile == incoming && incoming.isDirectory)
        val helpers = File(work, "helpers")
        check(helpers.canonicalFile == helpers && (helpers.isDirectory || helpers.mkdir()))
        check(helpers.setReadable(false, false) && helpers.setWritable(false, false) && helpers.setExecutable(false, false))
        check(helpers.setReadable(true, true) && helpers.setWritable(true, true) && helpers.setExecutable(true, true))
        val names = listOf("runtime-candidate.mjs", "openclaw-patch-hardlink.sh") + ArchiveCompatibility.assets
        for (name in names) copyAsset("runtime-compat/$name", File(helpers, name))
        val policy = File(helpers, "runtime-policy.json")
        copyAsset("runtime-policy.json", policy)
        val admitted = read(policy)
        val progress = File(work, "progress.json")
        check(progress.canonicalFile == progress && (!progress.exists() || progress.isFile && progress.delete()))
        val env = EnvironmentBuilder.build(context)
        val node = CommandRunner.findExecutable("node", env) ?: error("The current Node runtime is unavailable")
        val result = BackupHelpers.execute(node, listOf(File(helpers, "runtime-candidate.mjs").path, root.path), env, File(root, "home"), PREPARE_MS)
        check(result.exitCode == 0 && result.stdout.length <= MAX_JSON_BYTES) { "Runtime candidate preparation did not finish" }
        val prepared = gson.fromJson(result.stdout, JsonObject::class.java)
        check(prepared.get("engine").asString == admitted.get("engine").asString)
        check(prepared.get("node").asString == admitted.get("node").asString)
        check(prepared.get("engineRoot").asString == File(incoming, "engine").path)
        check(prepared.get("nodeRoot").asString == File(incoming, "node").path)
        val entries = prepared.get("inventoryEntries").asInt
        check(entries in 1..100_000)
        return Prepared(prepared.get("engine").asString, prepared.get("node").asString, entries)
    }

    /** Transient progress is never evidence that an operation is still running or committed. */
    fun progress(): Map<String, Any?> {
        val file = File(work, "progress.json")
        if (!file.isFile) return emptyMap()
        val value = read(file)
        val stage = value.get("stage")?.asString
        if (stage !in STAGES) return emptyMap()
        fun count(key: String): Long? =
            value.get(key)?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isNumber }?.asLong
                ?.takeIf { it in 0..MAX_DOWNLOAD_BYTES }
        return mapOf("stage" to stage, "received" to count("received"), "total" to count("total"))
    }

    private fun read(file: File): JsonObject {
        check(file.canonicalFile == file && file.isFile && file.length() in 1..MAX_JSON_BYTES)
        return file.reader(Charsets.UTF_8).use { input ->
            gson.fromJson(JsonReader(input).apply { nestingLimit = 8 }, JsonObject::class.java)
        }
    }

    private fun copyAsset(
        name: String,
        target: File,
    ) {
        check(target.canonicalFile == target)
        val temp = File(target.parentFile, target.name + ".tmp")
        check(temp.canonicalFile == temp && (!temp.exists() || temp.isFile && temp.delete()) && temp.createNewFile())
        FileOutputStream(temp).use { output ->
            context.assets.open(name).use { it.copyTo(output) }
            output.fd.sync()
        }
        check(temp.renameTo(target))
        AndroidBackupFiles.syncDirectory(target.parentFile!!)
    }

    companion object {
        private const val PREPARE_MS = 15 * 60 * 1000L
        private const val MAX_JSON_BYTES = 4096
        private const val MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024L
        private val STAGES =
            setOf("download_node", "extract_node", "download_engine", "install_engine", "postinstall", "verify_inventory", "adapt_engine", "candidate_prepared", "inspect_state", "relocate_state", "stage_plugins", "migrate_databases", "check_staged_health", "finalize_state_paths", "state_prepared")
    }
}
