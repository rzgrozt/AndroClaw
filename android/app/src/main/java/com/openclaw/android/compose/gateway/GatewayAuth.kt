package com.openclaw.android.compose.gateway

import com.google.gson.JsonObject
import com.openclaw.android.BuildConfig
import com.openclaw.android.NativeDeviceSigner
import com.openclaw.android.compose.data.encodeUrl
import com.openclaw.android.compose.data.json
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters

internal data class GatewayCredentials(
    val token: String? = null,
    val password: String? = null,
)

internal data class DeviceToken(
    val token: String,
    val scopes: List<String>,
)

/** Matches GatewayBrowserDeviceAuthLifecycle for this app's private loopback endpoint. */
internal class GatewayAuth(
    seed: ByteArray,
    private val clientVersion: String = BuildConfig.VERSION_NAME,
) {
    private val signer = NativeDeviceSigner(Ed25519PrivateKeyParameters(seed, 0))
    val deviceId: String get() = signer.id

    fun plan(
        credentials: GatewayCredentials,
        stored: DeviceToken?,
        nonce: String,
        signedAt: Long,
        retryDeviceToken: Boolean = false,
    ): JsonObject {
        require(nonce.isNotBlank() && nonce.length <= 4096 && signedAt >= 0)
        val token = credentials.token?.trim()?.takeIf { it.isNotEmpty() }
        val password = credentials.password?.trim()?.takeIf { it.isNotEmpty() }
        val selectedDevice = stored?.takeIf { retryDeviceToken && token != null || token == null && password == null }
        val scopes = selectedDevice?.scopes?.takeIf { it.isNotEmpty() } ?: SCOPES
        val signatureToken = token ?: selectedDevice?.token
        val payload = payload(deviceId, scopes, signedAt, signatureToken, nonce)
        val auth =
            JsonObject().apply {
                token?.let { addProperty("token", it) }
                password?.let { addProperty("password", it) }
                selectedDevice?.let { addProperty("deviceToken", it.token) }
            }
        return json(
            "minProtocol" to 3,
            "maxProtocol" to 4,
            "client" to
                json(
                    "id" to "openclaw-control-ui",
                    "version" to clientVersion,
                    "platform" to "android",
                    "mode" to "webchat",
                    "deviceFamily" to "Android",
                ),
            "role" to "operator",
            "scopes" to scopes,
            "device" to
                json(
                    "id" to deviceId,
                    "publicKey" to encodeUrl(signer.publicKey),
                    "signature" to encodeUrl(signer.sign(payload)),
                    "signedAt" to signedAt,
                    "nonce" to nonce,
                ),
            "auth" to auth,
            "caps" to listOf("tool-events", "approvals"),
        )
    }

    companion object {
        val SCOPES =
            listOf("operator.admin", "operator.read", "operator.write", "operator.approvals", "operator.pairing")

        fun payload(
            deviceId: String,
            scopes: List<String>,
            signedAt: Long,
            token: String?,
            nonce: String,
        ): String =
            listOf(
                "v3",
                deviceId,
                "openclaw-control-ui",
                "webchat",
                "operator",
                scopes.joinToString(","),
                signedAt.toString(),
                token.orEmpty(),
                nonce,
                "android",
                "android",
            ).joinToString("|")
    }
}
