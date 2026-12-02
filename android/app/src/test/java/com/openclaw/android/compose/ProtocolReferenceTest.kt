package com.openclaw.android.compose

import com.google.gson.JsonElement
import com.google.gson.JsonParser
import com.openclaw.android.compose.data.array
import com.openclaw.android.compose.data.bool
import com.openclaw.android.compose.data.obj
import com.openclaw.android.compose.data.text
import com.openclaw.android.compose.gateway.ChatStreamProjection
import com.openclaw.android.compose.gateway.DeviceToken
import com.openclaw.android.compose.gateway.GatewayAuth
import com.openclaw.android.compose.gateway.GatewayCredentials
import com.openclaw.android.compose.gateway.GatewayEvent
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class ProtocolReferenceTest {
    private val reference =
        JsonParser
            .parseReader(
                checkNotNull(javaClass.getResourceAsStream("/compose/protocol-reference.json")).reader(),
            ).asJsonObject

    @Test fun `native auth plans match the pinned official SDK including signatures and scope selection`() {
        val seed =
            reference
                .text("seed")
                .chunked(2)
                .map { it.toInt(16).toByte() }
                .toByteArray()
        reference.array("auth").forEach { item ->
            val case = item.asJsonObject
            val credentials = case.obj("credentials")
            val stored =
                case.get("stored").takeIf(JsonElement::isJsonObject)?.asJsonObject?.let {
                    DeviceToken(it.text("token"), it.array("scopes").map(JsonElement::getAsString))
                }
            val actual =
                GatewayAuth(
                    seed,
                    clientVersion = "0.2",
                ).plan(
                    GatewayCredentials(
                        credentials.text("token").ifEmpty {
                            null
                        },
                        credentials.text("password").ifEmpty { null },
                    ),
                    stored,
                    "fixture-nonce",
                    1000,
                    case.bool("retry"),
                )
            assertEquals(case.get("expected"), actual)
        }
    }

    @Test fun `stream projections match SDK baselines scopes replacement final events and missing baselines`() {
        reference.array("streams").forEach { sequence ->
            val projection = ChatStreamProjection()
            sequence.asJsonArray.forEach { item ->
                val case = item.asJsonObject
                val input = case.obj("input")
                val actual = projection.project(GatewayEvent(input.text("event"), input.obj("payload")))
                val expected = case.obj("expected")
                assertEquals(expected.bool("missingBaseline"), actual.missingBaseline)
                assertEquals(expected.obj("event").obj("payload"), actual.event.payload)
            }
        }
    }
}
