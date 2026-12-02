package com.openclaw.android.compose.gateway

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow

internal data class GatewayState(
    val status: String = "offline",
    val epoch: Long = 0,
    val methods: Set<String> = emptySet(),
    val policy: JsonObject = JsonObject(),
    val error: String = "",
)

internal data class GatewayEvent(
    val event: String,
    val payload: JsonObject = JsonObject(),
)

internal interface GatewayClient {
    val state: StateFlow<GatewayState>
    val events: SharedFlow<GatewayEvent>

    suspend fun request(
        method: String,
        params: JsonObject = JsonObject(),
        timeoutMs: Long? = 30_000,
    ): JsonElement
}

internal class GatewayFailure(
    val code: String,
) : Exception("The local Gateway could not complete this operation ($code).")
