package com.openclaw.android.compose.design

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import dev.chrisbanes.haze.HazeState
import dev.chrisbanes.haze.HazeStyle
import dev.chrisbanes.haze.HazeTint
import dev.chrisbanes.haze.hazeEffect
import dev.chrisbanes.haze.hazeSource
import dev.chrisbanes.haze.rememberHazeState

@Immutable
internal data class Appearance(
    val theme: String = "system",
    val reducedMotion: Boolean = false,
    val reducedTransparency: Boolean = false,
)

@Immutable
internal class AndroColors(
    dark: Boolean,
) {
    private val tokens = if (dark) ReferenceDesign.dark else ReferenceDesign.light

    fun token(name: String): Color = parseCssColor(checkNotNull(tokens[name]) { "Unknown design color $name" })

    val canvas = token("canvas")
    val ink = token("ink")
    val muted = token("muted")
    val faint = token("faint")
    val accent = token("accent")
    val accentText = token("accent-text")
    val accentWash = token("accent-wash")
    val line = token("line")
    val glass = token("glass-fill")
    val raised = token("glass-raised")
    val edge = token("glass-edge")
    val solid = token("surface-solid")
    val field = token("field-fill")
    val danger = token("danger")
    val dangerWash = token("danger-wash")
    val shade = token("shade")
}

internal fun parseCssColor(value: String): Color {
    if (value.startsWith("#")) return Color(0xff000000L or value.drop(1).toLong(16))
    val components = Regex("[\\d.]+").findAll(value).map { it.value.toFloat() }.toList()
    require(components.size in 3..4)
    return Color(
        components[0] / 255f,
        components[1] / 255f,
        components[2] / 255f,
        components.getOrNull(3)?.div(100f) ?: 1f,
    )
}

internal val LocalAndroColors = compositionLocalOf { AndroColors(false) }
internal val LocalAppearance = compositionLocalOf { Appearance() }
internal val LocalGlassSource = compositionLocalOf<HazeState> { error("AndroTheme is missing") }

@Composable
internal fun AndroTheme(
    appearance: Appearance,
    content: @Composable BoxScope.() -> Unit,
) {
    val dark = appearance.theme == "dark" || appearance.theme == "system" && isSystemInDarkTheme()
    val colors = remember(dark) { AndroColors(dark) }
    // Older Android versions must use the actual blur path, not Haze's default scrim fallback.
    val haze = rememberHazeState(blurEnabled = !appearance.reducedTransparency)
    CompositionLocalProvider(
        LocalAndroColors provides colors,
        LocalAppearance provides appearance,
        LocalGlassSource provides haze,
    ) {
        Box(Modifier.fillMaxSize().background(colors.canvas)) {
            AmbientBackground(Modifier.fillMaxSize().hazeSource(haze))
            content()
        }
    }
}

@Composable
internal fun AmbientBackground(modifier: Modifier = Modifier) {
    val colors = LocalAndroColors.current
    val opacity = if (LocalAppearance.current.reducedTransparency) .25f else 1f
    Canvas(modifier.graphicsLayer { alpha = opacity }) {
        fun ellipse(
            x: Float,
            y: Float,
            rx: Float,
            ry: Float,
            color: Color,
            end: Float,
        ) {
            val center = Offset(size.width * x, size.height * y)
            scale(1f, ry / rx, center) {
                drawCircle(
                    brush = Brush.radialGradient(0f to color, end to Color.Transparent, center = center, radius = rx),
                    radius = rx,
                    center = center,
                )
            }
        }
        ellipse(.4f, 1.1f, size.width * .9f, size.height * .55f, colors.token("ambient-c"), .8f)
        ellipse(1.1f, .25f, size.width * .7f, size.height * .5f, colors.token("ambient-b"), .8f)
        ellipse(0f, 0f, size.width * .95f, size.height * .52f, colors.token("ambient-a"), .78f)
    }
}

@Composable
internal fun Modifier.glass(
    radius: Dp = 26.dp,
    raised: Boolean = false,
): Modifier {
    val colors = LocalAndroColors.current
    val reduced = LocalAppearance.current.reducedTransparency
    val haze = LocalGlassSource.current
    val shape = RoundedCornerShape(radius)
    val fill =
        if (reduced) {
            colors.solid
        } else if (raised) {
            colors.raised
        } else {
            colors.glass
        }
    val material =
        if (reduced) {
            Modifier.background(fill)
        } else {
            Modifier.hazeEffect(haze) {
                blurEnabled = true
                style =
                    HazeStyle(
                        backgroundColor = colors.canvas,
                        tints = listOf(HazeTint(fill)),
                        blurRadius = 20.dp,
                        noiseFactor = 0f,
                    )
            }
        }
    return clip(shape).then(material).border(1.dp, colors.edge, shape).drawWithContent {
        drawContent()
        drawLine(
            colors.edge,
            Offset(radius.toPx(), 1.dp.toPx()),
            Offset(size.width - radius.toPx(), 1.dp.toPx()),
            1.dp.toPx(),
        )
    }
}
