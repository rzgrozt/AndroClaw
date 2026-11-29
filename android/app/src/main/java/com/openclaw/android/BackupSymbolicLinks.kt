package com.openclaw.android

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import java.io.IOException
import java.util.ArrayDeque

/** Shared export/import link policy. Every stored target is relative to the mapped state root. */
internal object BackupSymbolicLinks {
    fun target(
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

    fun validate(links: Map<String, String>) {
        for (target in links.values) resolveLink(target, links)
    }

    private fun resolveLink(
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

    private fun guard(
        condition: Boolean,
        message: String,
    ) {
        if (!condition) throw IOException(message)
    }

    private const val MAX_LINK = 4096
    private const val MAX_LINK_HOPS = 40
}
