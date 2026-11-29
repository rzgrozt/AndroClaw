package com.openclaw.android

import com.google.gson.Gson
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.archivers.tar.TarConstants
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.util.zip.GZIPOutputStream

class BackupArchiveReaderTest {
    @TempDir lateinit var directory: File
    private val root = "openclaw-backup-2026-11-29"
    private val source = "/data/user/0/com.example/files/home/.openclaw"
    private val manifest =
        Gson().toJson(
            mapOf(
                "schemaVersion" to 1,
                "archiveRoot" to root,
                "createdAt" to "2026-11-29T00:00:00.000Z",
                "runtimeVersion" to "2026.10.2",
                "assets" to
                    listOf(
                        mapOf(
                            "kind" to "state",
                            "sourcePath" to source,
                            "archivePath" to "$root/payload/posix$source",
                        ),
                    ),
            ),
        )

    private fun archive(entries: List<Pair<String, String>>): File {
        val file = File.createTempFile("archive", ".tar.gz", directory)
        TarArchiveOutputStream(GZIPOutputStream(file.outputStream())).use { tar ->
            tar.setLongFileMode(TarArchiveOutputStream.LONGFILE_GNU)
            for ((path, text) in entries) {
                val bytes = text.toByteArray()
                tar.putArchiveEntry(TarArchiveEntry(path).apply { size = bytes.size.toLong() })
                tar.write(bytes)
                tar.closeArchiveEntry()
            }
        }
        return file
    }

    private fun header(
        type: Byte,
        size: Long,
    ): ByteArray =
        ByteArray(512).also { bytes ->
            TarArchiveEntry("entry", type).apply { this.size = size }.writeEntryHeader(bytes)
        }

    @Test fun `reads a canonical manifest following actual state entries and GNU long names`() {
        val file =
            archive(
                listOf(
                    "$root/payload/posix$source/openclaw.json" to "{}",
                    "$root/payload/posix$source/workspace/${"long".repeat(40)}.md" to "a memory",
                    "$root/manifest.json" to manifest,
                ),
            )
        val read = BackupArchiveReader.manifest(file)
        assertEquals("2026.10.2", read.runtimeVersion)
        assertEquals(source, read.assets.single().source)
    }

    @Test fun `duplicate manifests mismatched roots and traversal entries are refused`() {
        for (entries in listOf(
            listOf("$root/manifest.json" to manifest, "$root/manifest.json" to manifest),
            listOf("different/manifest.json" to manifest),
            listOf("../../escape" to "bad", "$root/manifest.json" to manifest),
        )) {
            assertThrows(IOException::class.java) { BackupArchiveReader.manifest(archive(entries)) }
        }
    }

    @Test fun `a missing gzip trailer is rejected even after tar EOF`() {
        val file = archive(listOf("$root/manifest.json" to manifest))
        file.writeBytes(file.readBytes().dropLast(5).toByteArray())
        assertThrows(IOException::class.java) { BackupArchiveReader.manifest(file) }
    }

    @Test fun `oversized GNU and PAX metadata are rejected before reading their bodies`() {
        for (type in listOf(
            TarConstants.LF_GNUTYPE_LONGNAME,
            TarConstants.LF_GNUTYPE_LONGLINK,
            TarConstants.LF_PAX_EXTENDED_HEADER_LC,
        )) {
            val raw = header(type, BackupArchiveLimits.METADATA_BYTES + 1)
            assertThrows(IOException::class.java) { BackupTarStream(raw.inputStream()).use { it.nextEntry } }
        }
    }

    @Test fun `recursive extension headers and sparse data cannot exhaust parsing resources`() {
        val raw =
            ByteArrayOutputStream()
                .apply {
                    repeat(
                        BackupArchiveLimits.METADATA_CHAIN + 1,
                    ) { write(header(TarConstants.LF_GNUTYPE_LONGNAME, 0)) }
                }.toByteArray()
        assertThrows(IOException::class.java) { BackupTarStream(raw.inputStream()).use { it.nextEntry } }
        val sparse = header(TarConstants.LF_GNUTYPE_SPARSE, 0)
        assertThrows(IOException::class.java) { BackupTarStream(sparse.inputStream()).use { it.nextEntry } }
    }

    @Test fun `expanded byte accounting includes skip and rejects malformed header checksums`() {
        BackupExpansionStream(ByteArray(20).inputStream(), 10).use { input ->
            assertThrows(IOException::class.java) { input.skip(20) }
        }
        val raw = header(TarConstants.LF_NORMAL, 0).apply { this[0] = (this[0].toInt() xor 1).toByte() }
        assertThrows(IOException::class.java) { BackupTarStream(raw.inputStream()).use { it.nextEntry } }
    }
}
