package com.openclaw.android

import android.system.Os
import android.system.ErrnoException
import android.system.OsConstants
import java.io.File

/** Recovery does not need a working Node binary, package CLI or Activity. Caller holds the recovery lease. */
internal object AndroidRuntimeChanges {
    fun transaction(filesDir: File): RuntimeChangeTransaction =
        RuntimeChangeTransaction(
            filesDir,
            AndroidBackupFiles::syncDirectory,
            AndroidBackupFiles::syncTree,
            { file ->
                try {
                    val stat = Os.lstat(file.path)
                    check(OsConstants.S_ISDIR(stat.st_mode))
                    "${stat.st_dev}:${stat.st_ino}"
                } catch (error: ErrnoException) {
                    if (error.errno != OsConstants.ENOENT) throw error
                    null
                }
            },
        )

    fun recover(filesDir: File): Boolean {
        val work = File(filesDir.canonicalFile, RuntimeChangeTransaction.DIRECTORY)
        check(work.canonicalFile == work)
        if (!work.exists()) return false
        return transaction(filesDir).recover()
    }
}
