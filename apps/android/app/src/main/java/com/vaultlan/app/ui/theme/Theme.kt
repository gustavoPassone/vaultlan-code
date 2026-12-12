package com.vaultlan.app.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.unit.dp

@Immutable
internal data class VaultPalette(
    val isDark: Boolean,
    val canvas: Color,
    val surface: Color,
    val elevated: Color,
    val surfaceActive: Color,
    val bottomBar: Color,
    val border: Color,
    val borderStrong: Color,
    val divider: Color,
    val topSpecular: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val accent: Color,
    val accentHover: Color,
    val accentSubtle: Color,
    val accentBorder: Color,
    val onAccent: Color,
    val accentText: Color,
    val connected: Color,
    val connectedText: Color,
    val connectedSubtle: Color,
    val connectedBorder: Color,
    val warning: Color,
    val warningSubtle: Color,
    val warningBorder: Color,
    val error: Color,
    val errorSubtle: Color,
    val errorBorder: Color,
)

private val DarkVaultPalette = VaultPalette(
    isDark = true,
    canvas = GraphiteCanvas,
    surface = GraphiteSurface,
    elevated = GraphiteElevated,
    surfaceActive = GraphiteActive,
    bottomBar = GraphiteBottomBar,
    border = BorderSubtle,
    borderStrong = BorderStrong,
    divider = DividerSubtleDark,
    topSpecular = TopSpecularDark,
    textPrimary = TextPrimary,
    textSecondary = TextSecondary,
    textMuted = TextMuted,
    accent = VaultOrange,
    accentHover = VaultOrangeHover,
    accentSubtle = VaultOrangeSubtle,
    accentBorder = VaultOrangeBorder,
    onAccent = GraphiteCanvas,
    accentText = VaultOrangeHover,
    connected = StatusConnected,
    connectedText = StatusConnectedTextDark,
    connectedSubtle = StatusConnected.copy(alpha = 0.11f),
    connectedBorder = StatusConnected.copy(alpha = 0.22f),
    warning = StatusWarning,
    warningSubtle = StatusWarning.copy(alpha = 0.14f),
    warningBorder = StatusWarning.copy(alpha = 0.30f),
    error = StatusDanger,
    errorSubtle = StatusDanger.copy(alpha = 0.12f),
    errorBorder = StatusDanger.copy(alpha = 0.30f),
)

private val LightVaultPalette = VaultPalette(
    isDark = false,
    canvas = LightCanvas,
    surface = LightSurface,
    elevated = LightElevated,
    surfaceActive = LightActive,
    bottomBar = LightSurface,
    border = LightBorder,
    borderStrong = LightBorderStrong,
    divider = DividerSubtleLight,
    topSpecular = Color.White.copy(alpha = 0.9f),
    textPrimary = LightText,
    textSecondary = LightTextSecondary,
    textMuted = LightTextMuted,
    accent = VaultOrangeLight,
    accentHover = VaultOrangeLightHover,
    accentSubtle = VaultOrangeLightSubtle,
    accentBorder = VaultOrangeLightBorder,
    onAccent = Color.White,
    accentText = VaultOrangeLightHover,
    connected = StatusConnected,
    connectedText = StatusConnectedLight,
    connectedSubtle = StatusConnected.copy(alpha = 0.10f),
    connectedBorder = StatusConnected.copy(alpha = 0.22f),
    warning = StatusWarningLight,
    warningSubtle = StatusWarning.copy(alpha = 0.12f),
    warningBorder = StatusWarning.copy(alpha = 0.28f),
    error = StatusDangerLight,
    errorSubtle = StatusDanger.copy(alpha = 0.10f),
    errorBorder = StatusDanger.copy(alpha = 0.28f),
)

internal val LocalVaultColors = staticCompositionLocalOf { DarkVaultPalette }

internal object VaultTheme {
    val colors: VaultPalette
        @Composable
        @ReadOnlyComposable
        get() = LocalVaultColors.current
}

private val DarkColors = darkColorScheme(
    primary = VaultOrange,
    onPrimary = GraphiteCanvas,
    primaryContainer = VaultOrangeSubtle.compositeOver(GraphiteSurface),
    onPrimaryContainer = TextPrimary,
    secondary = TextSecondary,
    onSecondary = GraphiteCanvas,
    secondaryContainer = GraphiteActive,
    onSecondaryContainer = TextPrimary,
    background = GraphiteCanvas,
    onBackground = TextPrimary,
    surface = GraphiteSurface,
    surfaceContainer = GraphiteSurface,
    surfaceContainerLow = GraphiteSurface,
    surfaceContainerHigh = GraphiteElevated,
    surfaceContainerHighest = GraphiteActive,
    surfaceTint = Color.Transparent,
    onSurface = TextPrimary,
    onSurfaceVariant = TextSecondary,
    surfaceVariant = GraphiteElevated,
    outline = BorderStrong,
    outlineVariant = BorderSubtle,
    error = StatusDanger,
    onError = Color.White,
)

private val LightColors = lightColorScheme(
    primary = VaultOrangeLight,
    onPrimary = Color.White,
    primaryContainer = VaultOrangeLightSubtle.compositeOver(LightSurface),
    onPrimaryContainer = LightText,
    secondary = LightTextSecondary,
    onSecondary = LightSurface,
    secondaryContainer = LightElevated,
    onSecondaryContainer = LightText,
    background = LightCanvas,
    onBackground = LightText,
    surface = LightSurface,
    surfaceContainer = LightSurface,
    surfaceContainerLow = LightSurface,
    surfaceContainerHigh = LightElevated,
    surfaceContainerHighest = LightActive,
    surfaceTint = Color.Transparent,
    onSurface = LightText,
    onSurfaceVariant = LightTextSecondary,
    surfaceVariant = LightElevated,
    outline = LightBorderStrong,
    outlineVariant = LightBorder,
    error = StatusDangerLight,
    onError = LightSurface,
)

@Composable
internal fun readableAccent() = VaultTheme.colors.accentText

private val VaultLanShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(16.dp),
)

@Composable
fun VaultLanTheme(dark: Boolean, content: @Composable () -> Unit) {
    val palette = if (dark) DarkVaultPalette else LightVaultPalette
    CompositionLocalProvider(LocalVaultColors provides palette) {
        MaterialTheme(
            colorScheme = if (dark) DarkColors else LightColors,
            shapes = VaultLanShapes,
            typography = VaultLanTypography,
            content = content,
        )
    }
}
