package com.openclaw.android.compose.features

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.openclaw.android.compose.data.ChatCapabilities
import com.openclaw.android.compose.design.AcButton
import com.openclaw.android.compose.design.AcField
import com.openclaw.android.compose.design.AcIconButton
import com.openclaw.android.compose.design.AcSettingRow
import com.openclaw.android.compose.design.AcText
import com.openclaw.android.compose.design.LocalAndroColors
import com.openclaw.android.compose.design.glass

/** Native discovery surface. Selecting an entry only edits the draft; OpenClaw owns execution. */
@Composable
internal fun NativeSlashPicker(
    capabilities: ChatCapabilities?,
    online: Boolean,
    query: String,
    choose: (String) -> Unit,
    refresh: () -> Unit,
    close: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var category by remember { mutableStateOf("all") }
    var search by remember(query) { mutableStateOf(query) }
    var warningsOpen by remember { mutableStateOf(false) }
    val colors = LocalAndroColors.current
    val matches = capabilities?.entries.orEmpty().filter {
        (category == "all" || category == it.kind) &&
            "${it.label} ${it.description} ${it.detail}".contains(search, ignoreCase = true)
    }
    BackHandler(onBack = close)
    Column(
        modifier.fillMaxWidth().heightIn(max = 320.dp).glass(23.dp, raised = true)
            .verticalScroll(rememberScrollState()).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            AcText("Skills & tools", Modifier.weight(1f).semantics { heading() }, weight = 650)
            AcIconButton("RefreshCw", "Refresh skills and tools", refresh, enabled = online)
            AcIconButton("X", "Close skills and tools", close)
        }
        AcText("Choose to add to your message", size = 11, color = colors.muted)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("all" to "All", "command" to "Commands", "skill" to "Skills", "tool" to "Tools", "plugin" to "Plugins").forEach { (id, label) ->
                AcButton(label, { category = id }, primary = category == id)
            }
        }
        AcField(search, { search = it }, "Search skills and tools", placeholder = "Find a command, skill or tool")
        when {
            !online -> AcText("Connect to OpenClaw to discover skills and tools.", color = colors.muted)
            capabilities == null -> AcText("Discovering this assistant’s capabilities…", color = colors.muted)
            matches.isEmpty() -> AcText("No matches. Disabled skills and missing dependencies are shown in Skills.", color = colors.muted)
        }
        if (online) matches.take(MAX_VISIBLE).forEach { entry ->
            AcSettingRow(
                entry.label,
                listOf(entry.description, entry.detail).filter(String::isNotEmpty).joinToString("\n"),
                onClick = entry.insertion?.let { insertion -> { choose(insertion) } },
            )
        }
        if (matches.size > MAX_VISIBLE) AcText("Showing the first 100 matches. Narrow your search to find more.", size = 11, color = colors.muted)
        if (!capabilities?.warnings.isNullOrEmpty()) {
            AcButton("Discovery status", { warningsOpen = !warningsOpen })
            if (warningsOpen) capabilities?.warnings?.forEach { AcText(it, size = 11, color = colors.muted) }
        }
        AcText("OpenClaw applies permissions when you send. Tool suggestions ask your assistant to use a tool.", size = 10, color = colors.muted)
    }
}

private const val MAX_VISIBLE = 100
