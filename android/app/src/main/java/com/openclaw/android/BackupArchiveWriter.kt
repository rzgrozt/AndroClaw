package com.openclaw.android

import com.google.gson.Gson
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.archivers.tar.TarConstants
import java.io.File
import java.io.IOException
import java.io.InterruptedIOException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.zip.GZIPOutputStream

/** Canonical schema-1 archive, including transcripts and SQLite sidecars. Caller must quiesce the host first. */
internal class BackupArchiveWriter(
    private val snapshots: Map<String, File> = emptyMap(),
    private val linkTarget: (File) -> String?,
) {
    fun create(
        plan: BackupSnapshotPlan,
        version: String,
        output: File,
    ): BackupManifest {
        val root = "androclaw-backup-${UUID.randomUUID()}"
        val data = manifest(plan, version, root)
        val manifest = BackupManifest.parse(Gson().toJsonTree(data).asJsonObject)
        val limit = Budget(manifest)
        guard(
            !output.exists() && output.canonicalFile == output.absoluteFile,
            "Backup output must be a new private file",
        )
        for (asset in manifest.assets) {
            guard(!output.canonicalPath.startsWith(asset.source + "/"), "Backup output is inside its source")
        }
        guard(output.createNewFile(), "Cannot create private backup archive")
        guard(
            output.setReadable(false, false) && output.setWritable(false, false),
            "Cannot protect private backup archive",
        )
        guard(output.setReadable(true, true) && output.setWritable(true, true), "Cannot protect private backup archive")
        output.outputStream().use { destination ->
            TarArchiveOutputStream(GZIPOutputStream(BackupSizeOutputStream(destination))).use { tar ->
                tar.setLongFileMode(TarArchiveOutputStream.LONGFILE_POSIX)
                tar.setBigNumberMode(TarArchiveOutputStream.BIGNUMBER_POSIX)
                for (asset in manifest.assets) {
                    val source = File(asset.source)
                    append(tar, Location(source, asset.archived, "", asset.kind == "state"), limit)
                }
                BackupSymbolicLinks.validate(limit.links)
                val bytes = Gson().toJson(data).toByteArray(Charsets.UTF_8)
                tar.putArchiveEntry(
                    TarArchiveEntry(manifest.manifestPath).apply {
                        size = bytes.size.toLong()
                        mode =
                            PRIVATE_FILE
                    },
                )
                tar.write(bytes)
                tar.closeArchiveEntry()
            }
        }
        guard(output.length() <= BackupCipher.MAX_BYTES, "The compressed backup is too large")
        return manifest
    }

    private data class Location(
        val file: File,
        val archived: String,
        val relative: String,
        val state: Boolean,
    )

    private fun append(
        tar: TarArchiveOutputStream,
        location: Location,
        budget: Budget,
    ) {
        val file = location.file
        val archived = location.archived
        val relative = location.relative
        val state = location.state
        if (excluded(relative, state)) return
        if (listOf("-wal", "-shm", "-journal").any { file.path.endsWith(it) && file.path.removeSuffix(it) in snapshots }) return
        if (Thread.currentThread().isInterrupted) throw InterruptedIOException("Backup stopped")
        val link = linkTarget(file)
        budget.entry(archived, link == null && file.isDirectory)
        when {
            link != null -> {
                val entry = TarArchiveEntry(archived, TarConstants.LF_SYMLINK).apply { linkName = link }
                budget.link(entry)
                tar.putArchiveEntry(entry)
                tar.closeArchiveEntry()
            }
            file.isDirectory -> {
                tar.putArchiveEntry(TarArchiveEntry("$archived/").apply { mode = PRIVATE_DIRECTORY })
                tar.closeArchiveEntry()
                val children = children(file)
                for (child in children.sortedBy { it.name }) {
                    val suffix = if (relative.isEmpty()) child.name else "$relative/${child.name}"
                    append(tar, Location(child, "$archived/${child.name}", suffix, state), budget)
                }
            }
            file.isFile -> appendFile(tar, snapshots[file.path] ?: file, archived, budget)
            else -> throw IOException("Unsupported backup source type")
        }
    }

    private fun children(file: File): Array<File> =
        file.listFiles() ?: throw IOException("Cannot read a backup directory")

    private fun appendFile(
        tar: TarArchiveOutputStream,
        file: File,
        archived: String,
        budget: Budget,
    ) {
        val length = file.length()
        val modified = file.lastModified()
        budget.bytes(length)
        tar.putArchiveEntry(
            TarArchiveEntry(archived).apply {
                size = length
                mode = if (file.canExecute()) PRIVATE_DIRECTORY else PRIVATE_FILE
                modTime = Date(modified)
            },
        )
        val copied = file.inputStream().use { it.copyTo(tar, BUFFER) }
        guard(copied == length && file.length() == length && file.lastModified() == modified, "A backup source changed")
        tar.closeArchiveEntry()
    }

    private fun excluded(
        relative: String,
        state: Boolean,
    ): Boolean {
        val parts = relative.split('/')
        val name = parts.last()
        val temporary = listOf(".pid", ".sock", ".tmp").any(name::endsWith) || ".oa-tmp." in name
        val stateCache =
            state && parts.first() in setOf("logs", "delivery-queue", "session-delivery-queue", "plugin-skills")
        val dependencies =
            state && parts.size >= EXTENSION_DEPTH && parts[0] == "extensions" && parts[2] == "node_modules"
        return temporary || stateCache || dependencies
    }

    private fun manifest(
        plan: BackupSnapshotPlan,
        version: String,
        root: String,
    ): Map<String, Any> {
        val date =
            SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT).apply {
                timeZone =
                    TimeZone.getTimeZone("UTC")
            }
        return mapOf(
            "schemaVersion" to 1,
            "archiveRoot" to root,
            "runtimeVersion" to version,
            "createdAt" to date.format(Date()),
            "platform" to "linux",
            "options" to mapOf("includeWorkspace" to true, "onlyConfig" to false),
            "nodeVersion" to "unknown",
            "paths" to
                mapOf(
                    "stateDir" to
                        plan.assets
                            .single { it.kind == "state" }
                            .directory.path,
                    "configPath" to File(plan.assets.single { it.kind == "state" }.directory, "openclaw.json").path,
                    "oauthDir" to File(plan.assets.single { it.kind == "state" }.directory, "credentials").path,
                    "workspaceDirs" to plan.assets.filter { it.kind == "workspace" }.map { it.directory.path },
                ),
            "assets" to
                plan.assets.map {
                    mapOf(
                        "kind" to it.kind,
                        "sourcePath" to it.directory.path,
                        "archivePath" to "$root/payload/posix${it.directory.path}",
                    )
                },
        )
    }

    private class Budget(
        private val manifest: BackupManifest,
    ) {
        val links = mutableMapOf<String, String>()
        private val destinations = mutableMapOf("" to true)
        private var count = 0
        private var size = 0L
        private var paths = 0L

        fun link(entry: TarArchiveEntry) {
            links[checkNotNull(manifest.targetFor(entry.name, false))] = BackupSymbolicLinks.target(manifest, entry)
        }

        fun entry(
            name: String,
            directory: Boolean,
        ) {
            val target = checkNotNull(manifest.targetFor(name, directory))
            val old = destinations.putIfAbsent(target, directory)
            guard(old == null || old && directory, "Conflicting backup destinations")
            var parent = target.substringBeforeLast('/', "")
            while (parent.isNotEmpty()) {
                guard(
                    destinations.putIfAbsent(parent, true) != false,
                    "A backup file conflicts with a parent directory",
                )
                parent = parent.substringBeforeLast('/', "")
            }
            BackupManifest.relativePath(name)
            count++
            paths += name.length
            guard(count < BackupArchiveLimits.ENTRIES, "Too many backup entries")
            guard(paths <= BackupArchiveLimits.PATH_CHARACTERS, "Too many backup paths")
        }

        fun bytes(length: Long) {
            size += length
            guard(size <= MAX_CONTENT, "Backup contents are too large")
        }
    }

    companion object {
        private const val BUFFER = 64 * 1024
        private const val PRIVATE_FILE = 384
        private const val PRIVATE_DIRECTORY = 448
        private const val EXTENSION_DEPTH = 3

        // Leave room for tar records/extensions within the reader's expansion limit.
        private const val MAX_CONTENT = BackupArchiveLimits.EXPANDED_BYTES - 256L * 1024 * 1024

        private fun guard(
            condition: Boolean,
            message: String,
        ) {
            if (!condition) throw IOException(message)
        }
    }
}
