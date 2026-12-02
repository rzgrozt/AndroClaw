package com.openclaw.android.compose.design

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider

@Composable
internal fun AcText(
    text: String,
    modifier: Modifier = Modifier,
    size: Int = 14,
    color: Color = LocalAndroColors.current.ink,
    weight: Int = 400,
    maxLines: Int = Int.MAX_VALUE,
    lineHeight: Float = 1.6f,
    monospace: Boolean = false,
) {
    BasicText(
        text,
        modifier,
        style =
            TextStyle(
                color = color,
                fontSize = size.sp,
                fontWeight = FontWeight(weight),
                fontFamily = if (monospace) FontFamily.Monospace else FontFamily.SansSerif,
                lineHeight = (size * lineHeight).sp,
                letterSpacing = (-size * .015f).sp,
            ),
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
    )
}

@Composable
internal fun AcIcon(
    name: String,
    modifier: Modifier = Modifier,
    size: Dp = 20.dp,
    color: Color = LocalAndroColors.current.ink,
    stroke: Float = 1.7f,
) {
    val paths =
        remember(name) {
            checkNotNull(ReferenceDesign.icons[name]) {
                "Reference icon missing: $name"
            }.map { PathParser().parsePathString(it).toPath() }
        }
    Canvas(modifier.size(size)) {
        scale(this.size.width / 24f, this.size.height / 24f, androidx.compose.ui.geometry.Offset.Zero) {
            paths.forEach {
                drawPath(
                    it,
                    color,
                    style = Stroke(width = stroke, cap = StrokeCap.Round, join = StrokeJoin.Round),
                )
            }
        }
    }
}

@Composable
internal fun AcButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    primary: Boolean = false,
    destructive: Boolean = false,
    enabled: Boolean = true,
    icon: String? = null,
    maxLines: Int = Int.MAX_VALUE,
) {
    val colors = LocalAndroColors.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val reduced = LocalAppearance.current.reducedMotion
    val scale by animateFloatAsState(
        if (pressed &&
            !reduced
        ) {
            .985f
        } else {
            1f
        },
        spring(stiffness = 500f, dampingRatio = .72f),
        label = "control",
    )
    val fill =
        when {
            destructive -> colors.danger
            primary -> colors.accent
            else -> colors.glass
        }
    val foreground =
        when {
            destructive -> colors.canvas
            primary -> colors.accentText
            else -> colors.ink
        }
    Row(
        modifier
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
                alpha = if (enabled) 1f else .5f
            }.clip(RoundedCornerShape(14.dp))
            .background(fill)
            .border(1.dp, if (primary || destructive) Color.Transparent else colors.edge, RoundedCornerShape(14.dp))
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onClick = onClick,
            ).defaultMinSize(minHeight = 44.dp)
            .padding(horizontal = 15.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
    ) {
        icon?.let { AcIcon(it, size = 16.dp, color = foreground) }
        AcText(label, size = 12, color = foreground, weight = 600, maxLines = maxLines)
    }
}

@Composable
internal fun AcIconButton(
    icon: String,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    Box(
        modifier
            .size(44.dp)
            .clip(RoundedCornerShape(15.dp))
            .semantics { contentDescription = label }
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { AcIcon(icon) }
}

@Composable
internal fun AcField(
    value: String,
    onChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    multiline: Boolean = false,
    placeholder: String = "",
    enabled: Boolean = true,
) {
    val colors = LocalAndroColors.current
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (label.isNotEmpty()) AcText(label, size = 12, color = colors.muted, weight = 550)
        BasicTextField(
            value,
            onChange,
            enabled = enabled,
            singleLine = !multiline,
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(colors.field)
                    .border(1.dp, colors.line, RoundedCornerShape(14.dp))
                    .defaultMinSize(minHeight = 44.dp)
                    .semantics { contentDescription = label },
            textStyle =
                TextStyle(
                    color = colors.ink,
                    fontSize = 14.sp,
                    lineHeight = 23.sp,
                    fontFamily = FontFamily.SansSerif,
                ),
            cursorBrush = SolidColor(colors.accent),
            decorationBox = { field ->
                Box(Modifier.padding(horizontal = 13.dp, vertical = 11.dp)) {
                    if (value.isEmpty()) AcText(placeholder, color = colors.faint)
                    field()
                }
            },
        )
    }
}

@Composable
internal fun AcSwitch(
    checked: Boolean,
    label: String,
    onChange: () -> Unit,
    enabled: Boolean = true,
) {
    val colors = LocalAndroColors.current
    val reduced = LocalAppearance.current.reducedMotion
    val x by animateFloatAsState(
        if (checked) 18f else 0f,
        spring(stiffness = 500f, dampingRatio = .72f),
        label = "switch",
    )
    Box(
        Modifier
            .width(48.dp)
            .height(44.dp)
            .semantics {
                contentDescription = label
                toggleableState =
                    ToggleableState(checked)
            }.clickable(enabled = enabled, role = Role.Switch, onClick = onChange),
        contentAlignment = Alignment.CenterStart,
    ) {
        Box(
            Modifier
                .size(
                    46.dp,
                    28.dp,
                ).clip(CircleShape)
                .background(if (checked) colors.accent else colors.line)
                .padding(3.dp),
        ) {
            Box(
                Modifier
                    .graphicsLayer {
                        translationX =
                            (
                                if (reduced) {
                                    if (checked) {
                                        18.dp.toPx()
                                    } else {
                                        0f
                                    }
                                } else {
                                    x.dp.toPx()
                                }
                            )
                    }.size(22.dp)
                    .clip(CircleShape)
                    .background(colors.solid),
            )
        }
    }
}

