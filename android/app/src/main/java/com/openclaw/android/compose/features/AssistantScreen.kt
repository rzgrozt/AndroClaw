package com.openclaw.android.compose.features

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.openclaw.android.compose.data.insertCapability
import com.openclaw.android.compose.data.slashQuery
import com.openclaw.android.compose.data.messageText
import com.openclaw.android.compose.data.obj
import com.openclaw.android.compose.data.text
import com.openclaw.android.compose.design.*

/** Native Assistant checkpoint. Release adoption is gated on the complete component/state matrix. */
@Composable
internal fun AssistantScreen(
    state: AssistantUiState,
    model: AssistantViewModel,
) {
    val colors = LocalAndroColors.current
    var historyOpen by remember { mutableStateOf(false) }
    var modelsOpen by remember { mutableStateOf(false) }
    var capabilitiesBrowse by remember(state.selected) { mutableStateOf(false) }
    var dismissedQuery by remember(state.selected) { mutableStateOf<String?>(null) }
    val query = slashQuery(state.draft.text)
    val capabilitiesOpen = !state.busy && (capabilitiesBrowse || (query != null && dismissedQuery != state.draft.text))
    fun closeCapabilities() {
        capabilitiesBrowse = false
        dismissedQuery = state.draft.text
    }
    fun chooseCapability(insertion: String) {
        model.updateText(insertCapability(state.draft.text, insertion))
        closeCapabilities()
    }
    val list = rememberLazyListState()
    if (!state.initialized) {
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center) {
            AcText(
                if (state.migrationError) "Your existing data is preserved" else "Preparing your native interface",
                size = 26,
                weight = 600,
            )
            AcText(state.error.ifEmpty { "Importing existing preferences and drafts on this device…" })
            if (state.migrationError) AcButton("Retry upgrade", model::initialize, primary = true)
        }
        return
    }
    val session = state.sessions.firstOrNull { it.text("key") == state.selected }
    val title =
        session
            ?.text("label")
            ?.ifEmpty {
                session.text("displayName")
            }?.ifEmpty { session.text("derivedTitle") }
            .orEmpty()
            .ifEmpty { "AndroClaw" }
    val online = state.connection.status == "ready"
    LaunchedEffect(capabilitiesOpen, state.selected, state.connection.epoch, state.connection.status) {
        if (capabilitiesOpen && online) model.loadCapabilities()
    }
    LaunchedEffect(state.conversation.messages.size, state.conversation.stream) {
        if (!list.isScrollInProgress &&
            list.layoutInfo.visibleItemsInfo
                .lastOrNull()
                ?.index
                ?.let { it >= list.layoutInfo.totalItemsCount - 3 } !=
            false
        ) {
            if (list.layoutInfo.totalItemsCount > 0) list.scrollToItem(list.layoutInfo.totalItemsCount - 1)
        }
    }
    Column(Modifier.fillMaxSize().imePadding()) {
        Row(
            Modifier
                .padding(
                    start = 16.dp,
                    end = 16.dp,
                    top = 14.dp,
                ).fillMaxWidth()
                .glass(22.dp)
                .padding(horizontal = 9.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            AcIconButton("Menu", "Conversation history", { historyOpen = true })
            Column(Modifier.weight(1f).padding(horizontal = 4.dp)) {
                AcText(title, size = 13, weight = 650, maxLines = 1)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                ) {
                    Box(Modifier.size(6.dp).clip(CircleShape).background(if (online) colors.accent else colors.faint))
                    AcText(
                        if (online) {
                            "Connected"
                        } else if (state.connection.status ==
                            "connecting"
                        ) {
                            "Connecting"
                        } else {
                            "Offline"
                        },
                        size = 10,
                        color = colors.muted,
                    )
                }
            }
            AcIconButton("Plus", "New conversation", model::create, enabled = online && !state.busy)
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
        if (state.conversation.messages.isEmpty() && state.conversation.stream.isEmpty() && !state.loading && state.approvals.none { it.obj("request").text("sessionKey") == state.selected }) {
            EmptyAssistant(Modifier.fillMaxSize(), model::updateText)
        } else {
            LazyColumn(
                Modifier.fillMaxSize().padding(horizontal = 20.dp),
                state = list,
                verticalArrangement = Arrangement.spacedBy(24.dp),
            ) {
                itemsIndexed(state.conversation.messages, key = {
                    index,
                    message,
                    ->
                    message
                        .obj("__openclaw")
                        .text("id")
                        .ifEmpty { message.text("id") }
                        .ifEmpty { "message-$index" }
                }) { _, message ->
                    val user = message.text("role") == "user"
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .padding(
                                start = if (user) 48.dp else 2.dp,
                            ).then(
                                if (user) {
                                    Modifier
                                        .clip(
                                            RoundedCornerShape(23.dp, 23.dp, 6.dp, 23.dp),
                                        ).background(colors.accentWash)
                                        .padding(16.dp)
                                } else {
                                    Modifier
                                },
                            ),
                    ) {
                        AcText(
                            if (user) {
                                "You"
                            } else if (message.text("role") ==
                                "toolResult"
                            ) {
                                "Tool result"
                            } else {
                                "AndroClaw"
                            },
                            size = 10,
                            weight = 600,
                            color = colors.muted,
                        )
                        Spacer(Modifier.height(8.dp))
                        MarkdownContent(messageText(message))
                    }
                }
                if (state.selected.isNotEmpty()) item(key = "approvals") {
                    ApprovalList(state.approvals.filter { it.obj("request").text("sessionKey") == state.selected }, state.approvalError, online, state.busy, model::resolveApproval, model::refreshApprovals)
                }
                if (state.conversation.stream.isNotEmpty()) {
                    item(key = "stream") {
                        Column {
                            AcText("AndroClaw", size = 10, color = colors.muted)
                            MarkdownContent(state.conversation.stream)
                        }
                    }
                }
                if (state.loading) {
                    item(
                        key = "loading",
                    ) { AcText("Loading this conversation…", color = colors.muted, size = 12) }
                }
                item(key = "bottom") { Spacer(Modifier.height(18.dp)) }
            }
        }
        if (capabilitiesOpen) {
            NativeSlashPicker(
                capabilities = state.capabilities.takeIf { online },
                online = online,
                query = query.orEmpty(),
                choose = ::chooseCapability,
                refresh = model::loadCapabilities,
                close = ::closeCapabilities,
                modifier = Modifier.align(Alignment.BottomCenter).padding(12.dp),
            )
        }
        }
        val error = state.error.ifEmpty { state.conversation.error }.ifEmpty { state.conversation.readError }.ifEmpty { state.connection.error }
        if (error.isNotEmpty()) {
            AcText(
                error,
                Modifier.padding(horizontal = 20.dp, vertical = 8.dp),
                color = colors.danger,
                size = 12,
            )
        }
        if (state.draftNotice.isNotEmpty()) {
            AcText(
                state.draftNotice,
                Modifier.padding(horizontal = 20.dp),
                size = 11,
                color = colors.muted,
            )
        }
        Column(Modifier.padding(horizontal = 14.dp, vertical = 8.dp).widthIn(max = 740.dp).fillMaxWidth()) {
            Column(Modifier.fillMaxWidth().glass(26.dp).padding(10.dp)) {
                ComposerInput(state.selected, state.draft.text, { dismissedQuery = null; model.updateText(it) }, {
                    if (capabilitiesOpen) {
                        state.capabilities?.entries?.firstOrNull {
                            it.insertion != null && "${it.label} ${it.description} ${it.detail}".contains(query.orEmpty(), ignoreCase = true)
                        }?.insertion?.let(::chooseCapability)
                    } else model.send()
                }, !state.busy)
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    AcIconButton("Search", "Browse skills and tools", {
                        if (capabilitiesOpen) closeCapabilities() else capabilitiesBrowse = true
                    }, enabled = !state.busy)
                    AcButton(
                        state.draft.model?.ifEmpty {
                            "Choose model"
                        } ?: "Choose model",
                        { modelsOpen = true },
                        modifier = Modifier.weight(1f),
                        enabled = online && !state.busy && state.conversation.runId.isEmpty(),
                        icon = "Sparkles",
                        maxLines = 1,
                    )
                    Spacer(Modifier.width(8.dp))
                    if (state.conversation.runId.isNotEmpty()) {
                        AcIconButton(
                            "Square",
                            "Stop generation",
                            model::stop,
                            enabled =
                                online && !state.busy,
                        )
                    } else {
                        AcIconButton(
                            "ArrowUp",
                            "Send message",
                            model::send,
                            enabled =
                                online && !state.busy && state.draft.text.isNotBlank(),
                        )
                    }
                }
            }
            AcText(
                "Your workspace stays here. Your chosen model does the thinking.",
                Modifier.padding(top = 8.dp, bottom = 4.dp),
                size = 10,
                color = colors.muted,
            )
        }
    }
    if (historyOpen) {
        AcSheet("Conversations", { historyOpen = false }, side = true) {
            AcButton(
                "New conversation",
                {
                    model.create()
                    historyOpen = false
                },
                primary = true,
                enabled =
                    online && !state.busy,
                icon = "Plus",
            )
            state.sessions.forEach { item ->
                AcSettingRow(
                    item
                        .text("label")
                        .ifEmpty {
                            item.text("displayName")
                        }.ifEmpty { item.text("derivedTitle") }
                        .ifEmpty { "Conversation" },
                    icon = "MessageCircle",
                    onClick = {
                        model.select(item.text("key"))
                        historyOpen =
                            false
                    },
                )
            }
            if (state.sessions.isEmpty()) AcText("No conversations yet.", color = colors.muted)
        }
    }
    if (modelsOpen) {
        AcSheet("Choose a model", { modelsOpen = false }) {
            var query by remember { mutableStateOf("") }
            AcField(query, { query = it }, "Search models", placeholder = "Find a model")
            state.models.filter { it.toString().contains(query, ignoreCase = true) }.forEach { item ->
                val rawId = item.text("id")
                val provider = item.text("provider")
                val id = if (provider.isNotEmpty() && !rawId.startsWith("$provider/")) "$provider/$rawId" else rawId
                AcSettingRow(item.text("name").ifEmpty { id }, item.text("provider"), onClick = {
                    model.model(id)
                    modelsOpen =
                        false
                })
            }
            if (state.models.isEmpty()) {
                AcText(
                    "No models are available. Check the provider connection.",
                    color = colors.muted,
                )
            }
        }
    }
}

