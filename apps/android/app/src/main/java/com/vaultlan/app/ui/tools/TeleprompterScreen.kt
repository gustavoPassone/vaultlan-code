package com.vaultlan.app.ui.tools

import android.view.HapticFeedbackConstants
import android.view.WindowManager
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.tools.TeleprompterData
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultBreadcrumbPath
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.theme.VaultMonoStyle
import kotlinx.coroutines.delay
import org.json.JSONObject

private val TeleprompterBg = Color(0xFF0E0F12)
private val TeleprompterSurface = Color(0xFF15171C)
private val TeleprompterBorder = Color(0x14FFFFFF)
private val TeleprompterAccent = Color(0xFFF97316)
private val TeleprompterText = Color(0xFFF4F4F6)
private val TeleprompterMuted = Color(0xFF9CA3AF)

@Composable
internal fun TeleprompterScreen(
    data: TeleprompterData?,
    connected: Boolean,
    inputEnabled: Boolean,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val toast = LocalVaultToast.current
    val view = LocalView.current

    var fontSizeSp by rememberSaveable(data?.fontSizeSp) { mutableIntStateOf(data?.fontSizeSp ?: 24) }
    var scrollSpeed by rememberSaveable(data?.autoScrollSpeed) { mutableIntStateOf(data?.autoScrollSpeed ?: 2) }
    var autoScroll by remember { mutableStateOf(false) }
    var stopwatchRunning by remember { mutableStateOf(false) }
    var elapsedSec by rememberSaveable { mutableIntStateOf(0) }
    val scrollState = rememberScrollState()

    LaunchedEffect(stopwatchRunning) {
        while (stopwatchRunning) {
            delay(1_000L)
            elapsedSec += 1
        }
    }

    LaunchedEffect(autoScroll, scrollSpeed) {
        while (autoScroll) {
            delay(32L)
            val pxPerTick = scrollSpeed * 1.45f
            val consumed = scrollState.scrollBy(pxPerTick)
            if (consumed == 0f && scrollState.value >= scrollState.maxValue && scrollState.maxValue > 0) {
                autoScroll = false
            }
        }
    }

    fun sendSlide(macroId: String, feedbackRes: Int, strong: Boolean = false) {
        if (!connected || !inputEnabled) {
            toast.warning(context.getString(R.string.phase3_enable_pc))
            return
        }
        view.performHapticFeedback(
            if (strong) HapticFeedbackConstants.LONG_PRESS else HapticFeedbackConstants.KEYBOARD_TAP,
        )
        ExchangePort.send(
            MessageType.INPUT_EVENT,
            JSONObject().put("kind", "MACRO").put("macroId", macroId),
        )
        toast.success(context.getString(feedbackRes))
    }

    Dialog(
        onDismissRequest = onClose,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
        ),
    ) {
        // Keep screen strictly awake while Teleprompter is open; release immediately on close.
        val dialogView = LocalView.current
        DisposableEffect(dialogView) {
            val window = (dialogView.parent as? DialogWindowProvider)?.window
            window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            onDispose {
                window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(TeleprompterBg)
                .statusBarsPadding()
                .navigationBarsPadding(),
        ) {
            // Compact Top Control Bar: Stopwatch + Font Size + Auto-Scroll + Close
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(TeleprompterSurface)
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    // Stopwatch readout + toggle + reset
                    val mins = elapsedSec / 60
                    val secs = elapsedSec % 60
                    Text(
                        text = "%02d:%02d".format(mins, secs),
                        style = VaultMonoStyle.copy(fontSize = 18.sp),
                        color = if (stopwatchRunning) TeleprompterAccent else TeleprompterText,
                    )
                    SmallPillButton(
                        label = stringResource(if (stopwatchRunning) R.string.phase3_pause else R.string.tools_tp_start),
                        active = stopwatchRunning,
                        onClick = { stopwatchRunning = !stopwatchRunning },
                    )
                    SmallPillButton(
                        label = stringResource(R.string.tools_tp_reset),
                        active = false,
                        onClick = {
                            stopwatchRunning = false
                            elapsedSec = 0
                        },
                    )
                    Box(Modifier.weight(1f))
                    VaultIconButton(
                        icon = R.drawable.ic_vault_close,
                        contentDescription = stringResource(R.string.ui_close),
                        onClick = onClose,
                        tint = TeleprompterText,
                        backgroundColor = TeleprompterBg,
                        size = 40.dp,
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    SmallPillButton(
                        label = "A-",
                        active = false,
                        onClick = { fontSizeSp = (fontSizeSp - 2).coerceAtLeast(18) },
                    )
                    SmallPillButton(
                        label = "A+",
                        active = false,
                        onClick = { fontSizeSp = (fontSizeSp + 2).coerceAtMost(36) },
                    )
                    SmallPillButton(
                        label = stringResource(
                            if (autoScroll) R.string.tools_tp_scroll_pause else R.string.tools_tp_scroll_play,
                        ),
                        active = autoScroll,
                        onClick = { autoScroll = !autoScroll },
                    )
                    SmallPillButton(
                        label = "${scrollSpeed}x",
                        active = false,
                        onClick = { scrollSpeed = if (scrollSpeed >= 5) 1 else scrollSpeed + 1 },
                    )
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(TeleprompterBorder),
            )

            // Script Reading Surface
            if (data == null || data.script.isBlank()) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .padding(20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    VaultCard(
                        elevated = true,
                        contentPadding = PaddingValues(18.dp),
                    ) {
                        Text(
                            text = stringResource(R.string.tools_tp_empty_title),
                            style = MaterialTheme.typography.titleMedium,
                            color = TeleprompterText,
                        )
                        Text(
                            text = stringResource(R.string.tools_tp_empty_body),
                            style = MaterialTheme.typography.bodySmall,
                            color = TeleprompterMuted,
                        )
                        VaultBreadcrumbPath(
                            prefix = stringResource(R.string.ui_path_prefix_pc),
                            segments = listOf(
                                stringResource(R.string.tools_tab_label),
                                stringResource(R.string.tools_teleprompter_title),
                            ),
                        )
                    }
                }
            } else {
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .verticalScroll(scrollState)
                        .padding(horizontal = 22.dp, vertical = 22.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    if (data.title.isNotBlank()) {
                        Text(
                            text = data.title,
                            style = MaterialTheme.typography.titleLarge,
                            color = TeleprompterAccent,
                        )
                    }
                    Text(
                        text = data.script,
                        style = MaterialTheme.typography.bodyLarge.copy(
                            fontSize = fontSizeSp.sp,
                            lineHeight = (fontSizeSp * 1.5f).sp,
                        ),
                        color = TeleprompterText,
                    )
                    Box(Modifier.height(120.dp))
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(TeleprompterBorder),
            )

            // Fixed Bottom Paired Slide Bar: [ <- Previous (35%) | Next slide -> (65% Vault Orange) ]
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(TeleprompterSurface)
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SlideFooterButton(
                    label = stringResource(R.string.shortcuts_slide_prev_short),
                    icon = R.drawable.ic_vault_arrow_back,
                    primary = false,
                    iconTrailing = false,
                    onClick = { sendSlide("SLIDE_PREV", R.string.ui_toast_macro_slide_prev) },
                    modifier = Modifier.weight(0.36f),
                )
                SlideFooterButton(
                    label = stringResource(R.string.shortcuts_slide_next_primary),
                    icon = R.drawable.ic_vault_arrow_right,
                    primary = true,
                    iconTrailing = true,
                    onClick = { sendSlide("SLIDE_NEXT", R.string.ui_toast_macro_slide_next, strong = true) },
                    modifier = Modifier.weight(0.64f),
                )
            }
        }
    }
}

