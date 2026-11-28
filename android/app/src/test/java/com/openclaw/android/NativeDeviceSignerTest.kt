package com.openclaw.android

import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotEquals
import org.junit.jupiter.api.Test

class NativeDeviceSignerTest {
    private fun seed() =
        "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60"
            .chunked(2)
            .map { it.toInt(16).toByte() }
            .toByteArray()

    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }

    @Test fun `Ed25519 signing matches RFC8032 section 7_1 test 1`() {
        // Public standard test vector, not an application credential: https://www.rfc-editor.org/rfc/rfc8032#section-7.1
        val signer = NativeDeviceSigner(Ed25519PrivateKeyParameters(seed(), 0))
        assertEquals("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a", hex(signer.publicKey))
        assertEquals(
            "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155" +
                "5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b",
            hex(signer.sign("")),
        )
    }

    @Test fun `v3 payload binds required scopes client metadata token and fresh nonce`() {
        val signer = NativeDeviceSigner(Ed25519PrivateKeyParameters(seed(), 0))
        val payload = signer.payload(1000, "fixture-token", "fixture-nonce")
        assertEquals(
            "v3|${signer.id}|openclaw-control-ui|webchat|operator|" +
                "operator.admin,operator.read,operator.approvals|1000|fixture-token|fixture-nonce|android|android",
            payload,
        )
        assertNotEquals(
            hex(signer.sign(payload)),
            hex(signer.sign(signer.payload(1000, "fixture-token", "other-nonce"))),
        )
        assertNotEquals(payload, signer.payload(1000, null, "fixture-nonce"))
    }
}
