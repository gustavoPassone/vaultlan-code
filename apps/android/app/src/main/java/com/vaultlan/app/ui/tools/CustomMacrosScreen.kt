package com.vaultlan.app.ui.tools

import android.view.HapticFeedbackConstants
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.tools.CustomMacroItem
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultBadge
import com.vaultlan.app.ui.components.VaultBadgeTone
import com.vaultlan.app.ui.components.VaultBreadcrumbPath
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultGroupedRow
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.theme.VaultMonoStyle
import com.vaultlan.app.ui.theme.VaultTheme
import org.json.JSONObject

@DrawableRes
internal fun customMacroIconRes(icon: String): Int = when (icon.lowercase()) {
    "record" -> R.drawable.ic_vault_record
    "mic" -> R.drawable.ic_phase_mic
    "camera" -> R.drawable.ic_vault_camera
    "terminal" -> R.drawable.ic_vault_terminal
    "music" -> R.drawable.ic_vault_music
    "folder" -> R.drawable.ic_vault_folder
    "keyboard" -> R.drawable.ic_vault_keyboard
    else -> R.drawable.ic_vault_spark
}

@Composable
internal fun CustomMacrosScreen(
    macros: List<CustomMacroItem>,
    connected: Boolean,
    inputEnabled: Boolean,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors

    Dialog(
        onDismissRequest = onClose,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
        ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(colors.canvas)
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 18.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultIconButton(
                    icon = R.drawable.ic_vault_arrow_back,
                    contentDescription = stringResource(R.string.ui_back),
                    onClick = onClose,
                    tint = colors.textPrimary,
                    backgroundColor = colors.surface,
                    size = 44.dp,
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.tools_macros_title),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = stringResource(R.string.tools_macros_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                if (macros.isEmpty()) {
                    VaultCard(
                        elevated = true,
                        contentPadding = PaddingValues(18.dp),
                    ) {
                        Text(
                            text = stringResource(R.string.tools_macros_empty_title),
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.textPrimary,
                        )
                        Text(
                            text = stringResource(R.string.tools_macros_empty_body),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                        VaultBreadcrumbPath(
                            prefix = stringResource(R.string.ui_path_prefix_pc),
                            segments = listOf(
                                stringResource(R.string.tools_tab_label),
                                stringResource(R.string.tools_macros_pc_path),
                            ),
                        )
                    }
                } else {
                    VaultGroupedList {
                        macros.forEachIndexed { idx, macro ->
                            if (idx > 0) VaultGroupedDivider(startIndent = 52.dp)
                            VaultGroupedRow(
                                onClick = {
                                    if (!connected || !inputEnabled) {
                                        toast.warning(context.getString(R.string.phase3_enable_pc))
                                        return@VaultGroupedRow
                                    }
                                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                                    val sent = ExchangePort.send(
                                        MessageType.CUSTOM_MACRO_EXEC,
                                        JSONObject().put("id", macro.id),
                                    )
                                    if (sent) {
                                        toast.success(context.getString(R.string.ui_toast_shortcut_sent, macro.label))
                                    } else {
                                        toast.error(context.getString(R.string.exchange_connect_first))
                                    }
                                },
                                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    Icon(
                                        painter = painterResource(customMacroIconRes(macro.icon)),
                                        contentDescription = null,
                                        tint = colors.accent,
                                        modifier = Modifier.size(20.dp),
                                    )
                                    Text(
                                        text = macro.label,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f),
                                    )
                                    VaultBadge(
                                        text = macro.comboLabel(),
                                        tone = VaultBadgeTone.Neutral,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
