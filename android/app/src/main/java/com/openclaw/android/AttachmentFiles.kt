package com.openclaw.android

import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/** Enforce limits on actual bytes; document-provider size metadata is untrusted. */
internal object AttachmentFiles {
    const val MAX_BYTES = 8L * 1024 * 1024
    private const val BUFFER_BYTES = 8 * 1024
    private const val MAX_NAME = 150

    fun acceptsSource(
        scheme: String?,
        authority: String?,
        ownAuthority: String,
    ): Boolean = scheme == "content" && !authority.isNullOrBlank() && authority != ownAuthority

    fun displayName(name: String): String =
        name
            .replace('/', '_')
            .replace('\\', '_')
            .replace("\u0000", "")
            .take(MAX_NAME)
            .ifBlank { "attachment" }

    fun copyBounded(
        input: InputStream,
        output: OutputStream,
        maximum: Long = MAX_BYTES,
    ) {
        val buffer = ByteArray(BUFFER_BYTES)
        var copied = 0L
        while (true) {
            val count = input.read(buffer)
            if (count < 0) return
            copied += count
            if (copied > maximum) throw IOException("Attachment exceeds the app limit")
            output.write(buffer, 0, count)
        }
    }
}
