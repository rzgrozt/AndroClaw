package com.openclaw.android.compose

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.openclaw.android.NativeUiPresence
import com.openclaw.android.OpenClawService
import com.openclaw.android.compose.design.AcButton
import com.openclaw.android.compose.design.AcEmptyState
import com.openclaw.android.compose.design.AcField
import com.openclaw.android.compose.design.AcIcon
import com.openclaw.android.compose.design.AcPageHeader
import com.openclaw.android.compose.design.AcPanel
import com.openclaw.android.compose.design.AcSettingRow
import com.openclaw.android.compose.design.AcSheet
import com.openclaw.android.compose.design.AcSwitch
import com.openclaw.android.compose.design.AcText
import com.openclaw.android.compose.design.AndroTheme
import com.openclaw.android.compose.design.Appearance
import com.openclaw.android.compose.design.LocalAndroColors
import com.openclaw.android.compose.features.AssistantScreen
import com.openclaw.android.compose.features.AssistantViewModel

/** Local acceptance entry, excluded from release manifests. Does not instantiate a normal WebView. */
class ComposeCheckpointActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val assistant = intent.getStringExtra("screen") == "assistant"
        val theme = intent.getStringExtra("theme") ?: "system"
        if (assistant) startService(Intent(this, OpenClawService::class.java))
        setContent {
            if (assistant) {
                val model: AssistantViewModel = viewModel()
                val state by model.state.collectAsState()
                AndroTheme(state.appearance) {
                    SystemBars()
                    AssistantScreen(state, model)
                }
            } else {
                var appearance by remember { mutableStateOf(Appearance(theme)) }
                AndroTheme(appearance) {
                    SystemBars()
                    ComponentCatalog(appearance) { appearance = it }
                }
            }
        }
    }

    @Composable
    @Suppress("DEPRECATION")
    private fun SystemBars() {
        val canvas = LocalAndroColors.current.canvas
        SideEffect {
            window.statusBarColor = canvas.toArgb()
            window.navigationBarColor = canvas.toArgb()
            WindowCompat.getInsetsController(window, window.decorView).apply {
                isAppearanceLightStatusBars = canvas.luminance() > .5f
                isAppearanceLightNavigationBars = canvas.luminance() > .5f
            }
        }
    }

    override fun onResume() {
        super.onResume()
        NativeUiPresence.visible = true
    }

    override fun onPause() {
        NativeUiPresence.visible = false
        super.onPause()
    }
}

@Composable
private fun ComponentCatalog(
    appearance: Appearance,
    change: (Appearance) -> Unit,
) {
    var value by remember { mutableStateOf("") }
    var sheet by remember { mutableStateOf(false) }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        AcPageHeader("AndroClaw components", "Native development checkpoint · frozen 0.2 design reference")
        AcPanel {
            AcText("A focused assistant", size = 26, weight = 600)
            AcText(
                "Readable conversation text, clear labels, and a quiet hierarchy.",
                color = LocalAndroColors.current.muted,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                listOf("MessageCircle", "Activity", "BrainCircuit", "FolderOpen", "Sparkles").forEach {
                    AcIcon(it, color = LocalAndroColors.current.accent)
                }
            }
        }
        AcPanel {
            AcButton("Primary", {}, primary = true, modifier = Modifier.fillMaxWidth())
            AcButton("Secondary", {}, modifier = Modifier.fillMaxWidth())
            AcButton("Disabled", {}, primary = true, enabled = false, modifier = Modifier.fillMaxWidth())
            AcButton("Destructive", {}, destructive = true, modifier = Modifier.fillMaxWidth())
            AcField(value, { value = it }, "Example field", placeholder = "A thought to explore")
            AcSettingRow("Dark appearance", "The existing semantic color palette", "Moon", trailing = {
                AcSwitch(appearance.theme == "dark", "Dark appearance", {
                    change(
                        appearance.copy(
                            theme =
                                if (appearance.theme ==
                                    "dark"
                                ) {
                                    "light"
                                } else {
                                    "dark"
                                },
                        ),
                    )
                })
            })
            AcSettingRow("Reduce transparency", "Use the existing accessible solid surfaces", trailing = {
                AcSwitch(appearance.reducedTransparency, "Reduce transparency", {
                    change(appearance.copy(reducedTransparency = !appearance.reducedTransparency))
                })
            })
            AcButton("Open sheet", { sheet = true }, modifier = Modifier.fillMaxWidth())
        }
        AcEmptyState(
            "BrainCircuit",
            "A little more understanding",
            "Memory, identity, and instructions for your assistant.",
        )
        Spacer(Modifier.height(120.dp))
    }
    if (sheet) {
        AcSheet("A considered overlay", { sheet = false }) {
            AcText("The native sheet uses the reference surface, edges, spacing, typography and close action.")
            AcField(value, { value = it }, "Example field")
            AcButton("Done", { sheet = false }, primary = true, modifier = Modifier.fillMaxWidth())
        }
    }
}
