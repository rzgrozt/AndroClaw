package com.openclaw.android

import com.google.gson.Gson
import com.google.gson.JsonObject
import com.google.gson.stream.JsonReader
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import java.io.File
import java.io.IOException
import java.io.StringReader
import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import java.util.zip.GZIPInputStream

/** Reads only private, fully authenticated archive staging; never writes canonical state. */
internal object BackupArchiveReader {
    private const val JSON_DEPTH = 32
    private const val DRAIN_BUFFER = 64 * 1024

    fun manifest(archive: File): BackupManifest =
        scan(archive) { tar ->
            var result: BackupManifest? = null
            var pathCharacters = 0L
            while (true) {
                val entry = tar.nextEntry ?: break
                checkType(entry)
                val path = BackupManifest.relativePath(entry.name)
                pathCharacters += path.length
                checkArchive(pathCharacters <= BackupArchiveLimits.PATH_CHARACTERS, "Too many archive paths")
                val parts = path.split('/')
                if (parts.size == 2 && parts.last() == "manifest.json") {
                    checkArchive(
                        result == null && entry.isFile && entry.size <= BackupArchiveLimits.METADATA_BYTES,
                        "Invalid backup manifest entry",
                    )
                    val bytes = tar.readBytes()
                    val text =
                        Charsets.UTF_8
                            .newDecoder()
                            .onMalformedInput(CodingErrorAction.REPORT)
                            .decode(ByteBuffer.wrap(bytes))
                            .toString()
                    val reader = JsonReader(StringReader(text)).apply { nestingLimit = JSON_DEPTH }
                    val data = Gson().fromJson<JsonObject>(reader, JsonObject::class.java)
                    result = BackupManifest.parse(data)
                    checkArchive(path == result.manifestPath, "Backup manifest root does not match its entry")
                }
            }
            result ?: throw IOException("No full OpenClaw backup manifest was found")
        }

    fun checkType(entry: TarArchiveEntry) {
        checkArchive(!entry.isSparse, "Sparse backup entries are unsupported")
        val supported = entry.isFile || entry.isDirectory || entry.isSymbolicLink || entry.isLink
        checkArchive(supported, "Unsupported backup entry type")
    }

    private fun checkArchive(
        condition: Boolean,
        message: String,
    ) {
        if (!condition) throw IOException(message)
    }

    fun <T> scan(
        archive: File,
        read: (BackupTarStream) -> T,
    ): T =
        archive.inputStream().use { compressed ->
            val expanded = BackupExpansionStream(GZIPInputStream(compressed))
            BackupTarStream(expanded).use { tar ->
                val result = read(tar)
                drain(expanded)
                result
            }
        }

    private fun drain(expanded: BackupExpansionStream) {
        // Tar EOF can precede the gzip trailer. Drain to verify CRC and truncation too.
        val buffer = ByteArray(DRAIN_BUFFER)
        while (expanded.read(buffer) >= 0) { /* Bounded by BackupExpansionStream. */ }
    }
}
