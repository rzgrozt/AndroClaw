package com.openclaw.android

import android.content.Context
import android.net.Uri
import java.io.InterruptedIOException
import java.util.UUID
import java.util.concurrent.Executors

/** Process-owned operations survive Activity and WebView replacement; passphrases stay in memory only. */
internal object BackupController {
    private data class State(
        val phase: String = "idle",
        val operation: String = "",
        val message: String = "",
        val restoreId: String? = null,
    )

    private data class Preview(
        val id: String,
        val date: String,
        val version: String,
        val files: Int,
        val bytes: Long,
    )

    private val executor = Executors.newSingleThreadExecutor { Thread(it, "AndroClawBackup") }
    private var current = State()
    private var events: NativeEventSink? = null
    private var password: CharArray? = null
    private var activeJob = false
    private var cancelled = false
    private var workerThread: Thread? = null
    private var workspace: BackupWorkspace? = null
    private var prepared: BackupArchiveStager.Result? = null
    private var preview: Preview? = null

    @Synchronized fun status(): Map<String, Any?> =
        mapOf(
            "phase" to current.phase,
            "operation" to current.operation,
            "message" to current.message,
            "busy" to activeJob,
            "canCancel" to (current.phase in CANCELLABLE),
            "preview" to preview,
            "restoreId" to current.restoreId,
        )

    @Synchronized fun begin(
        mode: String,
        secret: CharArray,
        eventBridge: NativeEventSink,
    ): Boolean {
        try {
            check(mode in setOf("export", "import"))
            check(!activeJob && current.phase in TERMINAL) { "Another backup operation is in progress" }
            require(secret.size in BackupCipher.MIN_PASSPHRASE..BackupCipher.MAX_PASSPHRASE)
            if (RunLease.owner() != null) {
                current = State("error", mode, "Another runtime action is finishing. Please try again.")
                return false
            }
            password = secret.copyOf()
            events = eventBridge
            cancelled = false
            prepared = null
            preview = null
            current = State("choosing", mode, "Choose a backup file location")
            return true
        } finally {
            secret.fill('\u0000')
        }
    }

    @Synchronized fun selected(
        context: Context,
        mode: String,
        uri: Uri?,
    ) {
        if (current.phase != "choosing" || current.operation != mode) return
        if (uri == null || uri.scheme != "content") {
            password?.fill('\u0000')
            password = null
            current = State("cancelled", mode, "No file selected. Your assistant is unchanged.")
            return
        }
        start(context) { work ->
            val secret = synchronized(this) { checkNotNull(password) }
            if (mode == "export") {
                work.export(uri, secret)
                State("complete", mode, "Encrypted backup saved")
            } else {
                val result = work.prepareRestore(uri, secret)
                synchronized(this) {
                    checkCancelled()
                    prepared = result
                    preview =
                        Preview(
                            UUID.randomUUID().toString(),
                            result.manifest.createdAt,
                            result.manifest.runtimeVersion,
                            result.files,
                            result.bytes,
                        )
                }
                State("ready", mode, "Backup verified. Review it before replacing your assistant data.")
            }
        }
    }

    @Synchronized fun confirm(
        context: Context,
        id: String,
    ) {
        check(
            !activeJob && current.phase == "ready" && preview?.id == id,
        ) { "This restore preview is no longer current" }
        val result = checkNotNull(prepared)
        cancelled = false
        start(context) { work ->
            work.restore(result) {
                synchronized(this) {
                    checkCancelled()
                    current = State("replacing", "import", "Restoring your assistant data")
                }
            }
            synchronized(this) {
                prepared = null
                preview = null
            }
            State("restored", "import", "Your assistant data has been restored", id)
        }
    }

    @Synchronized fun cancel(context: Context): Boolean {
        if (current.phase !in CANCELLABLE) return false
        cancelled = true
        password?.fill('\u0000')
        if (activeJob) {
            current = current.copy(phase = "cancelling", message = "Stopping safely…")
            workerThread?.interrupt()
            workspace?.interruptIO()
        } else if (current.phase == "ready") {
            start(context) { work ->
                work.discardStage()
                synchronized(this) {
                    prepared = null
                    preview = null
                }
                State("cancelled", "import", "Restore cancelled. Current assistant data is unchanged.")
            }
            current = current.copy(phase = "cancelling", message = "Discarding the unconfirmed restore…")
        } else {
            password = null
            current = State("cancelled", current.operation, "Backup cancelled. Your assistant data is unchanged.")
        }
        return true
    }

    @Synchronized fun pickerFailed() {
        if (current.phase != "choosing") return
        password?.fill('\u0000')
        password = null
        current = State("error", current.operation, "Android could not open a document picker. Try again.")
    }

