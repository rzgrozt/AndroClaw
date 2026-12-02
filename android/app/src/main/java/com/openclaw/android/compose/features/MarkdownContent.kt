package com.openclaw.android.compose.features

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.ClickableText
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.openclaw.android.compose.design.AcButton
import com.openclaw.android.compose.design.AcText
import com.openclaw.android.compose.design.LocalAndroColors
import org.commonmark.ext.autolink.AutolinkExtension
import org.commonmark.ext.gfm.strikethrough.StrikethroughExtension
import org.commonmark.ext.gfm.tables.TableBlock
import org.commonmark.ext.gfm.tables.TableRow
import org.commonmark.ext.gfm.tables.TablesExtension
import org.commonmark.ext.task.list.items.TaskListItemsExtension
import org.commonmark.node.*
import org.commonmark.parser.Parser
import java.net.URI

internal fun externalMessageLink(value: String): String? =
    runCatching {
        val uri = URI(value)
        value.takeIf {
            uri.scheme.equals(
                "https",
                ignoreCase = true,
            ) &&
                !uri.host.isNullOrEmpty() &&
                uri.rawUserInfo == null
        }
    }.getOrNull()

private val markdownParser: Parser =
    Parser
        .builder()
        .extensions(
            listOf(
                TablesExtension.create(),
                StrikethroughExtension.create(),
                AutolinkExtension.create(),
                TaskListItemsExtension.create(),
            ),
        ).build()

private fun Node.children(): List<Node> = generateSequence(firstChild) { it.next }.toList()

@Composable
internal fun MarkdownContent(
    text: String,
    modifier: Modifier = Modifier,
) {
    val document = remember(text) { markdownParser.parse(text) }
    SelectionContainer(modifier) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { document.children().forEach { MarkdownBlock(it) } }
    }
}

@Composable
private fun MarkdownBlock(node: Node) {
    when (node) {
        is Paragraph -> MarkdownInline(node)
        is Heading -> MarkdownInline(node, heading = true)
        is FencedCodeBlock -> NativeCodeBlock(node.literal, node.info.substringBefore(' ').ifEmpty { "Code" })
        is IndentedCodeBlock -> NativeCodeBlock(node.literal, "Code")
        is BulletList, is OrderedList ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                node.children().forEachIndexed { index, item ->
                    Row {
                        AcText(
                            if (node is OrderedList) "${node.markerStartNumber + index}." else "•",
                            Modifier.width(22.dp),
                        )
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            item.children().forEach { MarkdownBlock(it) }
                        }
                    }
                }
            }
        is BlockQuote ->
            Column(Modifier.padding(start = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                node.children().forEach { MarkdownBlock(it) }
            }
        is ThematicBreak -> Spacer(Modifier.fillMaxWidth().height(1.dp).background(LocalAndroColors.current.line))
        is HtmlBlock -> AcText(node.literal)
        is TableBlock -> NativeTable(node)
        else -> node.children().forEach { MarkdownBlock(it) }
    }
}

@Composable
private fun MarkdownInline(
    node: Node,
    heading: Boolean = false,
) {
    val colors = LocalAndroColors.current
    val uriHandler = LocalUriHandler.current
    val annotated =
        remember(node, colors) {
            buildAnnotatedString {
                fun visit(item: Node) {
                    when (item) {
                        is Text -> append(item.literal)
                        is SoftLineBreak -> append(' ')
                        is HardLineBreak -> append('\n')
                        is Code -> {
                            pushStyle(SpanStyle(fontFamily = FontFamily.Monospace, background = colors.accentWash))
                            append(item.literal)
                            pop()
                        }
                        is HtmlInline -> append(item.literal)
                        is Image -> {
                            append("[Image: ")
                            item.children().forEach(::visit)
                            append(']')
                        }
                        is Link -> {
                            val allowed = externalMessageLink(item.destination)
                            if (allowed != null) {
                                pushStringAnnotation("url", allowed)
                                pushStyle(SpanStyle(color = colors.accent))
                                item.children().forEach(::visit)
                                append(" ↗")
                                pop()
                                pop()
                            } else {
                                item.children().forEach(::visit)
                            }
                        }
                        is StrongEmphasis -> {
                            pushStyle(SpanStyle(fontWeight = FontWeight.SemiBold))
                            item.children().forEach(::visit)
                            pop()
                        }
                        is Emphasis -> {
                            pushStyle(SpanStyle(fontStyle = FontStyle.Italic))
                            item.children().forEach(::visit)
                            pop()
                        }
                        else -> item.children().forEach(::visit)
                    }
                }
                node.children().forEach(::visit)
            }
        }
    ClickableText(
        annotated,
        style =
            TextStyle(
                color = colors.ink,
                fontFamily = FontFamily.SansSerif,
                fontSize = if (heading) 17.sp else 14.sp,
                lineHeight = if (heading) 25.5.sp else 25.2.sp,
                fontWeight = if (heading) FontWeight(650) else FontWeight.Normal,
            ),
        onClick = { offset ->
            annotated
                .getStringAnnotations(
                    "url",
                    offset,
                    offset,
                ).firstOrNull()
                ?.let { runCatching { uriHandler.openUri(it.item) } }
        },
    )
}

@Composable
private fun NativeCodeBlock(
    code: String,
    language: String,
) {
    val colors = LocalAndroColors.current
    val clipboard = LocalClipboardManager.current
    var expanded by remember(code) { mutableStateOf(false) }
    var copied by remember(code) { mutableStateOf(false) }
    val lines = code.trimEnd().lines().size
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(colors.field)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            AcText(language, size = 11, color = colors.muted)
            AcButton(
                if (copied) "Copied" else "Copy",
                {
                    if (code.length <=
                        100_000
                    ) {
                        clipboard.setText(AnnotatedString(code))
                        copied = true
                    }
                },
                icon = "Copy",
                enabled =
                    code.length <= 100_000,
            )
        }
        if (lines > 40 && !expanded) {
            AcButton("Show $lines lines", { expanded = true })
        } else {
            AcText(
                code.trimEnd(),
                Modifier.horizontalScroll(rememberScrollState()),
                size = 12,
                monospace = true,
                lineHeight = 1.7f,
            )
        }
    }
}

@Composable
private fun NativeTable(block: TableBlock) {
    val rows =
        block
            .children()
            .flatMap {
                if (it is TableRow) {
                    listOf(
                        it,
                    )
                } else {
                    it.children()
                }
            }.filterIsInstance<TableRow>()
    Column(Modifier.horizontalScroll(rememberScrollState())) {
        rows.forEach { row ->
            Row {
                row.children().forEach { cell -> Column(Modifier.width(150.dp).padding(8.dp)) { MarkdownInline(cell) } }
            }
            Spacer(Modifier.fillMaxWidth().height(1.dp).background(LocalAndroColors.current.line))
        }
    }
}
