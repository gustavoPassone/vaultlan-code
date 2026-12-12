package com.vaultlan.app.ui

import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.os.LocaleListCompat
import com.vaultlan.app.R
import com.vaultlan.app.ui.components.VaultAlertDialog
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultEaseOut
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultGroupedRow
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
        VaultSectionHeader(title = stringResource(R.string.ui_section_appearance_language))
        VaultGroupedList {
            // Row 1: Segmented Theme Picker
            VaultGroupedRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
            ) {
                Text(
                    text = stringResource(R.string.phase4_theme),
                    style = MaterialTheme.typography.titleSmall,
                    color = colors.textPrimary,
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (colors.isDark) colors.canvas else colors.elevated)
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
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }

            VaultGroupedDivider(startIndent = 16.dp)

            // Row 2: Native Clickable Language Row
            VaultGroupedRow(
                onClick = { showLanguagePicker = true },
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = stringResource(R.string.phase4_language),
                        style = MaterialTheme.typography.titleSmall,
                        color = colors.textPrimary,
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        text = stringResource(currentLanguage.second),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Icon(
                        painter = painterResource(R.drawable.ic_vault_chevron_right),
                        contentDescription = null,
                        tint = colors.textMuted,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }

            VaultGroupedDivider(startIndent = 16.dp)

            // Row 3: Blog Notifications Toggle
            VaultGroupedRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp),
            ) {
                ToggleRow(stringResource(R.string.phase4_notify), notify, onNotify)
            }
        }
    }

    if (showLanguagePicker) {
        VaultAlertDialog(
            title = stringResource(R.string.phase4_language),
            icon = R.drawable.ic_settings,
            onDismissRequest = { showLanguagePicker = false },
            body = {
                VaultGroupedList {
                    languages.forEachIndexed { idx, option ->
                        val selected = option.first == currentLanguage.first
                        if (idx > 0) {
                            VaultGroupedDivider(startIndent = 16.dp)
                        }
                        VaultGroupedRow(
                            onClick = {
                                showLanguagePicker = false
                                AppCompatDelegate.setApplicationLocales(
                                    LocaleListCompat.forLanguageTags(option.first),
                                )
                            },
                            role = Role.RadioButton,
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 13.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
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
