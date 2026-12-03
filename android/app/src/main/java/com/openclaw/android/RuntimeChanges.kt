package com.openclaw.android

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import java.io.File
import java.io.InterruptedIOException
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Process-owned runtime operation. A prepared preview keeps maintenance and the lease until decided. */
internal object RuntimeChanges {
    private data class State(
        val phase: String = "idle",
        val message: String = "",
        val busy: Boolean = false,
        val preview: Preview? = null,
        val changeId: String? = null,
    )

    private data class Preview(
        val id: String,
        val from: RuntimeChangeTransaction.Versions,
        val to: RuntimeChangeTransaction.Versions,
    )

    private val executor = Executors.newSingleThreadExecutor { Thread(it, "AndroClawRuntimeChange") }
    private var current = State()
    private var events: EventBridge? = null
    private var worker: Thread? = null
    private var decision: CountDownLatch? = null
    private var confirmed = false
    private var cancelled = false

    fun status(context: Context): Map<String, Any?> {
        val saved = synchronized(this) { current }
        // Never hold the controller monitor during transaction IO; commit validation updates this object.
        val previous = if (saved.busy) null else runCatching { AndroidRuntimeChanges.transaction(context.filesDir).previousVersions() }.getOrNull()
        val progress = if (saved.busy && saved.phase in setOf("preparing", "migrating")) {
            runCatching { RuntimeCandidate(context).progress() }.getOrDefault(emptyMap())
        } else emptyMap()
        return mapOf(
            "phase" to saved.phase,
            "message" to saved.message,
            "busy" to saved.busy,
            "canCancel" to (saved.busy && saved.phase in CANCELLABLE),
            "preview" to saved.preview,
            "previous" to previous,
            "progress" to progress,
            "changeId" to saved.changeId,
        )
    }

    @Synchronized fun begin(context: Context, eventBridge: EventBridge, rollback: Boolean = false): Boolean {
        if (current.busy) return false
        if (!RunLease.tryAcquire(RunLease.RUNTIME_CHANGE)) {
            current = State("error", "Another runtime action is finishing. Please try again.")
            return false
        }
        events = eventBridge
        cancelled = false
        confirmed = false
        decision = CountDownLatch(1)
        current = State("pausing", "Stopping the assistant to protect your data…", true)
        events?.emit("runtime_change", statusWithoutIO())
        val application = context.applicationContext
        executor.execute { run(application, rollback) }
        return true
    }

    @Synchronized fun confirm(id: String): Boolean {
        if (current.phase != "ready" || current.preview?.id != id || cancelled) return false
        confirmed = true
        decision?.countDown()
        return true
    }

    @Synchronized fun cancel(): Boolean {
        if (!current.busy || current.phase !in CANCELLABLE) return false
        cancelled = true
        current = current.copy(phase = "cancelling", message = "Stopping safely…", preview = null)
        worker?.interrupt()
        decision?.countDown()
        return true
    }

