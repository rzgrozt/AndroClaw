package com.openclaw.android.compose.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import java.io.File
import java.io.FileOutputStream
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal interface UiStorage {
    fun get(key: String): String?

    fun put(
        key: String,
        value: String?,
    )
}

/** Validates before any writes. An invalid section leaves all original WebView storage intact. */
internal object LegacyUiSnapshot {
    val preferenceKeys =
        setOf(
            "androclaw.onboarded",
            "androclaw.theme",
            "androclaw.reduceMotion",
            "androclaw.reduceTransparency",
            "androclaw.selectedSession",
            "androclaw.lastRestoreId",
            "androclaw.provider-login.v1",
            "locale",
        )

    fun validate(snapshot: JsonObject): Map<String, String> {
        require(snapshot.size() <= 128) { "Legacy storage contains too many entries" }
        val result = linkedMapOf<String, String>()
        snapshot.entrySet().forEach { (key, value) ->
            if (key !in preferenceKeys &&
                key != "androclaw.drafts.v1" &&
                key != "androclaw.device.private.v1" &&
                !key.startsWith("androclaw.token.")
            ) {
                return@forEach
            }
            require(value.isJsonPrimitive && value.asJsonPrimitive.isString) { "Invalid legacy storage value" }
            val text = value.asString
            when {
                key == "androclaw.device.private.v1" ->
                    require(Regex("[A-Za-z0-9_-]{43}").matches(text)) {
                        "Invalid legacy device identity"
                    }
                key == "androclaw.drafts.v1" -> DraftCodec.decode(text)
                key.startsWith("androclaw.token.") -> {
                    require(key.length <= 100 && text.length <= 32_768)
                    val token = JsonParser.parseString(text).asJsonObject
                    require(
                        token.text("token").isNotBlank() &&
                            token.array("scopes").all { it.isJsonPrimitive && it.asJsonPrimitive.isString },
                    )
                }
                else -> require(text.length <= 16_384)
            }
            result[key] = text
        }
        return result
    }
}

/** One encrypted atomic document makes upgrade completion and imported state a single transaction. */
internal class NativeUiStore(
    context: Context,
) : UiStorage {
    private val file = File(context.filesDir, "native-ui-v1.enc")

    override fun get(key: String): String? = synchronized(lock) { read().getAsJsonObject("values")?.get(key)?.asString }

    override fun put(
        key: String,
        value: String?,
    ) = synchronized(lock) {
        val state = read()
        val values = state.obj("values")
        if (value == null) values.remove(key) else values.addProperty(key, value)
        state.add("values", values)
        write(state)
    }

    fun imported(): Boolean = synchronized(lock) { read().bool("imported") }

    fun import(snapshot: JsonObject) =
        synchronized(lock) {
            val state = read()
            if (state.bool("imported")) return@synchronized
            val validated = LegacyUiSnapshot.validate(snapshot)
            val values = state.obj("values")
            validated.forEach { (key, value) -> if (!values.has(key)) values.addProperty(key, value) }
            state.add("values", values)
            state.addProperty("imported", true)
            write(state)
        }

    fun seed(): ByteArray =
        synchronized(lock) {
            val saved = get("androclaw.device.private.v1")
            if (saved != null) return@synchronized decodeUrl(saved).also { require(it.size == 32) }
            val seed = Ed25519PrivateKeyParameters(SecureRandom()).encoded
            put("androclaw.device.private.v1", encodeUrl(seed))
            seed
        }

    fun invalidateAfterRestore(restoreId: String) =
        synchronized(lock) {
            val state = read()
            val values = state.obj("values")
            if (values.text("androclaw.lastRestoreId") == restoreId) return@synchronized
            values
                .keySet()
                .toList()
                .filter {
                    it.startsWith("androclaw.token.") ||
                        it in setOf("androclaw.selectedSession", "androclaw.drafts.v1")
                }.forEach(values::remove)
            values.addProperty("androclaw.lastRestoreId", restoreId)
            state.add("values", values)
            write(state)
        }

    private fun read(): JsonObject {
        if (!file.exists()) return json("values" to JsonObject(), "imported" to false)
        val bytes = file.readBytes()
        require(bytes.size in 30..2_097_152 && bytes[0] == 1.toByte()) { "Native UI storage is unavailable" }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, storageKey(), GCMParameterSpec(128, bytes.copyOfRange(1, 13)))
        return JsonParser
            .parseString(
                cipher.doFinal(bytes.copyOfRange(13, bytes.size)).toString(Charsets.UTF_8),
            ).asJsonObject
    }

    private fun write(state: JsonObject) {
        val plaintext = state.toString().toByteArray(Charsets.UTF_8)
        require(plaintext.size <= 2_000_000)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, storageKey())
        val encrypted = byteArrayOf(1) + cipher.iv + cipher.doFinal(plaintext)
        val temporary = File.createTempFile("native-ui-", ".tmp", file.parentFile)
        try {
            temporary.setReadable(false, false)
            temporary.setReadable(true, true)
            temporary.setWritable(false, false)
            temporary.setWritable(true, true)
            FileOutputStream(temporary).use {
                it.write(encrypted)
                it.fd.sync()
            }
            check(temporary.renameTo(file)) { "Native UI storage could not be committed" }
        } finally {
            temporary.delete()
        }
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
                    .setKeySize(256)
                    .build(),
            )
            generateKey()
        }
    }

    companion object {
        private val lock = Any()
        private const val ALIAS = "androclaw.ui.identity.v1"
    }
}

internal fun encodeUrl(bytes: ByteArray): String =
    org.bouncycastle.util.encoders.Base64
        .toBase64String(bytes)
        .trimEnd('=')
        .replace('+', '-')
        .replace('/', '_')

internal fun decodeUrl(value: String): ByteArray =
    org.bouncycastle.util.encoders.Base64.decode(
        value.replace('-', '+').replace('_', '/') + "=".repeat((4 - value.length % 4) % 4),
    )
