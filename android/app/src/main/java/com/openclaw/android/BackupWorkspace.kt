package com.openclaw.android

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.stream.JsonReader
import java.io.Closeable
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.InterruptedIOException
import java.io.OutputStream
import java.security.SecureRandom

/** Blocking worker operations. Owns no Activity and never exposes plaintext to a document provider. */
internal class BackupWorkspace(
    private val context: Context,
    private val stage: (String) -> Unit,
) {
    private val gson = Gson()
    private val home = File(context.filesDir, "home").canonicalFile
    private val cache = File(home, ".androclaw-backup")
    private val transaction = RestoreTransaction(home, AndroidBackupFiles::syncDirectory)
    private var stagingStarted = false

    @Volatile private var active: Closeable? = null

    data class RuntimeSnapshot(
        val manifest: BackupManifest,
        val agents: JsonArray,
    )

    /** Called only by the runtime coordinator while its maintenance lease keeps the host stopped. */
    fun snapshotForRuntime(archive: File): RuntimeSnapshot {
        check(RunLease.owner() == RunLease.RUNTIME_CHANGE)
        check(OpenClawService.snapshot.phase == "maintenance" && !GatewayControl.probePort())
        check(ProcScan().externalRunners("").isEmpty() && noUnownedEngine())
        val env = EnvironmentBuilder.build(context)
        val executable = CommandRunner.findExecutable("openclaw", env) ?: error("Engine executable is missing")
        val result = BackupHelpers.execute(executable, listOf("agents", "list", "--json"), env, home, MIGRATE_MS)
        check(result.exitCode == 0 && result.stdout.length <= JSON_BYTES)
        val agents = gson.fromJson(result.stdout, JsonArray::class.java)
        check(agents.size() in 1..256)
        val plan = BackupSnapshotPlan.create(home, readJson(File(home, ".openclaw/openclaw.json")))
        createArchive(archive)
        val manifest = BackupArchiveReader.manifest(archive)
        plan.validateArchive(manifest, version())
        verifyArchive(archive)
        return RuntimeSnapshot(manifest, agents)
    }

    fun export(
        uri: Uri,
        password: CharArray,
    ) {
        prepareCache()
        val archive = File(cache, "archive.tgz")
        withHostPaused {
            stage("snapshot")
            val plan = BackupSnapshotPlan.create(home, readJson(File(transaction.state, "openclaw.json")))
            createArchive(archive)
            plan.validateArchive(BackupArchiveReader.manifest(archive), version())
            stage("verifying")
            verifyArchive(archive)
        }
        stage("encrypting")
        val encrypted = File(cache, "encrypted.androclaw")
        privateOutput(encrypted).use { output -> archive.inputStream().use { BackupCipher.seal(it, output, password) } }
        password.fill('\u0000')
        stage("saving")
        val output = context.contentResolver.openOutputStream(uri, "wt") ?: throw IOException("No document output")
        track(output) { destination -> encrypted.inputStream().use { copy(it, destination) } }
    }

    fun prepareRestore(
        uri: Uri,
        password: CharArray,
    ): BackupArchiveStager.Result {
        prepareCache()
        stage("unlocking")
        val archive = File(cache, "archive.tgz")
        val input = context.contentResolver.openInputStream(uri) ?: throw IOException("No document input")
        track(input) { source -> privateOutput(archive).use { BackupCipher.open(source, it, password) } }
        password.fill('\u0000')
        stage("checking")
        val manifest = BackupArchiveReader.manifest(archive)
        check(manifest.runtimeVersion == version()) { "Engine versions must match before restoring" }
        return withHostPaused {
            stage("verifying")
            verifyArchive(archive)
            stage("staging")
            stagingStarted = true
            val incoming = transaction.stage()
            val extracted =
                BackupArchiveStager { target, link -> android.system.Os.symlink(target, link.path) }
                    .extract(archive, incoming)
            stage("relocating")
            relocate(incoming, manifest)
            configurePrivateHost(incoming)
            AndroidBackupFiles.syncTree(incoming)
            extracted
        }
    }

    fun restore(
        expected: BackupArchiveStager.Result,
        replacing: () -> Unit,
    ) {
        stagingStarted = true
        withHostPaused {
            check(expected.manifest.runtimeVersion == version()) { "Engine version changed after preview" }
            checkInterrupted()
            replacing()
            transaction.replace {
                stage("validating")
                val env = EnvironmentBuilder.build(context)
                val executable = CommandRunner.findExecutable("openclaw", env) ?: error("Engine executable is missing")
                val result =
                    BackupHelpers.execute(
                        executable,
                        listOf("config", "validate"),
                        env,
                        home,
                        VALIDATE_MS,
                    )
                check(result.exitCode == 0) { "The installed engine refused restored configuration" }
            }
        }
    }

    fun discardAfterFailure() {
        if (stagingStarted) discardStage()
    }

    fun discardStage() {
        check(RunLease.tryAcquire(RunLease.BACKUP)) { "Another runtime operation is in progress" }
        try {
            BackupHelpers.ensureClean()
            transaction.discardStage()
        } finally {
            RunLease.release(RunLease.BACKUP)
        }
    }

    fun cleanup() {
        BackupHelpers.ensureClean()
        // Fixed private files only; never resolve a user-supplied cleanup path or follow links.
        if (!cache.exists()) return
        check(cache.canonicalFile == cache && cache.isDirectory)
        val children = cache.listFiles() ?: throw IOException("Cannot inspect backup cache")
        for (child in children) {
            check(child.canonicalFile == child && child.isFile)
            check(child.delete())
        }
    }

    fun interruptIO() {
        runCatching { active?.close() }
    }

    private fun <T> withHostPaused(action: () -> T): T {
        check(RunLease.tryAcquire(RunLease.BACKUP)) { "Another runtime operation is in progress" }
        try {
            stage("pausing")
            val intent = Intent(context, OpenClawService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
            val deadline = SystemClock.elapsedRealtime() + PAUSE_MS
            while (OpenClawService.snapshot.phase != "maintenance" || GatewayControl.probePort()) {
                checkInterrupted()
                check(SystemClock.elapsedRealtime() < deadline) { "Gateway shutdown could not be confirmed" }
                Thread.sleep(POLL_MS)
            }
            check(ProcScan().externalRunners("").isEmpty()) { "An external update is running" }
            check(noUnownedEngine()) { "Another engine process is active" }
            checkInterrupted()
            return action()
        } finally {
            RunLease.release(RunLease.BACKUP)
        }
    }

    private fun noUnownedEngine(): Boolean {
        val scan = ProcScan()
        return scan.pids().none { pid ->
            scan.cmdline(pid).orEmpty().any { argument ->
                val name = File(argument).name
                name in setOf("openclaw", "openclaw-gateway", "openclaw.mjs") || "/node_modules/openclaw/" in argument
            }
        }
    }

    private fun createArchive(archive: File) {
        check(!archive.exists() && archive.canonicalFile == archive)
        val env = EnvironmentBuilder.build(context)
        val executable = CommandRunner.findExecutable("openclaw", env) ?: error("Engine executable is missing")
        val result =
            BackupHelpers.execute(
                executable,
                listOf("backup", "create", "--output", archive.path, "--json"),
                env,
                home,
                MIGRATE_MS,
            )
        check(result.exitCode == 0) { "The installed engine could not create a consistent backup snapshot" }
        check(archive.canonicalFile == archive && archive.isFile && archive.length() in 1..BackupCipher.MAX_BYTES)
        check(archive.setReadable(false, false) && archive.setWritable(false, false))
        check(archive.setReadable(true, true) && archive.setWritable(true, true))
    }

    private fun verifyArchive(archive: File) {
        val env = EnvironmentBuilder.build(context)
        val executable = CommandRunner.findExecutable("openclaw", env) ?: error("Engine executable is missing")
        val result = BackupHelpers.execute(executable, listOf("backup", "verify", archive.path), env, home, MIGRATE_MS)
        check(result.exitCode == 0) { "The installed engine refused the backup archive" }
    }

    private fun relocate(
        incoming: File,
        manifest: BackupManifest,
    ) {
        val script = File(cache, "backup-relocate.cjs")
        context.assets.open("backup-relocate.cjs").use { input -> privateOutput(script).use { copy(input, it) } }
        val plan = File(cache, "mapping.json")
        privateOutput(
            plan,
        ).use { it.write(gson.toJson(mapOf("assets" to manifest.assets)).toByteArray(Charsets.UTF_8)) }
        val env = EnvironmentBuilder.build(context)
        val node = CommandRunner.findExecutable("node", env) ?: error("Node executable is missing")
        val result =
            BackupHelpers.execute(
                node,
                listOf(script.path, incoming.path, transaction.state.path, plan.path),
                env,
                home,
                MIGRATE_MS,
            )
        check(result.exitCode == 0 && result.stdout.lineSequence().any { it == "ANDROCLAW_RELOCATED" }) {
            "Backup paths could not be migrated safely"
        }
    }

    private fun configurePrivateHost(incoming: File) {
        val file = File(incoming, "openclaw.json")
        val config = readJson(file)
        val gateway = config.getAsJsonObject("gateway")
        val auth =
            JsonObject().apply {
                addProperty("mode", "token")
                addProperty(
                    "token",
                    ByteArray(TOKEN_BYTES)
                        .also {
                            SecureRandom().nextBytes(it)
                        }.joinToString("") { "%02x".format(it) },
                )
            }
        gateway.add("auth", auth)
        val control = gateway.getAsJsonObject("controlUi") ?: JsonObject().also { gateway.add("controlUi", it) }
        control.add("allowedOrigins", JsonArray().apply { add(TrustedAppContent.ORIGIN) })
        control.remove("dangerouslyAllowHostHeaderOriginFallback")
        control.remove("dangerouslyDisableDeviceAuth")
        FileOutputStream(file).use {
            it.write(gson.toJson(config).toByteArray(Charsets.UTF_8))
            it.fd.sync()
        }
    }

    private fun version(): String =
        readJson(File(context.filesDir, "usr/lib/node_modules/openclaw/package.json"))["version"].asString

    private fun readJson(file: File): JsonObject {
        check(file.canonicalFile == file && file.isFile && file.length() <= JSON_BYTES)
        return file.reader(Charsets.UTF_8).use { source ->
            val reader = JsonReader(source).apply { nestingLimit = JSON_DEPTH }
            checkNotNull(gson.fromJson(reader, JsonObject::class.java))
        }
    }

    private fun prepareCache() {
        BackupHelpers.ensureClean()
        check(cache.canonicalFile == cache)
        check(cache.isDirectory || cache.mkdir())
        check(cache.setReadable(false, false) && cache.setWritable(false, false) && cache.setExecutable(false, false))
        check(cache.setReadable(true, true) && cache.setWritable(true, true) && cache.setExecutable(true, true))
        cleanup()
    }

    private fun privateOutput(file: File): FileOutputStream {
        check(!file.exists() && file.canonicalFile == file && file.createNewFile())
        check(file.setReadable(false, false) && file.setWritable(false, false))
        check(file.setReadable(true, true) && file.setWritable(true, true))
        return FileOutputStream(file)
    }

    private fun <T : Closeable, R> track(
        stream: T,
        action: (T) -> R,
    ): R {
        active = stream
        try {
            return stream.use(action)
        } finally {
            active = null
        }
    }

    private fun copy(
        input: InputStream,
        output: OutputStream,
    ) {
        val buffer = ByteArray(BUFFER)
        while (true) {
            checkInterrupted()
            val read = input.read(buffer)
            if (read < 0) break
            output.write(buffer, 0, read)
        }
    }

    private fun checkInterrupted() {
        if (Thread.currentThread().isInterrupted) throw InterruptedIOException("Backup stopped")
    }

    companion object {
        private const val PAUSE_MS = 45_000L
        private const val POLL_MS = 100L
        private const val VALIDATE_MS = 60_000L
        private const val MIGRATE_MS = 120_000L
        private const val BUFFER = 64 * 1024
        private const val TOKEN_BYTES = 32
        private const val JSON_BYTES = 32L * 1024 * 1024
        private const val JSON_DEPTH = 32
    }
}
