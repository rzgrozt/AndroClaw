package com.openclaw.android

import java.io.File
import java.io.IOException
import java.util.ArrayDeque

/** Tracks implicit parents too, so later entries cannot replace them with files or links. */
internal class BackupStagingPaths(
    destination: File,
) {
    enum class Kind { DIRECTORY, FILE, HARDLINK, SYMLINK }

    private val root = destination.canonicalFile
    private val entries = mutableMapOf("" to Kind.DIRECTORY)

    init {
        guard(destination.absoluteFile == root && root.isDirectory, "Staging must be a direct private directory")
        guard(root.list()?.isEmpty() == true, "Staging must be empty")
        protectDirectory(root)
    }

    fun file(name: String): File = if (name.isEmpty()) root else File(root, BackupManifest.relativePath(name))

    fun reserve(
        name: String,
        kind: Kind,
    ): File {
        guard(name.isNotEmpty(), "A file cannot replace the state root")
        val target = file(name)
        val parent = name.substringBeforeLast('/', "")
        directory(parent)
        guard(entries.putIfAbsent(name, kind) == null, "Duplicate or conflicting backup destination")
        return target
    }

    fun directory(name: String) {
        if (name.isEmpty()) return
        var current = ""
        for (part in BackupManifest.relativePath(name).split('/')) {
            current = if (current.isEmpty()) part else "$current/$part"
            val old = entries.putIfAbsent(current, Kind.DIRECTORY)
            guard(old == null || old == Kind.DIRECTORY, "A backup directory conflicts with a file or link")
            if (old == null) {
                val folder = file(current)
                guard(folder.mkdir(), "Cannot create private backup staging")
                protectDirectory(folder)
            }
        }
    }

    fun regular(
        name: String,
        completed: Set<String>,
    ): File {
        guard(entries[name] == Kind.FILE || name in completed, "Hard link target is not a regular backup file")
        return file(name).also { guard(it.isFile && it.canonicalFile == it.absoluteFile, "Invalid hard link target") }
    }

    fun requireConfig() {
        guard(entries["openclaw.json"] == Kind.FILE, "The backup has no regular engine configuration")
    }

    fun checkContained(target: File) {
        guard(target == root || target.path.startsWith(root.path + File.separator), "Symbolic link escapes staging")
    }

    fun resolveLink(
        target: String,
        links: Map<String, String>,
    ) {
        val pending = ArrayDeque(target.split('/'))
        val resolved = mutableListOf<String>()
        var hops = 0
        while (pending.isNotEmpty()) {
            when (val part = pending.removeFirst()) {
                "", "." -> Unit
                ".." -> {
                    guard(resolved.isNotEmpty(), "Symbolic link escapes staging")
                    resolved.removeAt(resolved.lastIndex)
                }
                else -> {
                    resolved.add(part)
                    val next = links[resolved.joinToString("/")]
                    if (next != null) {
                        hops++
                        guard(hops <= MAX_LINK_HOPS, "Symbolic links are cyclic or too deeply chained")
                        resolved.clear()
                        next.split('/').asReversed().forEach(pending::addFirst)
                    }
                }
            }
        }
    }

    private fun protectDirectory(file: File) {
        guard(file.setReadable(false, false) && file.setWritable(false, false), "Cannot protect backup directory")
        guard(file.setExecutable(false, false), "Cannot protect backup directory")
        val protected = file.setReadable(true, true) && file.setWritable(true, true) && file.setExecutable(true, true)
        guard(protected, "Cannot protect backup directory")
    }

    private fun guard(
        condition: Boolean,
        message: String,
    ) {
        if (!condition) throw IOException(message)
    }

    companion object {
        private const val MAX_LINK_HOPS = 40
    }
}
