package com.openclaw.android

import com.google.gson.Gson
import com.google.gson.JsonObject
import com.google.gson.stream.JsonReader
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * Durable runtime, state and workspace replacement. Caller owns maintenance and the update/recovery lease.
 * Candidate installation, snapshotting and migration must finish before [commit]; no download occurs here.
 * Recovery uses directory identities so an interrupted move is never inferred from a path alone.
 */
internal class RuntimeChangeTransaction(
    filesDir: File,
    private val syncDirectory: (File) -> Unit,
    private val syncTree: (File) -> Unit,
    private val identity: (File) -> String?,
    private val rename: (File, File) -> Boolean = File::renameTo,
) {
    data class Versions(
        val engine: String,
        val node: String,
    )

    private data class Journal(
        val version: Int,
        val phase: String,
        val oldIds: Map<String, String>,
        val newIds: Map<String, String>,
        val from: Versions,
        val to: Versions,
        val workspaces: List<String>,
    )

    private val root = filesDir.canonicalFile
    private val work = File(root, DIRECTORY)
    private val incoming = File(work, "incoming")
    private val previous = File(work, "previous")
    private val rejected = File(work, "rejected")
    private val journal = File(work, "journal.json")
    private var workspaceRoots = emptyList<String>()
    private val live =
        linkedMapOf(
            "engine" to File(root, "usr/lib/node_modules/openclaw"),
            "node" to File(root, "home/.openclaw-android/node"),
            "state" to File(root, "home/.openclaw"),
        )

    /** A failed preparation leaves the current pair and the last committed rollback copy intact. */
    @Synchronized fun stage(): File {
        ensureWork()
        recover()
        remove(incoming)
        directory(incoming)
        syncDirectory(work)
        return incoming
    }

    /** Read-only availability; damaged metadata or missing originals must never offer rollback. */
    @Synchronized fun previousVersions(): Versions? {
        direct(work)
        if (!work.exists()) return null
        val saved = read() ?: return null
        if (saved.phase != COMMITTED) return null
        return saved.from.takeIf { identities(live.mapValues { File(previous, it.key) }) == saved.oldIds }
    }

    /** Caller has reaped helpers and recovered any interrupted activation before discarding these copies. */
    @Synchronized fun discardStage() {
        ensureWork()
        recover()
        for (name in listOf("incoming", "prepare", "migration-home", "helpers", "snapshot.tgz", "progress.json", "progress.json.tmp")) {
            remove(File(work, name))
        }
        syncDirectory(work)
    }

    /** All three prepared trees are required, even when only the engine version changes. */
    @Synchronized fun commit(
        from: Versions,
        to: Versions,
        workspaces: List<String> = emptyList(),
        validate: () -> Unit,
    ) {
        ensureWork()
        recover()
        configureWorkspaces(workspaces)
        check(valid(from) && valid(to)) { "Unsupported runtime version metadata" }
        val oldIds = identities(live)
        val newIds = identities(live.mapValues { File(incoming, it.key) })
        check((oldIds.values + newIds.values).distinct().size == live.size * 2)
        val device = checkNotNull(id(root)).substringBefore(':')
        check((oldIds.values + newIds.values).all { it.substringBefore(':') == device })
        live.values.forEach(syncTree)
        live.keys.forEach { syncTree(File(incoming, it)) }
        check(identities(live) == oldIds && identities(live.mapValues { File(incoming, it.key) }) == newIds)
        val saved = Journal(VERSION, PREPARED, oldIds, newIds, from, to, workspaceRoots)
        serialized(saved)
        // Retire old safety copies only after complete staging and the caller's explicit confirmation.
        clear(previous)
        clear(rejected)
        write(saved)
        try {
            for ((key, target) in live) {
                move(target, File(previous, key), oldIds.getValue(key))
                move(File(incoming, key), target, newIds.getValue(key))
            }
            write(saved.copy(phase = INSTALLED))
            validate()
            check(identities(live) == newIds) { "A runtime root changed during validation" }
            write(saved.copy(phase = COMMITTED))
        } catch (error: Exception) {
            rollback(checkNotNull(read()))
            throw error
        }
    }

    /** Pending changes roll back before any engine or Node process starts. Terminal records permit later restores. */
    @Synchronized fun recover(): Boolean {
        ensureWork()
        val saved = read()
        if (saved == null) {
            check(children(previous).isEmpty()) { "Runtime recovery metadata is missing" }
            return false
        }
        if (saved.phase in setOf(COMMITTED, ROLLED_BACK)) return false
        rollback(saved)
        return true
    }

    /** Explicit user rollback also preserves the latest, possibly subsequently restored state in rejected/. */
    @Synchronized fun rollbackCommitted() {
        ensureWork()
        val saved = checkNotNull(read()) { "No previous runtime pair is available" }
        check(saved.phase == COMMITTED) { "Finish pending runtime recovery first" }
        check(identities(live.mapValues { File(previous, it.key) }) == saved.oldIds)
        val currentIds = live.mapValues { (key, target) -> id(target) ?: saved.newIds.getValue(key) }
        check((saved.oldIds.values + currentIds.values).distinct().size == live.size * 2)
        live.values.filter { id(it) != null }.forEach(syncTree)
        clear(rejected)
        rollback(saved.copy(newIds = currentIds))
    }

    private fun rollback(saved: Journal) {
        // Audit every old root before moving any of them. Missing or substituted originals never get guessed.
        val locations =
            live.mapValues { (key, target) ->
                val current = id(target)
                val old = id(File(previous, key))
                val refused = id(File(rejected, key))
                check(current == null || current in setOf(saved.oldIds[key], saved.newIds[key]))
                check(old == null || old == saved.oldIds[key])
                check(refused == null || refused == saved.newIds[key])
                check(current == saved.oldIds[key] && old == null || old == saved.oldIds[key]) {
                    "The matching previous runtime and data could not be verified"
                }
                check(current != saved.newIds[key] || refused == null)
                current
            }
        write(saved.copy(phase = ROLLING_BACK))
        for ((key, target) in live.entries.reversed()) {
            if (locations[key] == saved.oldIds[key]) continue
            if (locations[key] != null) move(target, File(rejected, key), saved.newIds.getValue(key))
            move(File(previous, key), target, saved.oldIds.getValue(key))
        }
        check(identities(live) == saved.oldIds)
        write(saved.copy(phase = ROLLED_BACK))
    }

    private fun identities(paths: Map<String, File>): Map<String, String> =
        paths.mapValues { (_, file) -> checkNotNull(id(file)) { "A complete runtime and state pair is required" } }

    private fun id(file: File): String? {
        direct(file)
        val found = identity(file) ?: return null
        check(file.isDirectory) { "Runtime roots must be real directories" }
        return found.also { check(it.matches(ID)) }
    }

    private fun move(
        from: File,
        to: File,
        expected: String,
    ) {
        direct(from)
        direct(to)
        check(id(from) == expected && id(to) == null && rename(from, to)) { "Cannot replace the runtime and data safely" }
        check(id(to) == expected && id(from) == null) { "Runtime directory identity changed during replacement" }
        syncDirectory(from.parentFile!!)
        syncDirectory(to.parentFile!!)
    }

    private fun serialized(saved: Journal): ByteArray =
        Gson().toJson(saved).toByteArray(Charsets.UTF_8).also { check(it.size <= MAX_JOURNAL_BYTES) }

    private fun write(saved: Journal) {
        val bytes = serialized(saved)
        direct(journal)
        val temp = File(work, "journal.tmp")
        direct(temp)
        check(!temp.exists() || temp.isFile && temp.delete())
        check(temp.createNewFile())
        FileOutputStream(temp).use { output ->
            output.write(bytes)
            output.fd.sync()
        }
        check(rename(temp, journal)) { "Cannot persist runtime recovery metadata" }
        syncDirectory(work)
    }

    private fun read(): Journal? {
        direct(journal)
        if (!journal.exists()) return null
        check(journal.isFile && journal.length() in 1..MAX_JOURNAL_BYTES)
        val data: JsonObject =
            journal.reader(Charsets.UTF_8).use { input ->
                Gson().fromJson(JsonReader(input).apply { nestingLimit = 8 }, JsonObject::class.java)
            }
        val schema = data["version"].toString()
        check(schema in setOf("1", VERSION.toString()))
        val keys = setOf("version", "phase", "oldIds", "newIds", "from", "to")
        check(data.keySet() == if (schema == "1") keys else keys + "workspaces")
        val workspaces =
            if (schema == "1") emptyList() else data.getAsJsonArray("workspaces").map {
                check(it.isJsonPrimitive && it.asJsonPrimitive.isString)
                it.asString
            }
        configureWorkspaces(workspaces)
        val phase = text(data, "phase")
        check(phase in setOf(PREPARED, INSTALLED, COMMITTED, ROLLING_BACK, ROLLED_BACK))
        fun ids(key: String): Map<String, String> {
            val values = data.getAsJsonObject(key)
            check(values.keySet() == live.keys)
            return live.keys.associateWith { text(values, it).also { value -> check(value.matches(ID)) } }
        }
        fun versions(key: String): Versions {
            val values = data.getAsJsonObject(key)
            check(values.keySet() == setOf("engine", "node"))
            return Versions(text(values, "engine"), text(values, "node")).also { check(valid(it)) }
        }
        val oldIds = ids("oldIds")
        val newIds = ids("newIds")
        check((oldIds.values + newIds.values).distinct().size == live.size * 2)
        return Journal(VERSION, phase, oldIds, newIds, versions("from"), versions("to"), workspaceRoots)
    }

    /** Only native-selected, non-overlapping workspace directories inside private HOME can be journaled. */
    private fun configureWorkspaces(paths: List<String>) {
        check(paths.size <= 32 && paths.distinct().size == paths.size)
        for (value in paths) {
            check(value.isNotEmpty() && value.length <= 4096 && !value.startsWith('/') && '\\' !in value)
            check(!value.any(Char::isISOControl) && value.split('/').none { it in setOf("", ".", "..") })
            check(value.split('/').first() !in setOf(".openclaw", ".openclaw-android"))
            check(paths.none { other -> other != value && value.startsWith(other + "/") })
            direct(File(root, "home/$value"))
        }
        live.keys.filter { it.startsWith("workspace") }.toList().forEach(live::remove)
        paths.forEachIndexed { index, relative -> live["workspace$index"] = File(root, "home/$relative") }
        workspaceRoots = paths.toList()
    }

    private fun text(
        data: JsonObject,
        key: String,
    ): String = data[key].also { check(it.isJsonPrimitive && it.asJsonPrimitive.isString) }.asString

    private fun valid(versions: Versions): Boolean =
        listOf(versions.engine, versions.node).all { it.length <= 64 && it.matches(RELEASE) }

    private fun ensureWork() {
        direct(root)
        check(root.isDirectory)
        directory(work)
        directory(previous)
        directory(rejected)
    }

    private fun clear(file: File) {
        remove(file)
        directory(file)
        syncDirectory(work)
    }

    private fun directory(file: File) {
        direct(file)
        check(file.isDirectory || file.mkdir())
        check(file.setReadable(false, false) && file.setWritable(false, false) && file.setExecutable(false, false))
        check(file.setReadable(true, true) && file.setWritable(true, true) && file.setExecutable(true, true))
        syncDirectory(file.parentFile!!)
    }

    private fun remove(file: File) {
        direct(file)
        check(SafeTree.deleteNoFollow(file)) { "Cannot clear private runtime staging" }
    }

    private fun children(file: File): Array<File> = file.listFiles() ?: throw IOException("Cannot inspect runtime staging")

    private fun direct(file: File) {
        check(file.absoluteFile == file.canonicalFile) { "Runtime recovery paths must not be symbolic links" }
    }

    companion object {
        const val DIRECTORY = ".androclaw-runtime-change"
        private const val VERSION = 2
        private const val PREPARED = "prepared"
        private const val INSTALLED = "installed"
        private const val COMMITTED = "committed"
        private const val ROLLING_BACK = "rolling-back"
        private const val ROLLED_BACK = "rolled-back"
        private const val MAX_JOURNAL_BYTES = 256 * 1024
        private val ID = Regex("-?[0-9]{1,20}:-?[0-9]{1,20}")
        private val RELEASE = Regex("[0-9]+\\.[0-9]+\\.[0-9]+(?:[-+][A-Za-z0-9.-]+)?")
    }
}
