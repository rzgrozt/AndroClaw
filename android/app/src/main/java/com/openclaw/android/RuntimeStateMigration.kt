package com.openclaw.android

import android.content.Context
import android.system.Os
import com.google.gson.Gson
import com.google.gson.JsonObject
import java.io.File
import java.io.FileOutputStream

/** Snapshot and scoped migration only; activation remains a separate, confirmed native transaction. */
internal class RuntimeStateMigration(
    private val context: Context,
    private val stage: (String) -> Unit,
) {
    data class Prepared(
        val from: RuntimeChangeTransaction.Versions,
        val to: RuntimeChangeTransaction.Versions,
        val workspaces: List<String>,
    )

    private val root = context.filesDir.canonicalFile
    private val home = File(root, "home")
    private val work = File(root, RuntimeChangeTransaction.DIRECTORY)
    private val incoming = File(work, "incoming")
    private val helpers = File(work, "helpers")
    private val gson = Gson()

    fun prepare(candidate: RuntimeCandidate.Prepared): Prepared {
        check(RunLease.owner() == RunLease.RUNTIME_CHANGE)
        check(OpenClawService.snapshot.phase == "maintenance" && !GatewayControl.probePort())
        val compatibility = AppUpdates.runtime(context)
        val oldEngine = checkNotNull(compatibility["engine"] as? String)
        val oldNode = checkNotNull(compatibility["node"] as? String)
        check(oldEngine == "2026.10.2" && candidate.engine == "2026.10.2") { "This migration pair is not admitted" }
        val progress = File(work, "progress.json")
        check(progress.canonicalFile == progress && (!progress.exists() || progress.isFile && progress.delete()))
        stage("snapshot")
        val archive = File(work, "snapshot.tgz")
        check(archive.canonicalFile == archive && (!archive.exists() || archive.isFile && archive.delete()))
        val snapshot = BackupWorkspace(context, stage).snapshotForRuntime(archive)
        check(snapshot.manifest.runtimeVersion == oldEngine)
        val state = File(incoming, "state")
        check(state.canonicalFile == state && !state.exists() && state.mkdir())
        stage("extract_state")
        BackupArchiveStager { target, file -> Os.symlink(target, file.path) }.extract(archive, state)
        copy("runtime-compat/runtime-state.mjs", File(helpers, "runtime-state.mjs"))
        copy("backup-relocate.cjs", File(helpers, "backup-relocate.cjs"))
        val plan =
            gson.toJson(
                mapOf(
                    "fromEngine" to oldEngine,
                    "toEngine" to candidate.engine,
                    "agents" to snapshot.agents,
                    "assets" to snapshot.manifest.assets,
                ),
            )
        val file = File(helpers, "state-plan.json")
        write(file, plan.toByteArray(Charsets.UTF_8))
        stage("migrate_state")
        val node = File(incoming, "node/bin/node")
        val result =
            BackupHelpers.execute(
                node,
                listOf(File(helpers, "runtime-state.mjs").path, root.path),
                EnvironmentBuilder.build(context),
                home,
                MIGRATE_MS,
            )
        check(result.exitCode == 0 && result.stdout.length <= MAX_RECEIPT_BYTES) { "Candidate state migration did not finish" }
        val receipt = gson.fromJson(result.stdout, JsonObject::class.java)
        check(receipt.get("fromEngine").asString == oldEngine && receipt.get("engine").asString == candidate.engine)
        val paths = receipt.getAsJsonArray("workspaces").map { it.asString }
        check(paths.size <= 32)
        check(paths.all { relative -> snapshot.manifest.assets.any { it.kind == "workspace" && it.source == File(home, relative).path } })
        AndroidBackupFiles.syncTree(state)
        return Prepared(
            RuntimeChangeTransaction.Versions(oldEngine, oldNode),
            RuntimeChangeTransaction.Versions(candidate.engine, candidate.node),
            paths,
        )
    }

    /** Called after all migration helpers have stopped, immediately before native commit. */
    fun finalizeNodeLauncher() {
        check(RunLease.owner() == RunLease.RUNTIME_CHANGE)
        val node = File(incoming, "node/bin/node")
        val launcher = File(home, ".openclaw-android/bin/node")
        check(node.canonicalFile == node && node.isFile)
        check(launcher.canonicalFile == launcher && launcher.isFile && launcher.canExecute())
        val temporary = File(node.parentFile, "node.final.tmp")
        check(!temporary.exists() && temporary.canonicalFile == temporary)
        Os.symlink(launcher.path, temporary.path)
        check(temporary.renameTo(node))
        AndroidBackupFiles.syncDirectory(node.parentFile!!)
    }

    /** The native journal is installed, but not committed, while this authenticated check runs. */
    fun validateInstalled(expected: RuntimeChangeTransaction.Versions) {
        check(RunLease.owner() == RunLease.RUNTIME_CHANGE && !GatewayControl.probePort())
        val result =
            BackupHelpers.execute(
                File(home, ".openclaw-android/node/bin/node"),
                listOf(File(helpers, "runtime-state.mjs").path, root.path, "--verify-installed"),
                EnvironmentBuilder.build(context),
                home,
                MIGRATE_MS,
            )
        check(result.exitCode == 0 && result.stdout.length <= MAX_RECEIPT_BYTES) { "Installed runtime health could not be verified" }
        val receipt = gson.fromJson(result.stdout, JsonObject::class.java)
        check(receipt["engine"].asString == expected.engine && receipt["node"].asString == expected.node && receipt["healthy"].asBoolean)
    }

    private fun copy(
        asset: String,
        target: File,
    ) {
        context.assets.open(asset).use { write(target, it.readBytes()) }
    }

    private fun write(
        target: File,
        bytes: ByteArray,
    ) {
        check(target.canonicalFile == target)
        val temporary = File(target.parentFile, target.name + ".tmp")
        check(temporary.canonicalFile == temporary && (!temporary.exists() || temporary.isFile && temporary.delete()))
        check(temporary.createNewFile())
        FileOutputStream(temporary).use { output -> output.write(bytes); output.fd.sync() }
        check(temporary.renameTo(target))
        AndroidBackupFiles.syncDirectory(target.parentFile!!)
    }

    companion object {
        private const val MIGRATE_MS = 5 * 60 * 1000L
        private const val MAX_RECEIPT_BYTES = 256 * 1024
    }
}
