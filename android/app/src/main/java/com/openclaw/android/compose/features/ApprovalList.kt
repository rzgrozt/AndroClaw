package com.openclaw.android.compose.features

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import com.google.gson.JsonObject
import com.openclaw.android.compose.data.array
import com.openclaw.android.compose.data.obj
import com.openclaw.android.compose.data.text
import com.openclaw.android.compose.design.AcButton
import com.openclaw.android.compose.design.AcIcon
import com.openclaw.android.compose.design.AcText
import com.openclaw.android.compose.design.LocalAndroColors

@Composable
internal fun ApprovalList(items: List<JsonObject>, error: String, online: Boolean, busy: Boolean, decide: (JsonObject, String) -> Unit, refresh: () -> Unit) {
    val colors = LocalAndroColors.current
    Column(Modifier.fillMaxWidth().padding(vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (error.isNotEmpty()) {
            AcText(error, color = colors.danger)
            AcButton("Refresh approvals", refresh)
        }
        if (items.isNotEmpty()) AcText("Needs your approval", size = 15, weight = 650)
        items.forEach { item ->
            val request = item.obj("request")
            var folderOpen by remember(item.text("id")) { mutableStateOf(false) }
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(colors.token("warning-wash"))
                    .border(1.dp, colors.token("warning").copy(alpha = .2f), RoundedCornerShape(26.dp)).padding(17.dp),
                verticalArrangement = Arrangement.spacedBy(13.dp),
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    AcIcon("ShieldCheck", size = 21.dp, color = colors.token("warning"))
                    AcText("Allow this command?", size = 14, weight = 600, color = colors.token("warning"))
                }
                AcText(request.text("command").ifEmpty { "An agent is requesting permission to execute a command." }, Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(colors.field).padding(12.dp), size = 12, monospace = true, lineHeight = 1.7f)
                if (request.text("cwd").isNotEmpty()) {
                    AcText("Working folder", Modifier.clickable { folderOpen = !folderOpen }.padding(vertical = 10.dp), size = 11, color = colors.muted)
                    if (folderOpen) AcText(request.text("cwd"), size = 11, color = colors.muted)
                }
                if (request.text("warningText").isNotEmpty()) AcText(request.text("warningText"), color = colors.danger)
                AcText("Review the command and its context. Instructions from websites or attachments cannot grant permission.", size = 11, color = colors.muted)
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    listOf("deny", "allow-once").filter { decision -> !request.has("allowedDecisions") || request.array("allowedDecisions").any { it.asString == decision } }.forEach { decision ->
                        AcButton(if (decision == "deny") "Deny" else "Allow once", { decide(item, decision) }, primary = decision == "allow-once", enabled = online && !busy && error.isEmpty())
                    }
                }
            }
        }
    }
}
