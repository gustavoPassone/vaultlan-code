package com.vaultlan.app.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.vaultlan.app.R

internal val SpaceGroteskFamily = FontFamily(
    Font(R.font.space_grotesk_semibold, FontWeight.SemiBold),
    Font(R.font.space_grotesk_bold, FontWeight.Bold),
)

internal val PlusJakartaSansFamily = FontFamily(
    Font(R.font.plus_jakarta_sans_regular, FontWeight.Normal),
    Font(R.font.plus_jakarta_sans_medium, FontWeight.Medium),
    Font(R.font.plus_jakarta_sans_semibold, FontWeight.SemiBold),
)

internal val JetBrainsMonoFamily = FontFamily(
    Font(R.font.jetbrains_mono_regular, FontWeight.Normal),
    Font(R.font.jetbrains_mono_medium, FontWeight.Medium),
)

// Backwards-compatible alias used across technical readouts (latency, IP, port, PIN, 2FA/SAS, sizes)
internal val TechnicalFont: FontFamily = JetBrainsMonoFamily

internal val VaultMonoStyle = TextStyle(
    fontFamily = JetBrainsMonoFamily,
    fontWeight = FontWeight.Medium,
    fontSize = 13.sp,
    lineHeight = 18.sp,
    fontFeatureSettings = "tnum",
)

internal val VaultWordmarkStyle = TextStyle(
    fontFamily = SpaceGroteskFamily,
    fontWeight = FontWeight.Bold,
    fontSize = 18.sp,
    lineHeight = 22.sp,
    letterSpacing = (-0.03f).em,
)

private val defaultTypography = Typography()

private fun TextStyle.displayHeading(weight: FontWeight = FontWeight.SemiBold) = copy(
    fontFamily = SpaceGroteskFamily,
    fontWeight = weight,
    letterSpacing = (-0.03f).em,
)

private fun TextStyle.uiBody(weight: FontWeight = FontWeight.Normal) = copy(
    fontFamily = PlusJakartaSansFamily,
    fontWeight = weight,
)

internal val VaultLanTypography = Typography(
    displayLarge = defaultTypography.displayLarge.displayHeading(FontWeight.Bold),
    displayMedium = defaultTypography.displayMedium.displayHeading(FontWeight.Bold),
    displaySmall = defaultTypography.displaySmall.displayHeading(FontWeight.SemiBold),
    headlineLarge = defaultTypography.headlineLarge.displayHeading(FontWeight.Bold),
    headlineMedium = defaultTypography.headlineMedium.displayHeading(FontWeight.SemiBold),
    headlineSmall = defaultTypography.headlineSmall.displayHeading(FontWeight.SemiBold),
    titleLarge = defaultTypography.titleLarge.displayHeading(FontWeight.SemiBold),
    titleMedium = defaultTypography.titleMedium.uiBody(FontWeight.SemiBold),
    titleSmall = defaultTypography.titleSmall.uiBody(FontWeight.SemiBold),
    bodyLarge = defaultTypography.bodyLarge.uiBody(FontWeight.Normal),
    bodyMedium = defaultTypography.bodyMedium.uiBody(FontWeight.Normal),
    bodySmall = defaultTypography.bodySmall.uiBody(FontWeight.Normal),
    labelLarge = defaultTypography.labelLarge.uiBody(FontWeight.SemiBold),
    labelMedium = defaultTypography.labelMedium.uiBody(FontWeight.Medium),
    labelSmall = defaultTypography.labelSmall.uiBody(FontWeight.Medium),
)