@Composable
private fun ComposerInput(owner: String, text: String, change: (String) -> Unit, send: () -> Unit, enabled: Boolean) {
    val colors = LocalAndroColors.current
    var value by remember(owner) { mutableStateOf(TextFieldValue(text, TextRange(text.length))) }
    LaunchedEffect(text) {
        if (value.text != text) value = TextFieldValue(text, TextRange(text.length))
    }
    BasicTextField(
        value = value,
        onValueChange = { next ->
            if (next.text.length <= 100_000) { value = next; change(next.text) }
        },
        enabled = enabled,
        modifier = Modifier.fillMaxWidth().heightIn(min = 53.dp, max = 150.dp)
            .padding(horizontal = 5.dp, vertical = 7.dp)
            .semantics { contentDescription = "Message your assistant" }
            .onPreviewKeyEvent { event ->
                if (enabled && event.key == Key.Enter && event.type == KeyEventType.KeyDown && !event.isShiftPressed && value.composition == null) {
                    send(); true
                } else false
            },
        textStyle = TextStyle(color = colors.ink, fontSize = 14.sp, lineHeight = 21.sp, letterSpacing = (-.21).sp, fontFamily = FontFamily.SansSerif),
        cursorBrush = SolidColor(colors.accent),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
        keyboardActions = KeyboardActions(onSend = { if (value.composition == null) send() }),
        decorationBox = { editor ->
            Box {
                if (value.text.isEmpty()) AcText("Message AndroClaw…", size = 14, color = colors.faint, lineHeight = 1.5f)
                editor()
            }
        },
    )
}

