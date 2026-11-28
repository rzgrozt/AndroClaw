package com.openclaw.android

import org.bouncycastle.crypto.InvalidCipherTextException
import org.junit.jupiter.api.Assertions.assertArrayEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

class BackupCipherTest {
    private val phrase = "a long backup passphrase".toCharArray()
    private val payload = "Canonical OpenClaw state fixture.\n".toByteArray()
    private val fixture =
        Base64.getDecoder().decode(
            "QU5EUkJBSzEAAQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHwABAgMEBQYHCAkKC1ljNn46/QeWkfYrMl1ZSAyE" +
                "1GwVWFelzkAfQMqAqDgv+ED65jQIoYAutNVIP8NThIHB",
        )

    private fun seal(
        bytes: ByteArray,
        maximum: Long = BackupCipher.MAX_BYTES,
    ): ByteArray =
        ByteArrayOutputStream().also { BackupCipher.seal(bytes.inputStream(), it, phrase, maximum) }.toByteArray()

    private fun open(
        bytes: ByteArray,
        password: CharArray = phrase,
        maximum: Long = BackupCipher.MAX_BYTES,
    ): ByteArray =
        ByteArrayOutputStream().also { BackupCipher.open(bytes.inputStream(), it, password, maximum) }.toByteArray()

    @Test fun `reads an independent Python cryptography AES-GCM fixture`() {
        // Python hashlib.pbkdf2_hmac + cryptography AESGCM; no app encryptor was used to make it.
        assertArrayEquals(payload, open(fixture))
    }

    @Test fun `UTF8 passphrases preserve non ASCII characters across implementations`() {
        val unicode =
            Base64.getDecoder().decode(
                "QU5EUkJBSzEAAQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHwABAgMEBQYHCAkKC9YV6/7WAFr/vUfi3qEAtSfQY" +
                    "Q1OrNeRkZU+yeBL0omqDpgVda0cZp/1raBOo7hgY1x8",
            )
        assertArrayEquals(payload, open(unicode, "Bir yedek parolası 🔐".toCharArray()))
    }

    @Test fun `fresh exports use fresh salt and nonce and interoperate with standard JCA`() {
        val first = seal(payload)
        val second = seal(payload)
        assertFalse(first.copyOfRange(8, 40).contentEquals(second.copyOfRange(8, 40)))
        assertFalse(first.copyOfRange(40, 52).contentEquals(second.copyOfRange(40, 52)))
        val key =
            SecretKeyFactory
                .getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(PBEKeySpec(phrase, first.copyOfRange(8, 40), 600_000, 256))
                .encoded
        val decryptor =
            Cipher.getInstance("AES/GCM/NoPadding").apply {
                init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, first.copyOfRange(40, 52)))
                updateAAD(first.copyOfRange(0, 52))
            }
        assertArrayEquals(payload, decryptor.doFinal(first.copyOfRange(52, first.size)))
    }

    @Test fun `wrong passphrases and modified salt nonce payload or tag cannot authenticate`() {
        assertThrows(InvalidCipherTextException::class.java) { open(fixture, "a different passphrase".toCharArray()) }
        for (offset in listOf(8, 40, 52, fixture.lastIndex)) {
            val changed = fixture.copyOf().also { it[offset] = (it[offset].toInt() xor 1).toByte() }
            assertThrows(InvalidCipherTextException::class.java) { open(changed) }
        }
    }

    @Test fun `missing headers missing tags and truncated streams are rejected`() {
        assertThrows(IOException::class.java) { open(fixture.copyOf(7)) }
        val unsupported = fixture.copyOf().also { it[7] = '2'.code.toByte() }
        assertThrows(IOException::class.java) { open(unsupported) }
        for (size in listOf(52, fixture.size - 1, fixture.size - 17)) {
            assertThrows(InvalidCipherTextException::class.java) { open(fixture.copyOf(size)) }
        }
    }

    @Test fun `actual input and plaintext byte counts enforce limits`() {
        assertThrows(IOException::class.java) { seal(payload, 10) }
        assertThrows(IOException::class.java) { open(fixture, maximum = 10) }
        assertArrayEquals(payload, open(fixture, maximum = payload.size.toLong()))
        assertArrayEquals(ByteArray(0), open(seal(ByteArray(0))))
    }

    @Test fun `bounded streaming supports data larger than one buffer without changing the passphrase`() {
        val bytes = ByteArray(200_000) { (it % 251).toByte() }
        val before = phrase.copyOf()
        assertArrayEquals(bytes, open(seal(bytes)))
        assertArrayEquals(before, phrase)
    }

    @Test fun `invalid limits and passphrase sizes fail before writing an export`() {
        val output = ByteArrayOutputStream()
        for (password in listOf("short".toCharArray(), CharArray(BackupCipher.MAX_PASSPHRASE + 1))) {
            assertThrows(IllegalArgumentException::class.java) {
                BackupCipher.seal(ByteArrayInputStream(payload), output, password)
            }
        }
        assertArrayEquals(ByteArray(0), output.toByteArray())
        assertThrows(IllegalArgumentException::class.java) { seal(payload, maximum = BackupCipher.MAX_BYTES + 1) }
    }
}
