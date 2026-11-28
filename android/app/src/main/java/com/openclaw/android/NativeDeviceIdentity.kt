package com.openclaw.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import java.io.File
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Ed25519 wire identity and v3 signing follow OpenClaw Android (MIT); no JCA provider replacement. */
internal class NativeDeviceSigner(
    private val key: Ed25519PrivateKeyParameters,
) {
    val publicKey: ByteArray get() = key.generatePublicKey().encoded
    val id: String get() = MessageDigest.getInstance("SHA-256").digest(publicKey).joinToString("") { "%02x".format(it) }

    fun sign(payload: String): ByteArray =
        Ed25519Signer().run {
            init(true, key)
            val bytes = payload.toByteArray()
            update(bytes, 0, bytes.size)
            generateSignature()
        }

    fun payload(
        time: Long,
        token: String?,
        nonce: String,
    ): String =
        listOf(
            "v3",
            id,
            CLIENT_ID,
            CLIENT_MODE,
            "operator",
            SCOPES.joinToString(","),
            time.toString(),
            token.orEmpty(),
            nonce,
            "android",
            "android",
        ).joinToString("|")

    companion object {
        const val CLIENT_ID = "openclaw-control-ui"
        const val CLIENT_MODE = "webchat"

        // This engine otherwise hides approvals bound to another initiating device/session.
        // The observer's fixed RPC allow-list still contains only reads and subscriptions.
        val SCOPES = listOf("operator.admin", "operator.read", "operator.approvals")
    }
}

/** Raw private seed is authenticated-encrypted with a non-exportable Android Keystore AES key. */
internal class NativeDeviceIdentity(
    private val context: Context,
) {
    fun device(
        nonce: String,
        token: String?,
    ): Map<String, Any> {
        val signer = NativeDeviceSigner(load())
        val at = System.currentTimeMillis()
        return mapOf(
            "id" to signer.id,
            "publicKey" to encode(signer.publicKey),
            "signedAt" to at,
            "nonce" to nonce,
            "signature" to encode(signer.sign(signer.payload(at, token, nonce))),
        )
    }

    private fun load(): Ed25519PrivateKeyParameters = synchronized(IDENTITY_LOCK) { loadLocked() }

    private fun loadLocked(): Ed25519PrivateKeyParameters {
        val file = File(context.filesDir, "notification-identity-v1.enc")
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        if (file.isFile) {
            val saved = file.readBytes()
            require(saved.size == ENVELOPE_BYTES && saved[0] == VERSION)
            cipher.init(
                Cipher.DECRYPT_MODE,
                storageKey(),
                GCMParameterSpec(TAG_BITS, saved.copyOfRange(1, 1 + IV_BYTES)),
            )
            return Ed25519PrivateKeyParameters(cipher.doFinal(saved.copyOfRange(1 + IV_BYTES, saved.size)), 0)
        }
        val key = Ed25519PrivateKeyParameters(SecureRandom())
        cipher.init(Cipher.ENCRYPT_MODE, storageKey())
        check(cipher.iv.size == IV_BYTES)
        val temporary = File.createTempFile("notification-key-", ".enc", context.filesDir)
        try {
            temporary.writeBytes(byteArrayOf(VERSION) + cipher.iv + cipher.doFinal(key.encoded))
            temporary.setReadable(false, false)
            temporary.setReadable(true, true)
            temporary.setWritable(false, false)
            temporary.setWritable(true, true)
            check(temporary.renameTo(file))
        } finally {
            temporary.delete()
        }
        return key
    }

    private fun storageKey(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(
                KeyGenParameterSpec
                    .Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(
                        KeyProperties.BLOCK_MODE_GCM,
                    ).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(KEY_BITS)
                    .build(),
            )
            generateKey()
        }
    }

    private fun encode(bytes: ByteArray) =
        Base64.encodeToString(
            bytes,
            Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING,
        )

    companion object {
        private val IDENTITY_LOCK = Any()
        private const val ALIAS = "androclaw.notification.identity.v1"
        private const val KEY_BITS = 256
        private const val TAG_BITS = 128
        private const val IV_BYTES = 12
        private const val ENVELOPE_BYTES = 61
        private const val VERSION: Byte = 1
    }
}
