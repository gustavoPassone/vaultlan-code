package com.vaultlan.app.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.vaultlan.app.R

private val DarkColors = darkColorScheme(
    primary = VaultEmerald,
    onPrimary = Obsidian,
    primaryContainer = VaultEmeraldSubtle.compositeOver(Surface),
    onPrimaryContainer = TextPrimary,
    secondary = TextSecondary,
    onSecondary = Obsidian,
    secondaryContainer = SurfaceActive,
    onSecondaryContainer = TextPrimary,
    background = Obsidian,
    onBackground = TextPrimary,
    surface = Surface,
    surfaceContainer = Surface,
    surfaceContainerLow = Surface,
    surfaceContainerHigh = SurfaceHover,
    surfaceContainerHighest = SurfaceActive,
    surfaceTint = VaultEmerald,
    onSurface = TextPrimary,
    onSurfaceVariant = TextSecondary,
    surfaceVariant = SurfaceHover,
    outline = BorderStrong,
    outlineVariant = BorderSubtle,
    error = StatusDanger,
)

private val VaultLanShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(16.dp),
)

@OptIn(ExperimentalTextApi::class)
private fun variableFont(resourceId: Int, vararg weights: FontWeight) = FontFamily(
    weights.map { weight ->
        Font(
            resId = resourceId,
            weight = weight,
            variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)),
        )
    },
)

private val headings = variableFont(R.font.plus_jakarta_sans, FontWeight.Bold)
private val body = variableFont(R.font.inter, FontWeight.Normal, FontWeight.Medium)
private val defaults = Typography()
private val VaultLanTypography = Typography(
    headlineLarge = defaults.headlineLarge.copy(
        fontFamily = headings,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.025f).em,
    ),
    titleLarge = defaults.titleLarge.copy(
        fontFamily = headings,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.025f).em,
    ),
    bodyLarge = defaults.bodyLarge.copy(fontFamily = body),
    labelMedium = defaults.labelMedium.copy(fontFamily = body),
)

@Composable
fun VaultLanTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DarkColors,
        shapes = VaultLanShapes,
        typography = VaultLanTypography,
        content = content,
    )
}
