package com.vaultlan.app.ui.tools

import android.view.HapticFeedbackConstants
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.vaultlan.app.R
import com.vaultlan.app.network.LanPhase
import com.vaultlan.app.network.LanView
import com.vaultlan.app.ui.components.VaultBadge
import com.vaultlan.app.ui.components.VaultBadgeTone
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultGroupedRow
import com.vaultlan.app.ui.components.VaultSectionHeader
import com.vaultlan.app.ui.theme.VaultTheme

internal enum class SpecialistTool {
    Scanner,
    Barcode,
    Voice,
    Teleprompter,
    PcMonitor,
    CustomMacros,
}

@Composable
internal fun SpecialistToolsHub(
    state: LanView,
    onOpenTool: (SpecialistTool) -> Unit,
) {
    val colors = VaultTheme.colors
    val view = LocalView.current

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.tools_hub_section))
        VaultGroupedList {
            ToolMenuRow(
                icon = R.drawable.ic_vault_scan,
                title = R.string.tools_scanner_title,
                subtitle = R.string.tools_scanner_subtitle,
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onOpenTool(SpecialistTool.Scanner)
                },
            )
            VaultGroupedDivider(startIndent = 52.dp)
            ToolMenuRow(
                icon = R.drawable.ic_vault_barcode,
                title = R.string.tools_barcode_title,
                subtitle = R.string.tools_barcode_subtitle,
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onOpenTool(SpecialistTool.Barcode)
                },
            )
            VaultGroupedDivider(startIndent = 52.dp)
            ToolMenuRow(
                icon = R.drawable.ic_phase_mic,
                title = R.string.tools_voice_title,
                subtitle = R.string.tools_voice_subtitle,
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onOpenTool(SpecialistTool.Voice)
                },
            )
            VaultGroupedDivider(startIndent = 52.dp)
            ToolMenuRow(
                icon = R.drawable.ic_vault_scroll_text,
                title = R.string.tools_teleprompter_title,
                subtitle = R.string.tools_teleprompter_subtitle,
                badge = if (state.teleprompter?.script?.isNotBlank() == true) {
                    stringResource(R.string.tools_tp_ready_badge)
                } else {
                    null
                },
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onOpenTool(SpecialistTool.Teleprompter)
                },
            )
            VaultGroupedDivider(startIndent = 52.dp)
            ToolMenuRow(
                icon = R.drawable.ic_vault_cpu,
                title = R.string.tools_monitor_title,
                subtitle = R.string.tools_monitor_subtitle,
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onOpenTool(SpecialistTool.PcMonitor)
                },
            )
            VaultGroupedDivider(startIndent = 52.dp)
            ToolMenuRow(
                icon = R.drawable.ic_vault_spark,
                title = R.string.tools_macros_title,
                subtitle = R.string.tools_macros_subtitle,
                badge = if (state.customMacros.isNotEmpty()) state.customMacros.size.toString() else null,
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onOpenTool(SpecialistTool.CustomMacros)
                },
            )
        }
    }
}

@Composable
internal fun SpecialistToolModalHost(
    activeTool: SpecialistTool?,
    scanInitialMode: String,
    scanInitialCopy: Boolean,
    state: LanView,
    onClose: () -> Unit,
) {
    val connected = state.phase == LanPhase.CONNECTED
    when (activeTool) {
        SpecialistTool.Scanner -> ScannerToolScreen(
            initialMode = scanInitialMode,
            initialCopyToClipboard = scanInitialCopy,
            connected = connected,
            onClose = onClose,
        )
        SpecialistTool.Barcode -> BarcodeToolScreen(
            connected = connected,
            onClose = onClose,
        )
        SpecialistTool.Voice -> VoiceDictationScreen(
            connected = connected,
            inputEnabled = state.inputEnabled,
            onClose = onClose,
        )
        SpecialistTool.Teleprompter -> TeleprompterScreen(
            data = state.teleprompter,
            connected = connected,
            inputEnabled = state.inputEnabled,
            onClose = onClose,
        )
        SpecialistTool.PcMonitor -> PcMonitorScreen(
            connected = connected,
            latest = state.systemStats,
            history = state.systemStatsHistory,
            onClose = onClose,
        )
        SpecialistTool.CustomMacros -> CustomMacrosScreen(
            macros = state.customMacros,
            connected = connected,
            inputEnabled = state.inputEnabled,
            onClose = onClose,
        )
        null -> Unit
    }
}

@Composable
private fun ToolMenuRow(
    @DrawableRes icon: Int,
    @StringRes title: Int,
    @StringRes subtitle: Int,
    badge: String? = null,
    onClick: () -> Unit,
) {
    val colors = VaultTheme.colors
    VaultGroupedRow(
        onClick = onClick,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = colors.accent,
                modifier = Modifier.size(20.dp),
            )
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = stringResource(title),
                    style = MaterialTheme.typography.titleSmall,
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = stringResource(subtitle),
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (badge != null) {
                VaultBadge(text = badge, tone = VaultBadgeTone.Accent)
            }
            Icon(
                painter = painterResource(R.drawable.ic_vault_chevron_right),
                contentDescription = null,
                tint = colors.textMuted,
                modifier = Modifier.size(16.dp),
            )
        }
    }
}