@Composable
private fun EmptyAssistant(
    modifier: Modifier,
    suggest: (String) -> Unit,
) {
    val colors = LocalAndroColors.current
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 28.dp, vertical = 28.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        AssistantOrb()
        Spacer(Modifier.height(25.dp))
        AcText("YOUR SPACE TO THINK", size = 10, color = colors.accent, weight = 600)
        Spacer(Modifier.height(12.dp))
        AcText("How can I", size = 37, weight = 550, lineHeight = 1.13f)
        AcText("help you today?", size = 37, color = colors.muted, weight = 550, lineHeight = 1.13f)
        Spacer(Modifier.height(18.dp))
        AcText(
            "Bring a question, an idea, or something\nyou’d like to move forward.",
            size = 13,
            color = colors.muted,
            lineHeight = 1.7f,
        )
        Spacer(Modifier.height(24.dp))
        listOf(
            "Help me think through a decision" to "Lightbulb",
            "Plan a calmer week" to "Compass",
            "Set up a daily briefing" to "CalendarDays",
        ).forEach { (text, icon) ->
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(
                        bottom = 8.dp,
                    ).clip(
                        RoundedCornerShape(17.dp),
                    ).background(colors.glass)
                    .border(1.dp, colors.edge, RoundedCornerShape(17.dp))
                    .clickable {
                        suggest(text)
                    }.padding(
                        horizontal = 14.dp,
                        vertical = 12.dp,
                    ),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                AcIcon(icon, size = 17.dp, color = colors.accent)
                AcText(text, Modifier.weight(1f), size = 12)
                AcIcon("ArrowUpRight", size = 15.dp, color = colors.faint)
            }
        }
    }
}

@Composable
private fun AssistantOrb() {
    val colors = LocalAndroColors.current
    val paths =
        remember {
            listOf(
                "M28 9c-9 0-16 8-16 18 0 9 6 16 13 16 9 0 12-10 10-17-2-8-10-12-16-8",
                "M43 16c-7-7-18-4-23 4-5 8-3 18 3 21 8 4 16-2 18-10 2-8-3-15-9-16",
            ).map {
                PathParser().parsePathString(it).toPath()
            }
        }
    Box(Modifier.size(70.dp).glass(25.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(42.dp)) {
            scale(size.width / 56f, size.height / 56f, androidx.compose.ui.geometry.Offset.Zero) {
                paths.forEachIndexed { index, path ->
                    drawPath(
                        path,
                        colors.accent.copy(
                            alpha =
                                if (index ==
                                    0
                                ) {
                                    1f
                                } else {
                                    .6f
                                },
                        ),
                        style = Stroke(width = 2.3f),
                    )
                }
            }
        }
    }
}
