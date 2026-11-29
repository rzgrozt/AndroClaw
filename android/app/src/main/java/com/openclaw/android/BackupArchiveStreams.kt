package com.openclaw.android

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import java.io.IOException
import java.io.InputStream
import java.io.InterruptedIOException
import java.io.OutputStream

internal object BackupArchiveLimits {
    const val EXPANDED_BYTES = 8L * 1024 * 1024 * 1024
    const val ENTRIES = 100_000
    const val METADATA_BYTES = 1024L * 1024
    const val TOTAL_METADATA_BYTES = 8L * METADATA_BYTES
    const val METADATA_CHAIN = 8
    const val PATH_CHARACTERS = 8L * 1024 * 1024
}

/** Counts actual expanded bytes, including bytes skipped by the tar parser. */
internal class BackupExpansionStream(
    private val source: InputStream,
    private val maximum: Long = BackupArchiveLimits.EXPANDED_BYTES,
) : InputStream() {
    private var consumed = 0L

    override fun read(): Int {
        interrupted()
        val value = source.read()
        if (value >= 0) account(1)
        return value
    }

    override fun read(
        buffer: ByteArray,
        offset: Int,
        length: Int,
    ): Int {
        interrupted()
        val count = source.read(buffer, offset, length)
        if (count > 0) account(count)
        return count
    }

    override fun skip(count: Long): Long {
        val buffer = ByteArray(SKIP_BUFFER)
        var remaining = count.coerceAtLeast(0)
        while (remaining > 0) {
            val read = read(buffer, 0, minOf(remaining, buffer.size.toLong()).toInt())
            if (read < 0) break
            remaining -= read
        }
        return count.coerceAtLeast(0) - remaining
    }

    override fun close() = source.close()

    private fun account(count: Int) {
        consumed += count
        if (consumed > maximum) throw IOException("Backup expansion exceeds the app limit")
    }

    private fun interrupted() {
        if (Thread.currentThread().isInterrupted) throw InterruptedIOException("Backup operation stopped")
    }

    companion object {
        private const val SKIP_BUFFER = 8192
    }
}

/** Rejects oversized/recursive extension headers before Commons Compress allocates their contents. */
internal class BackupTarStream(
    input: InputStream,
) : TarArchiveInputStream(input) {
    private var entries = 0
    private var metadata = 0L
    private var chain = 0

    override fun readRecord(): ByteArray? {
        val record = super.readRecord() ?: return null
        if (record.all { it == 0.toByte() }) return record
        val entry = TarArchiveEntry(record)
        entries++
        guard(entries <= BackupArchiveLimits.ENTRIES, "Too many archive entries")
        guard(entry.isCheckSumOK, "Invalid archive header checksum")
        guard(entry.size in 0..BackupArchiveLimits.EXPANDED_BYTES, "Invalid archive entry size")
        guard(!entry.isOldGNUSparse, "Sparse backup entries are unsupported")
        val extension =
            entry.isGNULongNameEntry || entry.isGNULongLinkEntry || entry.isPaxHeader || entry.isGlobalPaxHeader
        if (extension) {
            metadata += entry.size
            chain++
            guard(entry.size <= BackupArchiveLimits.METADATA_BYTES, "Archive metadata is too large")
            guard(metadata <= BackupArchiveLimits.TOTAL_METADATA_BYTES, "Archive metadata exceeds the app limit")
            guard(chain <= BackupArchiveLimits.METADATA_CHAIN, "Archive metadata is nested too deeply")
        } else {
            chain = 0
        }
        return record
    }

    private fun guard(
        condition: Boolean,
        message: String,
    ) {
        if (!condition) throw IOException(message)
    }
}

/** Stops compressed output at the envelope limit instead of filling private storage first. */
internal class BackupSizeOutputStream(
    private val target: OutputStream,
    private val maximum: Long = BackupCipher.MAX_BYTES,
) : OutputStream() {
    private var bytes = 0L

    override fun write(value: Int) {
        account(1)
        target.write(value)
    }

    override fun write(
        buffer: ByteArray,
        offset: Int,
        length: Int,
    ) {
        account(length)
        target.write(buffer, offset, length)
    }

    override fun flush() = target.flush()

    override fun close() = target.close()

    private fun account(count: Int) {
        if (Thread.currentThread().isInterrupted) throw InterruptedIOException("Backup operation stopped")
        bytes += count
        if (bytes > maximum) throw IOException("Compressed backup exceeds the app limit")
    }
}
