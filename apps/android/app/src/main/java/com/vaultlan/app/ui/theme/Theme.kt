package com.vaultlan.app.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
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
    error = androidx.compose.ui.graphics.Color(0xFFF87171),
    onError = Obsidian,
)

private val LightColors = lightColorScheme(
    primary = VaultEmerald,
    onPrimary = Obsidian,
    primaryContainer = VaultEmeraldSubtle.compositeOver(LightSurface),
    onPrimaryContainer = LightText,
    secondary = LightTextSecondary,
    onSecondary = LightSurface,
    secondaryContainer = LightSurfaceHover,
    onSecondaryContainer = LightText,
    background = LightCanvas,
    onBackground = LightText,
    surface = LightSurface,
    surfaceContainer = LightSurface,
    surfaceContainerLow = LightSurface,
    surfaceContainerHigh = LightSurfaceHover,
    surfaceContainerHighest = LightSurfaceHover,
    surfaceTint = VaultEmerald,
    onSurface = LightText,
    onSurfaceVariant = LightTextSecondary,
    surfaceVariant = LightSurfaceHover,
    outline = LightBorderStrong,
    outlineVariant = LightBorder,
    error = androidx.compose.ui.graphics.Color(0xFFB91C1C),
    onError = LightSurface,
)

@Composable
internal fun readableAccent() = if (MaterialTheme.colorScheme.background == LightCanvas) {
    androidx.compose.ui.graphics.Color(0xFF047857)
} else VaultEmerald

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

private val headings = variableFont(R.font.plus_jakarta_sans, FontWeight.SemiBold, FontWeight.Bold)
private val body = variableFont(R.font.inter, FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold)
internal val TechnicalFont = FontFamily(Font(R.font.jetbrains_mono))
private val defaults = Typography()
private fun androidx.compose.ui.text.TextStyle.heading() = copy(
    fontFamily = headings,
    fontWeight = FontWeight.SemiBold,
    letterSpacing = (-0.025f).em,
)
private val VaultLanTypography = Typography(
    displayLarge = defaults.displayLarge.heading(),
    displayMedium = defaults.displayMedium.heading(),
    displaySmall = defaults.displaySmall.heading(),
    headlineLarge = defaults.headlineLarge.heading(),
    headlineMedium = defaults.headlineMedium.heading(),
    headlineSmall = defaults.headlineSmall.heading(),
    titleLarge = defaults.titleLarge.heading(),
    titleMedium = defaults.titleMedium.heading(),
    titleSmall = defaults.titleSmall.heading(),
    bodyLarge = defaults.bodyLarge.copy(fontFamily = body),
    bodyMedium = defaults.bodyMedium.copy(fontFamily = body),
    bodySmall = defaults.bodySmall.copy(fontFamily = body),
    labelLarge = defaults.labelLarge.copy(fontFamily = body),
    labelMedium = defaults.labelMedium.copy(fontFamily = body),
    labelSmall = defaults.labelSmall.copy(fontFamily = body),
)

@Composable
fun VaultLanTheme(dark: Boolean, content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (dark) DarkColors else LightColors,
        shapes = VaultLanShapes,
        typography = VaultLanTypography,
        content = content,
    )
}
