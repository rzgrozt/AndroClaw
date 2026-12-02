package com.openclaw.android.compose

import android.content.Context
import android.content.Intent
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import com.google.gson.JsonParser
import com.openclaw.android.OpenClawService
import com.openclaw.android.compose.data.NativeUiStore
import com.openclaw.android.compose.data.json
import com.openclaw.android.compose.data.obj
import com.openclaw.android.compose.data.text
import com.openclaw.android.compose.features.AssistantViewModel
import com.openclaw.android.compose.gateway.GatewayCredentials
import com.openclaw.android.compose.gateway.LoopbackGatewayClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.net.URI

/** Actual app UID + installed engine, with an explicitly local mock provider. Never calls a cloud model. */
class NativeGatewayCheckpointTest {
    @get:Rule val compose = createEmptyComposeRule()

    @Test fun nativeConversationExecutesAnApprovedEchoThroughTheRealGateway() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        assumeTrue(android.os.Build.FINGERPRINT.contains("generic") || android.os.Build.FINGERPRINT.contains("emulator"))
        val configuration = File(context.filesDir, "home/.openclaw/openclaw.json")
        assumeTrue(configuration.isFile)
        val config = JsonParser.parseString(configuration.readText()).asJsonObject
        val providers = config.obj("models").obj("providers")
        val defaultModel = config.obj("agents").obj("defaults").obj("model").text("primary")
        assumeTrue(defaultModel == "androclaw-custom/mock-exec")
        val endpoint = URI(providers.obj("androclaw-custom").text("baseUrl"))
        assertEquals("http", endpoint.scheme)
        assertEquals("127.0.0.1", endpoint.host)
        assertEquals(18080, endpoint.port)
        val preferences = context.getSharedPreferences(OpenClawService.PREFS, Context.MODE_PRIVATE)
        val wasEnabled = preferences.getBoolean(OpenClawService.ENABLED, false)
        val storage = NativeUiStore(context)
        val originalSelection = storage.get("androclaw.selectedSession")
        var ownedSession: String? = null
        var scenario: ActivityScenario<ComposeCheckpointActivity>? = null
        try {
            OpenClawService.request(context, true)
            scenario = ActivityScenario.launch(Intent(context, ComposeCheckpointActivity::class.java).putExtra("screen", "assistant"))
            lateinit var model: AssistantViewModel
            scenario.onActivity { model = ViewModelProvider(it)[AssistantViewModel::class.java] }
            compose.waitUntil(120_000) { model.state.value.connection.status == "ready" }
            compose.onNodeWithContentDescription("New conversation").performClick()
            compose.waitUntil(30_000) { model.state.value.selected.isNotEmpty() && model.state.value.selected != originalSelection && !model.state.value.busy }
            ownedSession = model.state.value.selected
            compose.onNodeWithContentDescription("Message your assistant").performTextInput("Native Compose checkpoint: run echo hi.")
            compose.onNodeWithContentDescription("Send message").performClick()
            compose.waitUntil(60_000) { model.state.value.approvals.any { it.obj("request").text("sessionKey") == ownedSession } }
            compose.onNodeWithText("Allow once").performClick()
            compose.waitUntil(90_000) {
                model.state.value.conversation.messages.any { it.get("content")?.toString()?.contains("MOCK-FINAL") == true }
            }
            compose.onNodeWithText("MOCK-FINAL", substring = true).assertExists()
        } finally {
            scenario?.close()
            if (ownedSession != null) removeOwnedSession(context, storage, ownedSession!!)
            storage.put("androclaw.selectedSession", originalSelection)
            OpenClawService.request(context, wasEnabled)
        }
    }

    private fun removeOwnedSession(context: Context, storage: NativeUiStore, key: String) = runBlocking {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        val gateway = LoopbackGatewayClient(scope, storage, {
            val config = JsonParser.parseString(File(context.filesDir, "home/.openclaw/openclaw.json").readText()).asJsonObject.obj("gateway").obj("auth")
            GatewayCredentials(config.text("token").ifEmpty { null }, config.text("password").ifEmpty { null })
        })
        try {
            gateway.connect()
            withTimeout(20_000) { gateway.state.first { it.status == "ready" } }
            gateway.request("sessions.delete", json("key" to key, "deleteTranscript" to true))
        } finally { gateway.close(); scope.cancel() }
    }
}