    private fun run(context: Context, rollback: Boolean) {
        var transaction: RuntimeChangeTransaction? = null
        var result: State
        var replaced = false
        var quiesced = false
        synchronized(this) { worker = Thread.currentThread() }
        try {
            val operation = AndroidRuntimeChanges.transaction(context.filesDir)
            transaction = operation
            pauseHost(context)
            quiesced = true
            BackupHelpers.ensureClean()
            operation.recover()
            checkCancelled()
            if (rollback) {
                checkNotNull(operation.previousVersions()) { "A matching previous runtime is not available" }
                critical("rolling_back", "Restoring the previous runtime and its matching data…")
                operation.rollbackCommitted()
            } else {
                operation.stage()
                update("preparing", "Preparing the runtime admitted by this app…")
                val candidate = RuntimeCandidate(context).prepare()
                checkCancelled()
                val migration = RuntimeStateMigration(context) { stage -> update("migrating", stageMessage(stage)) }
                val prepared = migration.prepare(candidate)
                checkCancelled()
                val preview = Preview(UUID.randomUUID().toString(), prepared.from, prepared.to)
                synchronized(this) {
                    checkCancelled()
                    current = State("ready", "Runtime and data checks passed. The assistant is paused while you review.", true, preview)
                    events?.emit("runtime_change", statusWithoutIO())
                }
                check(checkNotNull(decision).await(REVIEW_MINUTES, TimeUnit.MINUTES)) { "The runtime preview expired" }
                synchronized(this) {
                    checkCancelled()
                    check(confirmed)
                    critical("applying", "Applying the verified runtime and matching data…")
                }
                migration.finalizeNodeLauncher()
                operation.commit(prepared.from, prepared.to, prepared.workspaces) {
                    update("validating", "Checking the installed runtime before accepting it…")
                    migration.validateInstalled(prepared.to)
                }
            }
            replaced = true
            result = State("complete", if (rollback) "Previous runtime and data restored. Newer data is retained privately for recovery." else "Runtime applied. Your previous runtime and matching data are available for rollback.", changeId = UUID.randomUUID().toString())
        } catch (_: Exception) {
            result = State(if (synchronized(this) { cancelled }) "cancelled" else "error", "Runtime change stopped. Recovery will be verified before the assistant starts.")
        } finally {
            // Do not let an interrupt skip reaping, journal recovery or private plaintext cleanup.
            Thread.interrupted()
        }
        val safe = !quiesced || runCatching {
            BackupHelpers.ensureClean()
            checkNotNull(transaction).recover()
            checkNotNull(transaction).discardStage()
        }.isSuccess
        if (!safe) result = result.copy(phase = "error", message = "Private runtime recovery needs attention. Open runtime diagnostics before retrying.")
        synchronized(this) {
            // Preserve the reconnect signal even if only cleanup failed after a completed replacement.
            if (replaced && result.changeId == null) result = result.copy(changeId = UUID.randomUUID().toString())
            current = result
            worker = null
            decision = null
            RunLease.release(RunLease.RUNTIME_CHANGE)
            events?.emit("runtime_change", statusWithoutIO())
        }
        // The service retains the user's enabled/paused preference and resumes on its next tick.
    }

    private fun pauseHost(context: Context) {
        val intent = Intent(context, OpenClawService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
        val deadline = SystemClock.elapsedRealtime() + PAUSE_MS
        while (OpenClawService.snapshot.phase != "maintenance" || GatewayControl.probePort()) {
            checkCancelled()
            check(SystemClock.elapsedRealtime() < deadline) { "Gateway shutdown could not be confirmed" }
            Thread.sleep(POLL_MS)
        }
        val scan = ProcScan()
        check(scan.externalRunners("").isEmpty())
        check(scan.pids().none { pid ->
            scan.cmdline(pid).orEmpty().any { argument ->
                File(argument).name in setOf("openclaw", "openclaw-gateway", "openclaw.mjs") || "/node_modules/openclaw/" in argument
            }
        }) { "Another engine process is active" }
    }

    @Synchronized private fun checkCancelled() {
        if (cancelled || Thread.currentThread().isInterrupted) throw InterruptedIOException("Runtime change cancelled")
    }

    @Synchronized private fun critical(phase: String, message: String) {
        checkCancelled()
        current = State(phase, message, true)
        events?.emit("runtime_change", statusWithoutIO())
    }

    @Synchronized private fun update(phase: String, message: String) {
        if (cancelled) return
        current = current.copy(phase = phase, message = message)
        events?.emit("runtime_change", statusWithoutIO())
    }

    private fun statusWithoutIO(): Map<String, Any?> = mapOf("phase" to current.phase, "busy" to current.busy, "changeId" to current.changeId)

    private fun stageMessage(stage: String): String = when (stage) {
        "snapshot" -> "Creating and verifying your pre-change backup…"
        "extract_state" -> "Preparing a private copy of your data…"
        else -> "Checking migration in the private data copy…"
    }

    private const val REVIEW_MINUTES = 15L
    private const val PAUSE_MS = 30_000L
    private const val POLL_MS = 100L
    private val CANCELLABLE = setOf("pausing", "preparing", "migrating", "ready")
}
