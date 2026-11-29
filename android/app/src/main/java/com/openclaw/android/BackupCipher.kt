package com.openclaw.android

import org.bouncycastle.crypto.digests.SHA256Digest
import org.bouncycastle.crypto.engines.AESEngine
import org.bouncycastle.crypto.generators.PKCS5S2ParametersGenerator
import org.bouncycastle.crypto.modes.GCMBlockCipher
import org.bouncycastle.crypto.modes.GCMModeCipher
import org.bouncycastle.crypto.params.AEADParameters
import org.bouncycastle.crypto.params.KeyParameter
import java.io.DataInputStream
import java.io.IOException
import java.io.InputStream
import java.io.InterruptedIOException
import java.io.OutputStream
import java.security.SecureRandom

/**
 * Versioned, authenticated envelope around the canonical OpenClaw backup archive.
 * A restore's output MUST be private staging: nothing may consume it until [open] succeeds.
 * Bouncy Castle supplies both primitives on API 24/25 as well as current Android versions.
 */
internal object BackupCipher {
    const val MAX_BYTES = 2L * 1024 * 1024 * 1024
    const val MIN_PASSPHRASE = 12
    const val MAX_PASSPHRASE = 1024
    private const val SALT_BYTES = 32
    private const val NONCE_BYTES = 12
    private const val TAG_BITS = 128
    private const val KEY_BITS = 256
    private const val ITERATIONS = 600_000
    private const val BUFFER_BYTES = 64 * 1024
    private val magic = "ANDRBAK1".toByteArray(Charsets.US_ASCII)
    private val headerBytes = magic.size + SALT_BYTES + NONCE_BYTES

    fun seal(
        input: InputStream,
        output: OutputStream,
        passphrase: CharArray,
        maximum: Long = MAX_BYTES,
    ) {
        require(maximum in 1..MAX_BYTES)
        val random = SecureRandom()
        val salt = ByteArray(SALT_BYTES).also(random::nextBytes)
        val nonce = ByteArray(NONCE_BYTES).also(random::nextBytes)
        val header = magic + salt + nonce
        val cipher = cipher(true, header, passphrase)
        output.write(header)
        transform(input, output, cipher, maximum, encrypting = true)
    }

    fun open(
        input: InputStream,
        output: OutputStream,
        passphrase: CharArray,
        maximum: Long = MAX_BYTES,
    ) {
        require(maximum in 1..MAX_BYTES)
        val header = ByteArray(headerBytes)
        DataInputStream(input).readFully(header)
        if (!header.copyOfRange(0, magic.size).contentEquals(magic)) throw IOException("Unsupported backup format")
        transform(input, output, cipher(false, header, passphrase), maximum, encrypting = false)
    }

    private fun cipher(
        encrypting: Boolean,
        header: ByteArray,
        passphrase: CharArray,
    ): GCMModeCipher {
        require(passphrase.size in MIN_PASSPHRASE..MAX_PASSPHRASE)
        val salt = header.copyOfRange(magic.size, magic.size + SALT_BYTES)
        val nonce = header.copyOfRange(magic.size + SALT_BYTES, header.size)
        val password =
            org.bouncycastle.crypto.PBEParametersGenerator
                .PKCS5PasswordToUTF8Bytes(passphrase)
        val key =
            try {
                PKCS5S2ParametersGenerator(SHA256Digest()).run {
                    init(password, salt, ITERATIONS)
                    (generateDerivedParameters(KEY_BITS) as KeyParameter).key
                }
            } finally {
                password.fill(0)
            }
        return try {
            GCMBlockCipher.newInstance(AESEngine.newInstance()).apply {
                init(encrypting, AEADParameters(KeyParameter(key), TAG_BITS, nonce, header))
            }
        } finally {
            key.fill(0)
        }
    }

    private fun transform(
        input: InputStream,
        output: OutputStream,
        cipher: GCMModeCipher,
        maximum: Long,
        encrypting: Boolean,
    ) {
        require(maximum in 1..MAX_BYTES)
        val incoming = ByteArray(BUFFER_BYTES)
        // A decryptor retains the tag on its first chunk, then emits full chunks.
        val outgoing = ByteArray(maxOf(BUFFER_BYTES, cipher.getOutputSize(BUFFER_BYTES)))
        var read = 0L
        var written = 0L
        val maximumInput = maximum + if (encrypting) 0 else TAG_BITS / Byte.SIZE_BITS
        val maximumOutput = maximum + if (encrypting) TAG_BITS / Byte.SIZE_BITS else 0
        try {
            while (true) {
                if (Thread.currentThread().isInterrupted) throw InterruptedIOException("Backup operation stopped")
                val count = input.read(incoming)
                if (count < 0) break
                read += count
                checkSize(read, maximumInput)
                val size = cipher.processBytes(incoming, 0, count, outgoing, 0)
                written += size
                checkSize(written, maximumOutput)
                output.write(outgoing, 0, size)
            }
            // Authentication failure is propagated. CipherInputStream can hide this error.
            val size = cipher.doFinal(outgoing, 0)
            checkSize(written + size, maximumOutput)
            output.write(outgoing, 0, size)
        } finally {
            incoming.fill(0)
            outgoing.fill(0)
            cipher.reset()
        }
    }

    private fun checkSize(
        count: Long,
        maximum: Long,
    ) {
        if (count > maximum) throw IOException("Backup exceeds the size limit")
    }
}
