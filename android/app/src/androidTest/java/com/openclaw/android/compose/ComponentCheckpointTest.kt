package com.openclaw.android.compose

import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.activity.compose.setContent
import androidx.compose.ui.test.assertHasNoClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.espresso.Espresso.pressBack
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import java.io.File
import com.openclaw.android.compose.data.ChatCapabilities
import com.openclaw.android.compose.data.ChatCapability
import com.openclaw.android.compose.design.AndroTheme
import com.openclaw.android.compose.design.Appearance
import com.openclaw.android.compose.features.NativeSlashPicker
import org.junit.Assert.assertEquals

/** Exercises actual native controls. Screenshots are evidence, not an automatic parity approval. */
class ComponentCheckpointTest {
    @get:Rule val compose = createAndroidComposeRule<ComposeCheckpointActivity>()

    @Test fun componentCatalogUsesNativeViewsAndAccessibleControls() {
        compose.onNodeWithText("AndroClaw components").assertIsDisplayed()
        compose.runOnUiThread {
            fun containsWebView(view: View): Boolean =
                view is WebView ||
                    view is ViewGroup &&
                    (0 until view.childCount).any { containsWebView(view.getChildAt(it)) }
            assertFalse(containsWebView(compose.activity.window.decorView))
        }
        compose
            .onNodeWithContentDescription("Dark appearance")
            .performScrollTo()
            .performClick()
            .assertIsOn()
        compose.onNodeWithContentDescription("Example field").performScrollTo().performTextInput("Keep this draft")
        compose.onNodeWithText("Open sheet").performScrollTo().performClick()
        compose.onNodeWithText("A considered overlay").assertIsDisplayed()
        pressBack()
        compose.waitUntil(5000) { compose.onAllNodesWithText("A considered overlay").fetchSemanticsNodes().isEmpty() }
        compose.onNodeWithText("A considered overlay").assertDoesNotExist()
        compose.onNodeWithText("Keep this draft").assertExists()
    }

    @Test fun sheetCloseStaysReachableInLandscape() {
        compose.runOnUiThread {
            compose.activity.requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
        }
        compose.waitForIdle()
        compose.onNodeWithText("Open sheet").performScrollTo().performClick()
        compose.onNodeWithContentDescription("Close A considered overlay").assertIsDisplayed().performClick()
        compose.onNodeWithText("A considered overlay").assertDoesNotExist()
    }

    @Test fun capturesNativeCheckpointAtActualDeviceDensity() {
        compose.onNodeWithText("AndroClaw components").assertIsDisplayed()
        // Compose's PixelCopy window capture requires API 26; UiAutomation supports API 24 too.
        val image = checkNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot())
        val destination = File(compose.activity.filesDir, "compose-checkpoint-api-${Build.VERSION.SDK_INT}.png")
        destination.outputStream().use { image.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun nativeDiscoverySelectsDraftTextAndLeavesDeniedToolsUnavailable() {
        var insertion = ""
        compose.runOnUiThread {
            compose.activity.setContent {
                AndroTheme(Appearance()) {
                    NativeSlashPicker(
                        ChatCapabilities(listOf(
                            ChatCapability("tool:calendar.lookup", "tool", "Calendar lookup", "Find events", "Available to this conversation", "Use the \"calendar.lookup\" tool to"),
                            ChatCapability("tool:exec", "tool", "Run a command", "", "Blocked for this conversation"),
                        )),
                        online = true,
                        query = "",
                        choose = { insertion = it },
                        refresh = {},
                        close = {},
                    )
                }
            }
        }
        compose.onNodeWithText("Run a command").performScrollTo().assertHasNoClickAction()
        compose.onNodeWithText("Calendar lookup").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("Use the \"calendar.lookup\" tool to", insertion) }
    }
}
