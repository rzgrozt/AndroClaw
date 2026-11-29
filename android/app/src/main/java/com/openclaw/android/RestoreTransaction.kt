package com.openclaw.android

import com.google.gson.Gson
import com.google.gson.JsonObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * Replaces canonical state only after an importer has authenticated and validated [stage].
 * Callers serialize with RunLease, stop the owned Gateway, and supply a real directory fsync.
 * Fixed sibling paths keep renames on one filesystem; no archive path becomes a destination.
 */
internal class RestoreTransaction(
    home: File,
    private val syncDirectory: (File) -> Unit,
    private val rename: (File, File) -> Boolean = File::renameTo,
) {
    private val root = home.canonicalFile
    val state = File(root, ".openclaw")
    private val work = File(root, ".androclaw-restore")
    private val incoming = File(work, "incoming")
    private val previous = File(work, "previous")
    private val rejected = File(work, "rejected")
    private val journal = File(work, "journal.json")

    private data class Journal(
        val version: Int,
        val phase: String,
        val hadState: Boolean,
    )

    /** Fresh private staging; never deletes the last successful restore's previous state. */
    @Synchronized fun stage(): File {
        ensureWork()
        recover()
        removeTree(incoming)
        removeTree(rejected)
        check(incoming.mkdir())
        syncDirectory(work)
        return incoming
    }

    /** Remove an unconfirmed stage without touching canonical or the last committed safety copy. */
    @Synchronized fun discardStage() {
        ensureWork()
        val saved = readJournal()
        check(saved == null || saved.phase == COMMITTED) { "An interrupted restore needs recovery first" }
        removeTree(incoming)
        removeTree(rejected)
        syncDirectory(work)
    }

    /** [validate] may reject the installed tree; its exception triggers restoration of the old tree. */
    @Suppress("TooGenericExceptionCaught") // Every recoverable I/O/validation failure must roll back this boundary.
    @Synchronized
    fun replace(validate: (File) -> Unit) {
        ensureWork()
        direct(incoming)
        check(incoming.isDirectory && File(incoming, "openclaw.json").isFile)
        val old = readJournal()
        check(old == null || old.phase == COMMITTED) { "A previous restore needs recovery" }
        direct(state)
        val hadState = state.exists()
        check(!hadState || state.isDirectory)
        // The old safety copy is retired only after the user has confirmed this new replacement.
        removeTree(previous)
        writeJournal(Journal(VERSION, PREPARED, hadState))
        try {
            if (hadState) move(state, previous)
            move(incoming, state)
            writeJournal(Journal(VERSION, INSTALLED, hadState))
            validate(state)
            writeJournal(Journal(VERSION, COMMITTED, hadState))
        } catch (error: Exception) {
            rollback(checkNotNull(readJournal()))
            throw error
        }
    }

    /** Run before the Gateway starts after process death. True means an unfinished swap was rolled back. */
    @Synchronized fun recover(): Boolean {
        ensureWork()
        val saved =
            readJournal() ?: run {
                check(!previous.exists()) { "State recovery metadata is missing" }
                return false
            }
        direct(state)
        direct(previous)
        if (saved.phase == COMMITTED && state.isDirectory) return false
        rollback(saved)
        return true
    }

    private fun rollback(saved: Journal) {
        if (!previous.isDirectory && saved.hadState) {
            check(
                state.isDirectory && (saved.phase == ROLLING_BACK || saved.phase == PREPARED && incoming.isDirectory),
            ) {
                "Previous state is unavailable; automatic recovery was stopped"
            }
        }
        // If power is lost after the old tree is moved back, recovery must recognize it as old.
        writeJournal(saved.copy(phase = ROLLING_BACK))
        if (previous.isDirectory) {
            if (state.exists()) {
                removeTree(rejected)
                move(state, rejected)
            }
            move(previous, state)
        } else if (!saved.hadState) {
            if (state.exists()) {
                removeTree(rejected)
                move(state, rejected)
            }
        }
        check(!journal.exists() || journal.delete())
        syncDirectory(work)
    }

    private fun writeJournal(value: Journal) {
        val temp = File(work, "journal.new")
        direct(temp)
        FileOutputStream(temp).use {
            it.write(Gson().toJson(value).toByteArray(Charsets.UTF_8))
            it.fd.sync()
        }
        check(rename(temp, journal)) { "Cannot save restore recovery metadata" }
        syncDirectory(work)
    }

    private fun readJournal(): Journal? {
        direct(journal)
        if (!journal.exists()) return null
        check(journal.isFile && journal.length() <= MAX_JOURNAL_BYTES)
        val data = checkNotNull(Gson().fromJson(journal.readText(), JsonObject::class.java))
        check(
            data.keySet() == setOf("version", "phase", "hadState") && data["version"].toString() == VERSION.toString(),
        )
        val phase = data["phase"]
        val hadState = data["hadState"]
        check(phase.isJsonPrimitive && phase.asJsonPrimitive.isString)
        check(hadState.isJsonPrimitive && hadState.asJsonPrimitive.isBoolean)
        check(phase.asString in setOf(PREPARED, INSTALLED, COMMITTED, ROLLING_BACK))
        return Journal(VERSION, phase.asString, hadState.asBoolean)
    }

    private fun ensureWork() {
        direct(work)
        check(work.isDirectory || work.mkdir())
    }

    private fun move(
        from: File,
        to: File,
    ) {
        direct(from)
        direct(to)
        check(!to.exists() && rename(from, to)) { "Cannot replace private state" }
        syncDirectory(work)
        syncDirectory(root)
    }

    private fun direct(file: File) {
        if (file.canonicalFile != file.absoluteFile) throw IOException("Restore paths must not be symbolic links")
    }

    /** Never recurse through a link, including links inside the old workspace. */
    private fun removeTree(file: File) {
        val link = runCatching { file.canonicalFile != file.absoluteFile }.getOrDefault(true)
        if (!link && file.isDirectory) {
            val children = file.listFiles() ?: throw IOException("Cannot read private staging")
            children.forEach(::removeTree)
        }
        check(file.delete() || (!file.exists() && !link)) { "Cannot clear private staging" }
    }

    companion object {
        private const val VERSION = 1
        private const val PREPARED = "prepared"
        private const val INSTALLED = "installed"
        private const val COMMITTED = "committed"
        private const val ROLLING_BACK = "rolling-back"
        private const val MAX_JOURNAL_BYTES = 4096
    }
}