    /** Invoked only under this object's monitor. Completion also takes the monitor before another job can start. */
    private fun start(
        context: Context,
        action: (BackupWorkspace) -> State,
    ) {
        activeJob = true
        current = current.copy(phase = "starting", message = "Preparing your backup operation…")
        val application = context.applicationContext
        executor.execute { startWorker(application, action) }
    }

    private fun startWorker(
        context: Context,
        action: (BackupWorkspace) -> State,
    ) {
        val work =
            try {
                BackupWorkspace(context) { phase -> update(phase) }
            } catch (_: Exception) {
                synchronized(this) {
                    password?.fill('\u0000')
                    password = null
                    activeJob = false
                    current =
                        State(
                            "error",
                            current.operation,
                            "Private backup storage is unavailable. Check storage and retry.",
                        )
                }
                return
            }
        synchronized(this) { workspace = work }
        run(work, action)
    }

    private fun run(
        work: BackupWorkspace,
        action: (BackupWorkspace) -> State,
    ) {
        var result: State
        synchronized(this) { workerThread = Thread.currentThread() }
        try {
            // A ready-preview cancellation deliberately starts a cleanup job with no archive work.
            val discarding = synchronized(this) { cancelled && prepared != null }
            if (!discarding) synchronized(this) { checkCancelled() }
            result = action(work)
            synchronized(this) { if (cancelled && result.phase !in setOf("restored", "cancelled")) checkCancelled() }
        } catch (_: Exception) {
            val failed = synchronized(this) { current }
            result =
                if (synchronized(this) { cancelled }) {
                    State("cancelled", failed.operation, "Stopped safely. Current assistant data is unchanged.")
                } else {
                    State("error", failed.operation, failureMessage(failed.phase))
                }
            // Clear the interrupt before cleanup; replacement journals are retained if rollback needs recovery.
            Thread.interrupted()
            runCatching { work.discardAfterFailure() }
            synchronized(this) {
                prepared = null
                preview = null
            }
        } finally {
            Thread.interrupted()
            synchronized(this) {
                password?.fill('\u0000')
                password = null
            }
        }
        val cleaned = runCatching { work.cleanup() }.isSuccess
        synchronized(this) {
            current =
                if (cleaned) {
                    result
                } else {
                    State(
                        "error",
                        current.operation,
                        "Private backup cleanup needs attention. Check free storage and retry.",
                        result.restoreId,
                    )
                }
            activeJob = false
            workerThread = null
            workspace = null
            events?.emit("backup_state", status())
        }
    }

    @Synchronized private fun update(phase: String) {
        checkCancelled()
        current = current.copy(phase = phase, message = STAGES.getValue(phase))
        events?.emit("backup_state", status())
    }

    private fun checkCancelled() {
        if (cancelled || Thread.currentThread().isInterrupted) throw InterruptedIOException("Backup stopped")
    }

    private fun failureMessage(phase: String): String =
        when (phase) {
            "unlocking" ->
                "The passphrase did not unlock this backup, or the file is " +
                    "damaged. Current data is unchanged."
            "checking" -> "This backup is damaged or uses another engine version. Current data is unchanged."
            "pausing" ->
                "The assistant could not pause safely. Close any terminal-run " +
                    "engine or installation, then retry."
            "saving" -> "The backup could not be saved. Delete any incomplete selected file and try again."
            "replacing", "validating" ->
                "Restore could not finish. AndroClaw will attempt to recover the " +
                    "previous state before restarting. Check runtime status."
            else ->
                "This backup operation could not finish. Check free storage. " +
                    "Custom storage paths or unsupported links may need migration."
        }

    private val TERMINAL = setOf("idle", "complete", "restored", "cancelled", "error")
    private val CANCELLABLE =
        setOf(
            "choosing",
            "starting",
            "pausing",
            "snapshot",
            "verifying",
            "encrypting",
            "saving",
            "unlocking",
            "checking",
            "staging",
            "relocating",
            "ready",
        )
    private val STAGES =
        mapOf(
            "pausing" to "Pausing the assistant safely…",
            "snapshot" to "Taking a private snapshot…",
            "verifying" to "Verifying the snapshot with OpenClaw…",
            "encrypting" to "Encrypting your backup…",
            "saving" to "Saving the encrypted file…",
            "unlocking" to "Unlocking the selected backup…",
            "checking" to "Checking the archive and engine version…",
            "staging" to "Preparing a private restore copy…",
            "relocating" to "Adapting the backup to this device…",
            "validating" to "Validating restored configuration…",
        )
}
