package com.openclaw.android

import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InterruptedIOException
import java.util.ArrayDeque

/** Android filesystem primitives for the portable archive/transaction core. */
internal object AndroidBackupFiles {
    fun syncDirectory(directory: File) {
        val descriptor =
            Os.open(
                directory.path,
                OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW or OsConstants.O_CLOEXEC,
                0,
            )
        try {
            check(OsConstants.S_ISDIR(Os.fstat(descriptor).st_mode))
            Os.fsync(descriptor)
        } finally {
            Os.close(descriptor)
        }
    }

    fun linkTarget(file: File): String? =
        try {
            Os.readlink(file.path)
        } catch (error: ErrnoException) {
            if (error.errno != OsConstants.EINVAL) throw IOException("Cannot inspect private backup data", error)
            null
        }

    fun recover(home: File): Boolean = RestoreTransaction(home, ::syncDirectory).recover()

    /** Persist the complete prepared tree before its journaled rename; never traverse symbolic links. */
    fun syncTree(root: File) {
        val pending = ArrayDeque<Pair<File, Boolean>>()
        pending.add(root to false)
        var count = 0
        while (pending.isNotEmpty()) {
            if (Thread.currentThread().isInterrupted) throw InterruptedIOException("Backup stopped")
            val (file, visited) = pending.removeLast()
            if (visited) {
                syncDirectory(file)
            } else if (linkTarget(file) == null) {
                count++
                check(count <= BackupArchiveLimits.ENTRIES)
                syncEntry(file, pending)
            }
        }
    }

    private fun syncEntry(
        file: File,
        pending: ArrayDeque<Pair<File, Boolean>>,
    ) {
        if (file.isDirectory) {
            pending.add(file to true)
            val children = file.listFiles() ?: throw IOException("Cannot read private restored state")
            children.forEach { pending.add(it to false) }
        } else {
            check(file.isFile)
            FileOutputStream(file, true).use { it.fd.sync() }
        }
    }
}
