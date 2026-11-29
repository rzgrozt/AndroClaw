package com.openclaw.android

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/** Extracts authenticated archives only into an empty, caller-owned private directory. */
internal class BackupArchiveStager(
    private val symlink: (String, File) -> Unit,
) {
    data class Result(
        val manifest: BackupManifest,
        val files: Int,
        val bytes: Long,
    )

    fun extract(
        archive: File,
        destination: File,
    ): Result {
        val manifest = BackupArchiveReader.manifest(archive)
        val staging = BackupStagingPaths(destination)
        val links = mutableMapOf<String, String>()
        val hardLinks = mutableMapOf<String, String>()
        var files = 0
        var bytes = 0L
        BackupArchiveReader.scan(archive) { tar ->
            while (true) {
                val entry = tar.nextEntry ?: break
                BackupArchiveReader.checkType(entry)
                val target = manifest.targetFor(entry.name, entry.isDirectory)
                if (target != null) {
                    when {
                        entry.isDirectory -> staging.directory(target)
                        entry.isSymbolicLink -> {
                            staging.reserve(target, BackupStagingPaths.Kind.SYMLINK)
                            links[target] = symbolicTarget(manifest, entry)
                        }
                        entry.isLink -> {
                            staging.reserve(target, BackupStagingPaths.Kind.HARDLINK)
                            hardLinks[target] = hardTarget(manifest, entry)
                        }
                        else -> {
                            val output = staging.reserve(target, BackupStagingPaths.Kind.FILE)
                            bytes += entry.size
                            checkBytes(bytes)
                            write(output, entry.mode and EXECUTABLE_BITS != 0) { tar.copyTo(it, BUFFER) }
                            files++
                        }
                    }
                }
            }
        }
        bytes += materializeHardLinks(staging, hardLinks, bytes)
        files += hardLinks.size
        materializeSymbols(staging, links)
        staging.requireConfig()
        return Result(manifest, files, bytes)
    }

    private fun hardTarget(
        manifest: BackupManifest,
        entry: TarArchiveEntry,
    ): String =
        manifest.targetFor(BackupManifest.relativePath(entry.linkName), false)
            ?: throw IOException("A hard link must refer to declared backup data")

    private fun symbolicTarget(
        manifest: BackupManifest,
        entry: TarArchiveEntry,
    ): String {
        val value = entry.linkName
        guard(value.isNotEmpty() && value.length <= MAX_LINK && !value.startsWith('/'), "Unsupported absolute link")
        guard('\\' !in value && !value.any(Char::isISOControl), "Unsafe symbolic link")
        var namedPart = false
        for (part in value.split('/')) {
            guard(part != ".." || !namedPart, "Symbolic links with interior parent traversal are unsupported")
            if (part !in setOf("", ".", "..")) namedPart = true
        }
        val parts =
            BackupManifest
                .relativePath(entry.name)
                .split('/')
                .dropLast(1)
                .toMutableList()
        for (part in value.split('/')) {
            when (part) {
                "", "." -> Unit
                ".." -> {
                    guard(parts.isNotEmpty(), "Symbolic link escapes the archive")
                    parts.removeAt(parts.lastIndex)
                }
                else -> parts.add(part)
            }
        }
        return manifest.targetFor(parts.joinToString("/"), true)
            ?: throw IOException("A symbolic link must remain in declared backup data")
    }

    private fun materializeHardLinks(
        staging: BackupStagingPaths,
        links: Map<String, String>,
        priorBytes: Long,
    ): Long {
        val complete = mutableSetOf<String>()
        var bytes = 0L
        for (start in links.keys) {
            if (start in complete) continue
            val chain = linkedSetOf<String>()
            var target = start
            while (target in links && target !in complete) {
                guard(chain.add(target), "Cyclic hard links are unsupported")
                target = links.getValue(target)
            }
            val original = staging.regular(target, complete)
            for (name in chain.toList().asReversed()) {
                bytes += original.length()
                checkBytes(priorBytes + bytes)
                write(staging.file(name), original.canExecute()) { out ->
                    original.inputStream().use { it.copyTo(out, BUFFER) }
                }
                complete.add(name)
            }
        }
        return bytes
    }

    private fun materializeSymbols(
        staging: BackupStagingPaths,
        links: Map<String, String>,
    ) {
        // Validate the entire link graph before creating any link; lexical paths alone miss chained escapes.
        for (target in links.values) staging.resolveLink(target, links)
        for ((name, target) in links) {
            val file = staging.file(name)
            val relative = staging.file(target).relativeTo(checkNotNull(file.parentFile)).path
            symlink(relative, file)
        }
        for (name in links.keys) staging.checkContained(staging.file(name).canonicalFile)
    }

    private fun write(
        file: File,
        executable: Boolean,
        content: (FileOutputStream) -> Unit,
    ) {
        guard(file.createNewFile(), "Duplicate backup destination")
        guard(file.setReadable(false, false) && file.setWritable(false, false), "Cannot protect restored file")
        guard(file.setReadable(true, true) && file.setWritable(true, true), "Cannot protect restored file")
        guard(file.setExecutable(executable, true), "Cannot protect restored file")
        FileOutputStream(file).use {
            content(it)
            it.fd.sync()
        }
    }

    private fun checkBytes(bytes: Long) = guard(bytes <= BackupArchiveLimits.EXPANDED_BYTES, "Backup is too large")

    private fun guard(
        condition: Boolean,
        message: String,
    ) {
        if (!condition) throw IOException(message)
    }

    companion object {
        private const val BUFFER = 64 * 1024
        private const val MAX_LINK = 4096
        private const val EXECUTABLE_BITS = 0b001_001_001
    }
}