@Composable
internal fun AcPanel(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = LocalAndroColors.current
    Column(
        modifier
            .fillMaxWidth()
            .clip(
                RoundedCornerShape(26.dp),
            ).background(if (LocalAppearance.current.reducedTransparency) colors.solid else colors.glass)
            .border(1.dp, colors.edge, RoundedCornerShape(26.dp))
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        content = content,
    )
}

@Composable
internal fun AcSettingRow(
    title: String,
    detail: String = "",
    icon: String? = null,
    onClick: (() -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
) {
    val colors = LocalAndroColors.current
    Row(
        Modifier
            .fillMaxWidth()
            .then(
                if (onClick !=
                    null
                ) {
                    Modifier.clickable(role = Role.Button, onClick = onClick)
                } else {
                    Modifier
                },
            ).padding(vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        icon?.let {
            Box(
                Modifier.size(44.dp).clip(RoundedCornerShape(16.dp)).background(colors.accentWash),
                contentAlignment = Alignment.Center,
            ) {
                AcIcon(it, color = colors.accent)
            }
        }
        Column(Modifier.weight(1f)) {
            AcText(title, size = 13, weight = 600)
            if (detail.isNotEmpty()) AcText(detail, size = 11, color = colors.muted)
        }
        if (trailing !=
            null
        ) {
            trailing()
        } else if (onClick != null) {
            AcIcon("ChevronRight", size = 17.dp, color = colors.faint)
        }
    }
}

@Composable
internal fun AcPageHeader(
    title: String,
    description: String,
    back: (() -> Unit)? = null,
) {
    val colors = LocalAndroColors.current
    Column(Modifier.fillMaxWidth().padding(bottom = 26.dp)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 44.dp).padding(end = 48.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            back?.let {
                AcIconButton("ArrowLeft", "Back to Settings", it)
                Spacer(Modifier.width(12.dp))
            }
            AcText(title, Modifier.weight(1f).semantics { heading() }, size = 26, weight = 600, lineHeight = 1.25f)
        }
        if (description.isNotEmpty()) {
            AcText(
                description,
                Modifier.padding(top = 11.dp),
                size = 13,
                color = colors.muted,
            )
        }
    }
}

@Composable
internal fun AcEmptyState(
    icon: String,
    title: String,
    description: String,
) {
    val colors = LocalAndroColors.current
    Column(
        Modifier.fillMaxWidth().padding(vertical = 36.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            Modifier.size(44.dp).clip(RoundedCornerShape(16.dp)).background(colors.accentWash),
            contentAlignment = Alignment.Center,
        ) {
            AcIcon(icon, color = colors.accent)
        }
        AcText(title, weight = 600)
        AcText(description, color = colors.muted, size = 12)
    }
}

@Composable
internal fun AcSheet(
    title: String,
    onClose: () -> Unit,
    side: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = LocalAndroColors.current
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    LaunchedEffect(Unit) {
        focus.clearFocus(force = true)
        keyboard?.hide()
    }
    Dialog(
        onDismissRequest = onClose,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = true),
    ) {
        val window = (LocalView.current.parent as? DialogWindowProvider)?.window
        SideEffect { window?.setDimAmount(0f) }
        Box(
            Modifier
                .fillMaxSize()
                .background(colors.shade)
                .padding(12.dp),
            contentAlignment = if (side) Alignment.CenterStart else Alignment.BottomCenter,
        ) {
            Box(Modifier.fillMaxSize().pointerInput(onClose) { detectTapGestures { onClose() } })
            Column(
                Modifier
                    .widthIn(max = if (side) 380.dp else 620.dp)
                    .fillMaxWidth(if (side) .9f else 1f)
                    .then(if (side) Modifier.fillMaxHeight() else Modifier.heightIn(max = 760.dp))
                    .glass(
                        32.dp,
                        raised = true,
                    ).pointerInput(Unit) { detectTapGestures { } }
                    .padding(horizontal = 20.dp, vertical = 12.dp),
            ) {
                if (!side) {
                    Box(
                        Modifier
                            .align(
                                Alignment.CenterHorizontally,
                            ).size(32.dp, 4.dp)
                            .clip(CircleShape)
                            .background(colors.line),
                    )
                }
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    AcText(title, Modifier.weight(1f).semantics { heading() }, size = 19, weight = 650)
                    AcIconButton("X", "Close $title", onClose)
                }
                Column(
                    Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(top = 6.dp, bottom = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    content = content,
                )
            }
        }
    }
}
