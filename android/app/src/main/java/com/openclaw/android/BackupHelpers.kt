package com.openclaw.android

import java.io.File
import java.io.IOException
import java.util.UUID

/** Token-bound cleanup also finds orphaned helpers after app process death. */
internal class BackupProcessReaper(
    private val scan: ProcScan = ProcScan(),
    private val signal: (Int, Int) -> Unit = { pid, sig -> SafeSignal.send(pid, sig) },
    private val clock: () -> Long = { System.nanoTime() / NANOS_PER_MS },
    private val sleep: (Long) -> Unit = Thread::sleep,
) {
    fun clean(token: String? = null) {
        val tokens = if (token == null) staleTokens() else setOf(token)
        val deadline = clock() + STOP_MS
        var interrupted = Thread.interrupted()
        try {
            while (true) {
                val remaining = tokens.flatMap { value -> scan.pidsWithToken(value).map { it to value } }
                if (remaining.isEmpty()) break
                if (clock() >= deadline) throw IOException("Backup helper shutdown could not be confirmed")
                signalRemaining(remaining)
                try {
                    sleep(POLL_MS)
                } catch (_: InterruptedException) {
                    interrupted = true
                }
            }
        } finally {
            if (interrupted) Thread.currentThread().interrupt()
        }
    }

    private fun signalRemaining(remaining: List<Pair<Int, String>>) {
        for ((pid, value) in remaining) {
            // A recycled pid can no longer be signalled under the old process's token.
            if (scan.environ(pid)?.contains("${ToolSignal.ENV_NAME}=$value") == true) signal(pid, RunSignal.SIGKILL)
        }
    }

    private fun staleTokens(): Set<String> =
        scan
            .pids()
            .flatMap { scan.environ(it).orEmpty() }
            .filter { it.startsWith("${ToolSignal.ENV_NAME}=$PREFIX") }
            .map { it.substringAfter('=') }
            .toSet()

    companion object {
        const val PREFIX = "androclaw-backup-"
        private const val STOP_MS = 5_000L
        private const val POLL_MS = 25L
        private const val NANOS_PER_MS = 1_000_000L
    }
}

internal object BackupHelpers {
    private var dirty = true

    @Synchronized fun ensureClean() {
        if (!dirty) return
        BackupProcessReaper().clean()
        dirty = false
    }

    @Synchronized fun execute(
        executable: File,
        args: List<String>,
        env: Map<String, String>,
        home: File,
        timeoutMs: Long,
    ): CommandRunner.CommandResult {
        ensureClean()
        val token = BackupProcessReaper.PREFIX + UUID.randomUUID()
        dirty = true
        try {
            return CommandRunner.runExecutable(
                executable.path,
                args,
                env + (ToolSignal.ENV_NAME to token),
                home,
                timeoutMs,
            )
        } finally {
            BackupProcessReaper().clean(token)
            dirty = false
        }
    }
}
