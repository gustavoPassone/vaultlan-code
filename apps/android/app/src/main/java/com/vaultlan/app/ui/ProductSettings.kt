package com.vaultlan.app.ui

import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.os.LocaleListCompat
import com.vaultlan.app.R
import com.vaultlan.app.ui.components.VaultAlertDialog
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultEaseOut
import com.vaultlan.app.ui.components.VaultSectionHeader
import com.vaultlan.app.ui.theme.VaultTheme

internal enum class ProductTheme(val label: Int) {
    System(R.string.phase4_system),
    Dark(R.string.phase4_dark),
    Light(R.string.phase4_light),
    ;

    companion object {
        fun read(raw: String?) = entries.firstOrNull { it.name == raw } ?: Dark
    }
}

private val languages = listOf(
    "" to R.string.phase4_system,
    "pt-BR" to R.string.phase4_language_pt,
    "en" to R.string.phase4_language_en,
    "es" to R.string.phase4_language_es,
)

@Composable
internal fun ProductSettings(
    theme: ProductTheme,
    onTheme: (ProductTheme) -> Unit,
    notify: Boolean,
    onNotify: (Boolean) -> Unit,
) {
    val colors = VaultTheme.colors
    val active = AppCompatDelegate.getApplicationLocales()[0]?.toLanguageTag().orEmpty()
    val currentLanguage = languages.firstOrNull { it.first.equals(active, true) } ?: languages.first()
    var showLanguagePicker by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.phase4_general))
        VaultCard {
            // Segmented Theme Picker
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = stringResource(R.string.phase4_theme),
                    style = MaterialTheme.typography.labelLarge,
                    color = colors.textPrimary,
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(colors.canvas, RoundedCornerShape(10.dp))
                        .border(1.dp, colors.border, RoundedCornerShape(10.dp))
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    ProductTheme.entries.forEach { option ->
                        val selected = option == theme
                        val bg by animateColorAsState(
                            targetValue = if (selected) colors.accentSubtle else Color.Transparent,
                            animationSpec = tween(150, easing = VaultEaseOut),
                            label = "theme_seg_bg",
                        )
                        val borderColor by animateColorAsState(
                            targetValue = if (selected) colors.accentBorder else Color.Transparent,
                            animationSpec = tween(150, easing = VaultEaseOut),
                            label = "theme_seg_border",
                        )
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 38.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(bg)
                                .border(1.dp, borderColor, RoundedCornerShape(8.dp))
                                .clickable(role = Role.RadioButton) { onTheme(option) }
                                .padding(horizontal = 8.dp, vertical = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = stringResource(option.label),
                                style = MaterialTheme.typography.labelMedium.copy(
                                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                ),
                                color = if (selected) colors.accentText else colors.textSecondary,
                                textAlign = TextAlign.Center,
                            )
                        }
                    }
                }
            }

            // Language Selector Row
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = stringResource(R.string.phase4_language),
                    style = MaterialTheme.typography.labelLarge,
                    color = colors.textPrimary,
                )
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 46.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(role = Role.Button) { showLanguagePicker = true },
                    shape = RoundedCornerShape(10.dp),
                    color = colors.canvas,
                    border = BorderStroke(1.dp, colors.borderStrong),
                    tonalElevation = 0.dp,
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 11.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = stringResource(currentLanguage.second),
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                            color = colors.textPrimary,
                        )
                        Icon(
                            painter = painterResource(R.drawable.ic_phase4_chevron),
                            contentDescription = null,
                            tint = colors.textSecondary,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
            }

            ToggleRow(stringResource(R.string.phase4_notify), notify, onNotify)
        }
    }

    if (showLanguagePicker) {
        VaultAlertDialog(
            title = stringResource(R.string.phase4_language),
            icon = R.drawable.ic_settings,
            onDismissRequest = { showLanguagePicker = false },
            body = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    languages.forEach { option ->
                        val selected = option.first == currentLanguage.first
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable(role = Role.RadioButton) {
                                    showLanguagePicker = false
                                    AppCompatDelegate.setApplicationLocales(
                                        LocaleListCompat.forLanguageTags(option.first),
                                    )
                                },
                            shape = RoundedCornerShape(10.dp),
                            color = if (selected) colors.accentSubtle else colors.canvas,
                            border = BorderStroke(1.dp, if (selected) colors.accentBorder else colors.border),
                            tonalElevation = 0.dp,
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = stringResource(option.second),
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                    ),
                                    color = if (selected) colors.textPrimary else colors.textSecondary,
                                )
                                if (selected) {
                                    Icon(
                                        painter = painterResource(R.drawable.ic_vault_check),
                                        contentDescription = null,
                                        tint = colors.accent,
                                        modifier = Modifier.size(16.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            },
            actions = {
                VaultButton(
                    text = stringResource(R.string.lan_cancel),
                    onClick = { showLanguagePicker = false },
                    variant = VaultButtonVariant.Secondary,
                    compact = true,
                )
            },
        )
    }
}
