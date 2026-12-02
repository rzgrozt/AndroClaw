package com.openclaw.android.compose

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.openclaw.android.compose.data.ChatCapabilityService
import com.openclaw.android.compose.data.capabilityAgent
import com.openclaw.android.compose.data.insertCapability
import com.openclaw.android.compose.data.json
import com.openclaw.android.compose.data.normalizeChatCapabilities
import com.openclaw.android.compose.data.obj
import com.openclaw.android.compose.data.slashQuery
import com.openclaw.android.compose.data.wireGson
import com.openclaw.android.compose.gateway.GatewayClient
import com.openclaw.android.compose.gateway.GatewayEvent
import com.openclaw.android.compose.gateway.GatewayState
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.runTest
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class ChatCapabilityTest {
    @Test fun `native discovery matches the shared pinned engine contract fixture`() {
        val fixture = JsonParser.parseReader(checkNotNull(javaClass.getResourceAsStream("/compose/capabilities-reference.json")).reader()).asJsonObject
        val actual = normalizeChatCapabilities(fixture.obj("commands"), fixture.obj("tools"), fixture.obj("skills"), fixture.obj("plugins"), true)
        assertEquals(fixture.get("expected"), wireGson.toJsonTree(actual))
    }

    @Test fun `selecting commands and tool requests only edits text and preserves arguments`() {
        assertEquals("/research_2 topic", insertCapability("/re topic", "/research_2"))
        assertEquals("Use the \"calendar.lookup\" tool to find a meeting", insertCapability("find a meeting", "Use the \"calendar.lookup\" tool to"))
        assertEquals("", slashQuery("/"))
        assertEquals("re", slashQuery("/re"))
        assertNull(slashQuery("/research topic"))
        assertNull(slashQuery("hello /"))
        assertEquals("research", capabilityAgent("agent:research:fixture"))
        assertEquals("main", capabilityAgent(""))
        assertNull(capabilityAgent("custom-session"))
    }

    @Test fun `effective query failure stays visible and never falls back to catalog`() = runTest {
        val gateway = RecordingGateway(setOf("commands.list", "tools.effective", "skills.status", "plugins.list"), fail = "tools.effective")
        val result = ChatCapabilityService(gateway).load("agent:research:fixture")
        assertTrue(result.warnings.any { it.contains("tools.effective") })
        assertFalse(result.warnings.any { it.contains("private credential") })
        assertFalse(gateway.calls.any { it.first == "tools.catalog" })
        assertEquals(json("agentId" to "research", "sessionKey" to "agent:research:fixture", "scope" to "text", "includeArgs" to true), gateway.calls.first { it.first == "commands.list" }.second)
    }

    @Test fun `unsupported methods never issue requests and new sessions use catalog accurately`() = runTest {
        val gateway = RecordingGateway(setOf("tools.catalog"))
        val result = ChatCapabilityService(gateway).load("")
        assertEquals(listOf("tools.catalog"), gateway.calls.map { it.first })
        assertEquals(json("agentId" to "main", "includePlugins" to true), gateway.calls.single().second)
        assertEquals(3, result.warnings.size)
    }

    private class RecordingGateway(methods: Set<String>, private val fail: String = "") : GatewayClient {
        override val state = MutableStateFlow(GatewayState(status = "ready", methods = methods))
        override val events = MutableSharedFlow<GatewayEvent>()
        val calls = mutableListOf<Pair<String, JsonObject>>()

        override suspend fun request(method: String, params: JsonObject, timeoutMs: Long?): JsonElement {
            calls += method to params.deepCopy()
            if (method == fail) error("private credential")
            return JsonObject()
        }
    }
}