@Composable
private fun SmallPillButton(
    label: String,
    active: Boolean,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .heightIn(min = 34.dp)
            .clip(RoundedCornerShape(8.dp))
            .background(if (active) Color(0x24F97316) else TeleprompterBg)
            .border(1.dp, if (active) Color(0x52F97316) else TeleprompterBorder, RoundedCornerShape(8.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = if (active) TeleprompterAccent else TeleprompterText,
            maxLines = 1,
        )
    }
}

@Composable
private fun SlideFooterButton(
    label: String,
    icon: Int,
    primary: Boolean,
    iconTrailing: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale = if (pressed) 0.97f else 1f
    val bg = if (primary) TeleprompterAccent else TeleprompterBg
    val fg = if (primary) Color(0xFF0E0F12) else TeleprompterText
    val shape = RoundedCornerShape(12.dp)

    Surface(
        modifier = modifier
            .scale(scale)
            .heightIn(min = 56.dp)
            .clip(shape)
            .clickable(interactionSource = interaction, indication = null, role = Role.Button, onClick = onClick),
        shape = shape,
        color = bg,
        border = if (primary) null else BorderStroke(1.dp, TeleprompterBorder),
        tonalElevation = 0.dp,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        ) {
            if (!iconTrailing) {
                Icon(painter = painterResource(icon), contentDescription = null, tint = fg, modifier = Modifier.size(18.dp))
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge.copy(fontSize = 14.sp),
                color = fg,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (iconTrailing) {
                Icon(painter = painterResource(icon), contentDescription = null, tint = fg, modifier = Modifier.size(18.dp))
            }
        }
    }
}
