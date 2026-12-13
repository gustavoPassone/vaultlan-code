package com.vaultlan.app.ui

import android.Manifest
import android.os.SystemClock
import android.text.format.Formatter
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.vaultlan.app.R
import com.vaultlan.app.network.ActiveWindowCategory
import com.vaultlan.app.network.AndroidClipboard
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.network.LanPhase
import com.vaultlan.app.network.LanView
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.network.PcMedia
import com.vaultlan.app.network.TextTransfer
import com.vaultlan.app.transfer.TransferNotifications
import com.vaultlan.app.transfer.TransferRow
import com.vaultlan.app.transfer.TransferRules
import com.vaultlan.app.transfer.TransferStage
import com.vaultlan.app.transfer.TransferStorage
import com.vaultlan.app.transferMessage
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultActionTile
import com.vaultlan.app.ui.components.VaultAlertDialog
import com.vaultlan.app.ui.components.VaultBadge
import com.vaultlan.app.ui.components.VaultBadgeTone
import com.vaultlan.app.ui.components.VaultBreadcrumbPath
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultEaseOut
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultGroupedRow
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.components.VaultProgressBar
import com.vaultlan.app.ui.components.VaultSectionHeader
import com.vaultlan.app.ui.components.VaultStatusDot
import com.vaultlan.app.ui.components.VaultSwitch
import com.vaultlan.app.ui.components.VaultTextFieldValue
import com.vaultlan.app.ui.components.VaultVolumeSlider
import com.vaultlan.app.ui.connection.ConnectionViewModel
import com.vaultlan.app.ui.theme.VaultMonoStyle
import com.vaultlan.app.ui.theme.VaultTheme
import org.json.JSONObject
import kotlin.math.roundToInt

@Composable
internal fun ConnectedDashboardSections(model: ConnectionViewModel, state: LanView) {
    val rows by model.transfers.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors

    var publicDownloads by remember { mutableStateOf(TransferStorage.canPublishDownloads(context)) }
    val storagePermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        publicDownloads = TransferStorage.canPublishDownloads(context)
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        publicDownloads = TransferStorage.canPublishDownloads(context)
    }

    var trackpad by rememberSaveable { mutableStateOf(false) }
    var showRemoteGuide by rememberSaveable { mutableStateOf(false) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) {
            if (ExchangePort.sendFiles(uris)) {
                toast.success(context.getString(R.string.ui_toast_files_queued))
            } else {
                toast.error(context.getString(R.string.phase3_file_error))
            }
        }
    }

    val seenStages = remember { mutableStateMapOf<java.util.UUID, TransferStage>() }
    LaunchedEffect(rows) {
        rows.forEach { row ->
            val previous = seenStages[row.id]
            if (previous != null && previous != row.stage) {
                when (row.stage) {
                    TransferStage.COMPLETE -> toast.success(
                        context.getString(R.string.ui_toast_transfer_complete, row.name),
                    )
                    TransferStage.FAILED -> toast.error(
                        context.getString(R.string.ui_toast_transfer_failed, row.name),
                    )
                    else -> Unit
                }
            }
            seenStages[row.id] = row.stage
        }
    }

    if (state.phase == LanPhase.CONNECTED) {
        val transferSupported = "transfer" in state.features
        val inputSupported = "input" in state.features
        val mediaSupported = "media" in state.features

        // Section 2: Balanced Quick Actions (Grid 2x2 — uniform neutral surface, orange icon, press highlight only)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            VaultSectionHeader(title = stringResource(R.string.ui_section_quick_actions))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultActionTile(
                    label = stringResource(R.string.ui_quick_send_file),
                    icon = R.drawable.ic_phase4_file,
                    enabled = transferSupported,
                    onClick = {
                        if (runCatching { picker.launch(arrayOf("*/*")) }.isFailure) {
                            toast.error(context.getString(R.string.phase3_file_error))
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
                VaultActionTile(
                    label = stringResource(R.string.ui_quick_send_clip),
                    icon = R.drawable.ic_vault_clipboard,
                    onClick = {
                        val result = AndroidClipboard.sendCopied(context)
                        val msg = context.getString(transferMessage(result))
                        when (result) {
                            TextTransfer.SENT -> toast.success(msg)
                            TextTransfer.UNAVAILABLE, TextTransfer.SENSITIVE -> toast.warning(msg)
                            else -> toast.error(msg)
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultActionTile(
                    label = stringResource(R.string.ui_quick_trackpad),
                    icon = R.drawable.ic_vault_trackpad,
                    subtitle = if (inputSupported && !state.inputEnabled) {
                        stringResource(R.string.ui_quick_locked_hint)
                    } else {
                        null
                    },
                    enabled = inputSupported,
                    onClick = {
                        if (state.inputEnabled) {
                            showRemoteGuide = false
                            trackpad = true
                        } else {
                            showRemoteGuide = true
                            toast.warning(context.getString(R.string.phase3_enable_pc))
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
                VaultActionTile(
                    label = stringResource(
                        if (state.ringing) R.string.ui_quick_stop_alarm else R.string.ui_quick_lock_pc,
                    ),
                    icon = if (state.ringing) R.drawable.ic_vault_bell else R.drawable.ic_phase_lock,
                    subtitle = if (!state.ringing && inputSupported && !state.inputEnabled) {
                        stringResource(R.string.ui_quick_locked_hint)
                    } else {
                        null
                    },
                    warningTone = state.ringing,
                    enabled = state.ringing || inputSupported,
                    onClick = {
                        if (state.ringing) {
                            model.stopAlarm()
                            toast.info(context.getString(R.string.ui_toast_alarm_stopped))
                        } else if (state.inputEnabled) {
                            showRemoteGuide = false
                            input("MACRO", JSONObject().put("macroId", "LOCK_PC"))
                            toast.success(context.getString(R.string.ui_toast_macro_lock))
                        } else {
                            showRemoteGuide = true
                            toast.warning(context.getString(R.string.phase3_enable_pc))
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
            }

            AnimatedVisibility(
                visible = showRemoteGuide && !state.inputEnabled,
                enter = expandVertically(tween(180, easing = VaultEaseOut)) + fadeIn(tween(180)),
                exit = shrinkVertically(tween(140, easing = VaultEaseOut)) + fadeOut(tween(140)),
            ) {
                VaultCard(
                    contentPadding = PaddingValues(14.dp),
                    borderColor = colors.warningBorder,
                ) {
                    Text(
                        text = stringResource(R.string.phase3_enable_pc),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )
                    PcRemoteBreadcrumb()
                }
            }

            if (transferSupported && !publicDownloads) {
                VaultButton(
                    text = stringResource(R.string.phase3_allow_downloads),
                    onClick = { storagePermission.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE) },
                    variant = VaultButtonVariant.Secondary,
                    compact = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }

        // Section 3: PC Media Player with Clean 3-Button Transport + Single Clickable Volume Mute
        if (mediaSupported) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                VaultSectionHeader(title = stringResource(R.string.ui_section_media))
                MediaCard(state.media)
            }
        }
    }

    AnimatedVisibility(
        visible = rows.isNotEmpty(),
        enter = expandVertically(tween(180, easing = VaultEaseOut)) + fadeIn(tween(180)),
        exit = shrinkVertically(tween(140, easing = VaultEaseOut)) + fadeOut(tween(140)),
    ) {
        TransferCards(
            rows = rows,
            cancel = model::cancelTransfer,
            clearFinished = model::clearFinishedTransfers,
        )
    }

    if (trackpad && state.inputEnabled) {
        TrackpadScreen(
            pcName = state.name.orEmpty(),
            onClose = { trackpad = false },
        )
    }
}

@Composable
internal fun PcRemoteBreadcrumb(modifier: Modifier = Modifier) {
    VaultBreadcrumbPath(
        modifier = modifier,
        prefix = stringResource(R.string.ui_path_prefix_pc),
        segments = listOf(
            stringResource(R.string.ui_path_pc_dashboard),
            stringResource(R.string.ui_path_pc_controls),
            stringResource(R.string.ui_path_pc_allow_remote),
        ),
    )
}

/**
 * Single reusable TransferItemRow shared by ConnectionScreen (max 2) and AllTransfersSheet (all).
 */
@Composable
internal fun TransferItemRow(
    row: TransferRow,
    onCancel: (java.util.UUID) -> Unit,
    onOpen: (TransferRow) -> Unit,
) {
    val context = LocalContext.current
    val colors = VaultTheme.colors

    val label = when (row.stage) {
        TransferStage.PREPARING -> R.string.phase3_preparing
        TransferStage.WAITING -> R.string.phase3_waiting
        TransferStage.ACTIVE -> if (row.sending) R.string.phase3_sending else R.string.phase3_receiving
        TransferStage.PAUSED -> R.string.phase3_paused
        TransferStage.COMPLETE -> R.string.phase3_complete
        TransferStage.CANCELLED -> R.string.phase3_cancelled
        TransferStage.FAILED -> when (row.error) {
            "INSUFFICIENT_STORAGE" -> R.string.phase3_space
            "INTEGRITY" -> R.string.phase3_integrity
            else -> R.string.phase3_file_error
        }
    }
    val tone = when (row.stage) {
        TransferStage.COMPLETE -> VaultBadgeTone.Connected
        TransferStage.FAILED -> VaultBadgeTone.Error
        TransferStage.PAUSED -> VaultBadgeTone.Warning
        TransferStage.ACTIVE -> VaultBadgeTone.Accent
        else -> VaultBadgeTone.Neutral
    }
    val barColor = when (row.stage) {
        TransferStage.COMPLETE -> colors.connected
        TransferStage.FAILED -> colors.error
        else -> colors.accent
    }

    VaultGroupedRow(
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(
                text = row.name,
                style = MaterialTheme.typography.titleSmall,
                color = colors.textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            VaultBadge(text = stringResource(label), tone = tone)
        }

        VaultProgressBar(
            progress = if (row.stage == TransferStage.PREPARING) {
                null
            } else if (row.stage == TransferStage.COMPLETE) {
                1f
            } else if (row.size == 0L) {
                0f
            } else {
                TransferRules.progress(row.bytes, row.size)
            },
            color = barColor,
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            if (row.size > 0) {
                val current = Formatter.formatShortFileSize(context, row.bytes)
                val size = Formatter.formatShortFileSize(context, row.size)
                val progress = stringResource(R.string.phase3_amount, current, size)
                Text(
                    text = if (row.bytesPerSecond > 0) {
                        stringResource(
                            R.string.phase3_speed,
                            progress,
                            Formatter.formatShortFileSize(context, row.bytesPerSecond),
                        )
                    } else {
                        progress
                    },
                    style = VaultMonoStyle.copy(fontSize = 12.sp),
                    color = colors.textSecondary,
                )
            }
            if (row.stage == TransferStage.COMPLETE && !row.sending && row.publishedUri != null) {
                VaultButton(
                    text = stringResource(R.string.transfer_open_file),
                    onClick = { onOpen(row) },
                    variant = VaultButtonVariant.Ghost,
                    compact = true,
                )
            } else if (row.stage in listOf(
                    TransferStage.PREPARING,
                    TransferStage.WAITING,
                    TransferStage.ACTIVE,
                    TransferStage.PAUSED,
                )
            ) {
                VaultButton(
                    text = stringResource(R.string.lan_cancel),
                    onClick = { onCancel(row.id) },
                    variant = VaultButtonVariant.Ghost,
                    compact = true,
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TransferCards(
    rows: List<TransferRow>,
    cancel: (java.util.UUID) -> Unit,
    clearFinished: () -> Unit,
) {
    val context = LocalContext.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors
    var showAllSheet by rememberSaveable { mutableStateOf(false) }

    val visibleRows = rows.take(2)
    val openRow: (TransferRow) -> Unit = { row ->
        if (!TransferNotifications.openFile(context, row.publishedUri, row.mimeType)) {
            toast.warning(context.getString(R.string.transfer_open_unavailable))
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.phase3_files))
        VaultGroupedList {
            visibleRows.forEachIndexed { idx, row ->
                if (idx > 0) {
                    VaultGroupedDivider(startIndent = 0.dp)
                }
                TransferItemRow(row = row, onCancel = cancel, onOpen = openRow)
            }
        }
        if (rows.size > 2) {
            VaultButton(
                text = stringResource(R.string.transfer_view_all, rows.size),
                onClick = { showAllSheet = true },
                variant = VaultButtonVariant.Secondary,
                compact = true,
                icon = R.drawable.ic_vault_list,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }

    if (showAllSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        val hasFinished = rows.any {
            it.stage in listOf(TransferStage.COMPLETE, TransferStage.FAILED, TransferStage.CANCELLED)
        }
        ModalBottomSheet(
            onDismissRequest = { showAllSheet = false },
            sheetState = sheetState,
            containerColor = colors.surface,
            contentColor = colors.textPrimary,
            shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp),
            dragHandle = {
                Box(
                    modifier = Modifier
                        .padding(top = 12.dp, bottom = 8.dp)
                        .size(width = 36.dp, height = 4.dp)
                        .clip(CircleShape)
                        .background(colors.borderStrong),
                )
            },
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 18.dp)
                    .padding(bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = stringResource(R.string.transfer_all_title, rows.size),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 19.sp),
                        color = colors.textPrimary,
                    )
                    if (hasFinished) {
                        VaultButton(
                            text = stringResource(R.string.transfer_clear_history),
                            onClick = {
                                clearFinished()
                                if (rows.all { it.stage in listOf(TransferStage.COMPLETE, TransferStage.FAILED, TransferStage.CANCELLED) }) {
                                    showAllSheet = false
                                }
                            },
                            variant = VaultButtonVariant.Ghost,
                            compact = true,
                            icon = R.drawable.ic_vault_trash,
                        )
                    }
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState()),
                ) {
                    VaultGroupedList {
                        rows.forEachIndexed { idx, row ->
                            if (idx > 0) {
                                VaultGroupedDivider(startIndent = 0.dp)
                            }
                            TransferItemRow(row = row, onCancel = cancel, onOpen = openRow)
                        }
                    }
                }
            }
        }
    }
}

private fun media(command: String, percent: Int? = null) {
    val data = JSONObject()
        .put("target", "DESKTOP")
        .put("command", command)
    percent?.let { data.put("volumePercent", it) }
    ExchangePort.send(MessageType.MEDIA_COMMAND, data)
}

@Composable
private fun MediaCard(item: PcMedia?) {
    val colors = VaultTheme.colors
    var volume by remember { mutableFloatStateOf(item?.volume?.toFloat() ?: 0f) }
    var sliding by remember { mutableStateOf(false) }
    var sentAt by remember { mutableStateOf(0L) }
    val hasTrack = item?.title?.isNotBlank() == true || item?.playing == true
    val shape = RoundedCornerShape(16.dp)
    val specular = colors.topSpecular

    // Native Android / Spotify-inspired Media Player Widget (single surface tier)
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .drawWithContent {
                drawContent()
                if (colors.isDark) {
                    val inset = 16.dp.toPx()
                    drawLine(
                        color = specular,
                        start = Offset(inset, 1.dp.toPx()),
                        end = Offset(size.width - inset, 1.dp.toPx()),
                        strokeWidth = 1.dp.toPx(),
                    )
                }
            },
        shape = shape,
        color = colors.surface,
        border = BorderStroke(1.dp, colors.border),
        tonalElevation = 0.dp,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Track Info Row — full width freed (no redundant mute badge)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(46.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .background(if (item?.playing == true) colors.accentSubtle else colors.elevated),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_vault_music),
                        contentDescription = null,
                        tint = if (item?.playing == true) colors.accent else colors.textSecondary,
                        modifier = Modifier.size(21.dp),
                    )
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = item?.title?.takeIf { it.isNotBlank() } ?: stringResource(R.string.phase3_no_media),
                        style = MaterialTheme.typography.titleMedium.copy(fontSize = 15.5.sp),
                        color = colors.textPrimary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    item?.artist?.takeIf { it.isNotBlank() }?.let { artist ->
                        Text(
                            text = artist,
                            style = MaterialTheme.typography.bodySmall.copy(fontSize = 13.sp),
                            color = colors.textSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            // Centered 3-Control Native Transport Bar (Prev · Play/Pause · Next)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(26.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                MediaControlButton(
                    icon = R.drawable.ic_phase_prev,
                    label = R.string.phase3_prev,
                    enabled = hasTrack,
                ) { media("PREV") }

                MediaControlButton(
                    icon = if (item?.playing == true) R.drawable.ic_phase_pause else R.drawable.ic_phase_play,
                    label = if (item?.playing == true) R.string.phase3_pause else R.string.phase3_play,
                    enabled = hasTrack,
                    primary = true,
                ) { media("PLAY_PAUSE") }

                MediaControlButton(
                    icon = R.drawable.ic_phase_next,
                    label = R.string.phase3_next,
                    enabled = hasTrack,
                ) { media("NEXT") }
            }

            // Subtle hairline before volume bar
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(colors.divider),
            )

            // Slim Inline Volume Row: Single clickable Mute/Unmute (44.dp target) + Slider + Mono %
            val value = if (sliding) volume else item?.volume?.toFloat() ?: 0f
            val isMuted = item?.muted == true
            val volumeDesc = stringResource(R.string.phase3_volume, value.roundToInt())
            val muteBg by animateColorAsState(
                targetValue = if (isMuted) colors.warningSubtle else Color.Transparent,
                animationSpec = tween(150, easing = VaultEaseOut),
                label = "media_mute_bg",
            )
            val muteTint by animateColorAsState(
                targetValue = if (isMuted) colors.warning else colors.textSecondary,
                animationSpec = tween(150, easing = VaultEaseOut),
                label = "media_mute_tint",
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                VaultIconButton(
                    icon = if (isMuted || value.roundToInt() == 0) R.drawable.ic_phase_muted else R.drawable.ic_phase_sound,
                    contentDescription = stringResource(if (isMuted) R.string.phase3_unmute else R.string.phase3_mute),
                    onClick = { media("MUTE_TOGGLE") },
                    enabled = item != null,
                    tint = muteTint,
                    backgroundColor = muteBg,
                    size = 44.dp,
                    iconSize = 18.dp,
                )
                VaultVolumeSlider(
                    value = value,
                    valueRange = 0f..100f,
                    enabled = item != null,
                    modifier = Modifier
                        .weight(1f)
                        .semantics { contentDescription = volumeDesc },
                    onValueChange = {
                        volume = it
                        sliding = true
                        val now = SystemClock.elapsedRealtime()
                        if (now - sentAt >= 50) {
                            media("VOLUME_SET", it.roundToInt())
                            sentAt = now
                        }
                    },
                    onValueChangeFinished = {
                        media("VOLUME_SET", volume.roundToInt())
                        sliding = false
                    },
                )
                Text(
                    text = "${value.roundToInt()}%",
                    style = VaultMonoStyle.copy(fontSize = 12.5.sp),
                    color = colors.textSecondary,
                    textAlign = TextAlign.End,
                    maxLines = 1,
                    modifier = Modifier.widthIn(min = 38.dp),
                )
            }
        }
    }
}

@Composable
private fun MediaControlButton(
    icon: Int,
    label: Int,
    enabled: Boolean,
    primary: Boolean = false,
    click: () -> Unit,
) {
    val colors = VaultTheme.colors
    val view = LocalView.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed && enabled) 0.92f else 1f,
        animationSpec = tween(durationMillis = 100, easing = VaultEaseOut),
        label = "media_btn_scale",
    )
    val bg = if (primary) colors.accent else Color.Transparent
    val tint = if (primary) colors.onAccent else colors.textPrimary

    Box(
        modifier = Modifier
            .scale(scale)
            .size(if (primary) 54.dp else 48.dp)
            .alpha(if (enabled) 1f else 0.36f)
            .clip(CircleShape)
            .background(bg)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onClickLabel = stringResource(label),
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    click()
                },
            ),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = stringResource(label),
            tint = tint,
            modifier = Modifier.size(if (primary) 24.dp else 22.dp),
        )
    }
}

private fun input(kind: String, payload: JSONObject = JSONObject()) {
    ExchangePort.send(MessageType.INPUT_EVENT, payload.put("kind", kind))
}

@Composable
internal fun RemoteShortcuts(
    model: ConnectionViewModel,
    onGoToConnection: () -> Unit,
) {
    val state by model.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val view = LocalView.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors

    var pinPresentation by rememberSaveable { mutableStateOf(false) }
    var manualPresentation by rememberSaveable { mutableStateOf(false) }
    var confirmSleep by rememberSaveable { mutableStateOf(false) }

    fun fireMacro(macroId: String, feedbackRes: Int, strongHaptic: Boolean = false) {
        view.performHapticFeedback(
            if (strongHaptic) HapticFeedbackConstants.LONG_PRESS else HapticFeedbackConstants.KEYBOARD_TAP,
        )
        input("MACRO", JSONObject().put("macroId", macroId))
        toast.success(context.getString(feedbackRes))
    }

    Text(
        text = stringResource(R.string.shortcuts),
        style = MaterialTheme.typography.headlineMedium,
        color = colors.textPrimary,
        modifier = Modifier.semantics { heading() },
    )

    if (state.phase != LanPhase.CONNECTED) {
        VaultCard(
            elevated = true,
            contentPadding = PaddingValues(18.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_link),
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(22.dp),
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.ui_remote_disconnected_title),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 18.sp),
                        color = colors.textPrimary,
                    )
                    Text(
                        text = stringResource(R.string.phase3_connect_shortcuts),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )
                }
            }
            VaultBreadcrumbPath(
                prefix = stringResource(R.string.ui_path_prefix_app),
                segments = listOf(
                    stringResource(R.string.connection),
                    stringResource(R.string.ui_path_connect_step),
                ),
            )
            VaultButton(
                text = stringResource(R.string.ui_path_open_connection),
                onClick = onGoToConnection,
                variant = VaultButtonVariant.Primary,
                icon = R.drawable.ic_link,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        return
    }

    if (!state.inputEnabled) {
        VaultCard(
            elevated = true,
            contentPadding = PaddingValues(18.dp),
            borderColor = colors.warningBorder,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_vault_alert),
                    contentDescription = null,
                    tint = colors.warning,
                    modifier = Modifier.size(22.dp),
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.ui_remote_blocked_title),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 18.sp),
                        color = colors.textPrimary,
                    )
                    Text(
                        text = stringResource(R.string.phase3_enable_pc),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )
                }
            }
            Text(
                text = stringResource(R.string.ui_path_guide_label),
                style = MaterialTheme.typography.labelMedium,
                color = colors.textSecondary,
            )
            PcRemoteBreadcrumb()
        }
        return
    }

    val activeWindow = state.activeWindow
    val autoPresentation = activeWindow?.category == ActiveWindowCategory.PRESENTATION
    val showPresentation = autoPresentation || pinPresentation || manualPresentation
    val showMeeting = !showPresentation && activeWindow?.category == ActiveWindowCategory.MEETING
    val isMicMuted = activeWindow?.isMicMuted == true
    val focusAppLabel = activeWindow?.appLabel?.takeIf { it.isNotBlank() }

    // 1. Contextual Module at Top (smooth 200ms transition, zero card-soup)
    AnimatedVisibility(
        visible = showPresentation,
        enter = expandVertically(tween(200, easing = VaultEaseOut)) + fadeIn(tween(200)),
        exit = shrinkVertically(tween(150, easing = VaultEaseOut)) + fadeOut(tween(150)),
    ) {
        VaultCard(
            elevated = true,
            contentPadding = PaddingValues(16.dp),
            borderColor = colors.accentBorder,
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_vault_presentation),
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(20.dp),
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    Text(
                        text = stringResource(R.string.shortcuts_presentation_title),
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (focusAppLabel != null) {
                        Text(
                            text = focusAppLabel,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (manualPresentation && !pinPresentation && !autoPresentation) {
                    VaultButton(
                        text = stringResource(R.string.shortcuts_presentation_close),
                        onClick = { manualPresentation = false },
                        variant = VaultButtonVariant.Ghost,
                        compact = true,
                    )
                }
            }

            // Primary paired slide controls side-by-side: [ <- Prev (35%) ] + [ Next slide -> (65% Orange) ]
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PresentationButton(
                    label = stringResource(R.string.shortcuts_slide_prev_short),
                    icon = R.drawable.ic_vault_arrow_back,
                    primary = false,
                    onClick = { fireMacro("SLIDE_PREV", R.string.ui_toast_macro_slide_prev) },
                    modifier = Modifier.weight(0.35f),
                )
                PresentationButton(
                    label = stringResource(R.string.shortcuts_slide_next_primary),
                    icon = R.drawable.ic_vault_arrow_right,
                    primary = true,
                    iconTrailing = true,
                    onClick = { fireMacro("SLIDE_NEXT", R.string.ui_toast_macro_slide_next, strongHaptic = true) },
                    modifier = Modifier.weight(0.65f),
                )
            }

            // Secondary presentation strip: Start (F5) | Black screen | Exit (Esc)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min)
                    .clip(RoundedCornerShape(10.dp))
                    .background(colors.canvas)
                    .border(1.dp, colors.border, RoundedCornerShape(10.dp)),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SegmentedActionCell(
                    label = stringResource(R.string.shortcuts_slide_start),
                    onClick = { fireMacro("SLIDE_START", R.string.ui_toast_macro_slide_start) },
                    modifier = Modifier.weight(1f),
                )
                VerticalHairline()
                SegmentedActionCell(
                    label = stringResource(R.string.shortcuts_slide_black),
                    onClick = { fireMacro("SLIDE_BLACK_SCREEN", R.string.ui_toast_macro_slide_black) },
                    modifier = Modifier.weight(1f),
                )
                VerticalHairline()
                SegmentedActionCell(
                    label = stringResource(R.string.shortcuts_slide_exit),
                    onClick = { fireMacro("SLIDE_EXIT", R.string.ui_toast_macro_slide_exit) },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }

    AnimatedVisibility(
        visible = showMeeting,
        enter = expandVertically(tween(200, easing = VaultEaseOut)) + fadeIn(tween(200)),
        exit = shrinkVertically(tween(150, easing = VaultEaseOut)) + fadeOut(tween(150)),
    ) {
        VaultCard(
            elevated = true,
            contentPadding = PaddingValues(16.dp),
            borderColor = if (isMicMuted) colors.warningBorder else colors.borderStrong,
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(
                    painter = painterResource(if (isMicMuted) R.drawable.ic_vault_mic_off else R.drawable.ic_phase_mic),
                    contentDescription = null,
                    tint = if (isMicMuted) colors.warning else colors.accent,
                    modifier = Modifier.size(20.dp),
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.shortcuts_meeting_title),
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (focusAppLabel != null) {
                        Text(
                            text = focusAppLabel,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                VaultBadge(
                    text = stringResource(if (isMicMuted) R.string.shortcuts_mic_muted else R.string.shortcuts_mic_live),
                    tone = if (isMicMuted) VaultBadgeTone.Warning else VaultBadgeTone.Connected,
                    dot = true,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultButton(
                    text = stringResource(if (isMicMuted) R.string.shortcuts_mic_unmute_action else R.string.shortcuts_mic_mute_action),
                    onClick = { fireMacro("MUTE_MIC", R.string.ui_toast_macro_mic, strongHaptic = true) },
                    variant = if (isMicMuted) VaultButtonVariant.Primary else VaultButtonVariant.Secondary,
                    icon = if (isMicMuted) R.drawable.ic_vault_mic_off else R.drawable.ic_phase_mic,
                    modifier = Modifier.weight(1.35f),
                )
                VaultButton(
                    text = stringResource(R.string.phase3_capture),
                    onClick = { fireMacro("SCREENSHOT", R.string.ui_toast_macro_capture) },
                    variant = VaultButtonVariant.Secondary,
                    icon = R.drawable.ic_phase_capture,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }

    AnimatedVisibility(
        visible = !showPresentation && !showMeeting,
        enter = expandVertically(tween(180, easing = VaultEaseOut)) + fadeIn(tween(180)),
        exit = shrinkVertically(tween(140, easing = VaultEaseOut)) + fadeOut(tween(140)),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(colors.surface)
                .border(1.dp, colors.border, RoundedCornerShape(12.dp))
                .padding(start = 14.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            VaultStatusDot(color = colors.accent, size = 6.dp)
            Text(
                text = if (focusAppLabel != null) {
                    stringResource(R.string.shortcuts_focus_app, focusAppLabel)
                } else {
                    stringResource(R.string.shortcuts_focus_ready)
                },
                style = MaterialTheme.typography.bodySmall,
                color = colors.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            VaultButton(
                text = stringResource(R.string.shortcuts_presentation_open),
                onClick = { manualPresentation = true },
                variant = VaultButtonVariant.Ghost,
                compact = true,
                icon = R.drawable.ic_vault_presentation,
            )
        }
    }

    // 2. Power & Session Segmented Bar (single cohesive surface with 1.dp vertical hairlines)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.shortcuts_section_power))
        VaultGroupedList {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SegmentedActionCell(
                    label = stringResource(R.string.phase3_lock),
                    icon = R.drawable.ic_phase_lock,
                    onClick = { fireMacro("LOCK_PC", R.string.ui_toast_macro_lock) },
                    modifier = Modifier.weight(1f),
                )
                VerticalHairline()
                SegmentedActionCell(
                    label = stringResource(R.string.shortcuts_display_off),
                    icon = R.drawable.ic_vault_monitor_off,
                    onClick = { fireMacro("DISPLAY_OFF", R.string.ui_toast_macro_display_off) },
                    modifier = Modifier.weight(1f),
                )
                VerticalHairline()
                SegmentedActionCell(
                    label = stringResource(R.string.shortcuts_sleep_pc),
                    icon = R.drawable.ic_vault_moon,
                    onClick = { confirmSleep = true },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }

    // 3. Navigation & Windows (paired controls in natural order inside a single grouped container)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.shortcuts_section_navigation))
        VaultGroupedList {
            // Pages: [ <- Back ] | [ Forward -> ]
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PairedNavCell(
                    label = stringResource(R.string.shortcuts_nav_back),
                    icon = R.drawable.ic_vault_arrow_back,
                    iconTrailing = false,
                    onClick = { fireMacro("NAV_BACK", R.string.ui_toast_macro_nav_back) },
                    modifier = Modifier.weight(1f),
                )
                VerticalHairline()
                PairedNavCell(
                    label = stringResource(R.string.shortcuts_nav_forward),
                    icon = R.drawable.ic_vault_arrow_right,
                    iconTrailing = true,
                    onClick = { fireMacro("NAV_FORWARD", R.string.ui_toast_macro_nav_forward) },
                    modifier = Modifier.weight(1f),
                )
            }

            VaultGroupedDivider(startIndent = 0.dp)

            // Tabs: [ <- Previous tab ] | [ Next tab -> ]
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PairedNavCell(
                    label = stringResource(R.string.shortcuts_tab_prev),
                    icon = R.drawable.ic_phase_prev,
                    iconTrailing = false,
                    onClick = { fireMacro("TAB_PREV", R.string.ui_toast_macro_tab_prev) },
                    modifier = Modifier.weight(1f),
                )
                VerticalHairline()
                PairedNavCell(
                    label = stringResource(R.string.shortcuts_tab_next),
                    icon = R.drawable.ic_phase_next,
                    iconTrailing = true,
                    onClick = { fireMacro("TAB_NEXT", R.string.ui_toast_macro_tab_next) },
                    modifier = Modifier.weight(1f),
                )
            }

            VaultGroupedDivider(startIndent = 0.dp)

            // Windows strip: Fullscreen | Switch window | Desktop
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SegmentedActionCell(
                    label = stringResource(R.string.shortcuts_fullscreen),
                    icon = R.drawable.ic_vault_fullscreen,
                    onClick = { fireMacro("TOGGLE_FULLSCREEN", R.string.ui_toast_macro_fullscreen) },
                    modifier = Modifier.weight(1f),
                )
                VerticalHairline()
                SegmentedActionCell(
                    label = stringResource(R.string.shortcuts_switch_window),
                    icon = R.drawable.ic_vault_windows,
                    onClick = { fireMacro("SWITCH_WINDOW", R.string.ui_toast_macro_switch_window) },
                    modifier = Modifier.weight(1f),
                )
                VerticalHairline()
                SegmentedActionCell(
                    label = stringResource(R.string.shortcuts_show_desktop),
                    icon = R.drawable.ic_vault_desktop,
                    onClick = { fireMacro("SHOW_DESKTOP", R.string.ui_toast_macro_desktop) },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }

    // 4. System Utilities (Inset Grouped List with 1.dp hairlines)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.shortcuts_section_utilities))
        VaultGroupedList {
            UtilityListRow(
                label = stringResource(R.string.phase3_mic),
                icon = if (isMicMuted) R.drawable.ic_vault_mic_off else R.drawable.ic_phase_mic,
                iconTint = if (isMicMuted) colors.warning else colors.accent,
                trailing = {
                    VaultBadge(
                        text = stringResource(if (isMicMuted) R.string.shortcuts_mic_muted else R.string.shortcuts_mic_live),
                        tone = if (isMicMuted) VaultBadgeTone.Warning else VaultBadgeTone.Connected,
                        dot = true,
                    )
                },
                onClick = { fireMacro("MUTE_MIC", R.string.ui_toast_macro_mic) },
            )
            VaultGroupedDivider(startIndent = 48.dp)
            UtilityListRow(
                label = stringResource(R.string.phase3_capture),
                icon = R.drawable.ic_phase_capture,
                onClick = { fireMacro("SCREENSHOT", R.string.ui_toast_macro_capture) },
            )
            VaultGroupedDivider(startIndent = 48.dp)
            UtilityListRow(
                label = stringResource(R.string.phase3_calc),
                icon = R.drawable.ic_phase_calc,
                onClick = { fireMacro("OPEN_CALC", R.string.ui_toast_macro_calc) },
            )
            VaultGroupedDivider(startIndent = 48.dp)
            UtilityListRow(
                label = stringResource(R.string.shortcuts_task_manager),
                icon = R.drawable.ic_vault_activity,
                onClick = { fireMacro("OPEN_TASK_MANAGER", R.string.ui_toast_macro_task_manager) },
            )
            VaultGroupedDivider(startIndent = 48.dp)
            VaultGroupedRow(
                onClick = { pinPresentation = !pinPresentation },
                role = Role.Switch,
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_vault_presentation),
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.size(20.dp),
                    )
                    Text(
                        text = stringResource(R.string.shortcuts_pin_presentation),
                        style = MaterialTheme.typography.bodyLarge.copy(fontSize = 14.5.sp),
                        color = colors.textPrimary,
                        modifier = Modifier.weight(1f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    VaultSwitch(
                        checked = pinPresentation,
                        onCheckedChange = null,
                    )
                }
            }
        }
    }

    if (confirmSleep) {
        VaultAlertDialog(
            title = stringResource(R.string.shortcuts_sleep_confirm_title),
            icon = R.drawable.ic_vault_moon,
            onDismissRequest = { confirmSleep = false },
            body = {
                Text(
                    text = stringResource(R.string.shortcuts_sleep_confirm_body),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
            },
            actions = {
                VaultButton(
                    text = stringResource(R.string.lan_cancel),
                    onClick = { confirmSleep = false },
                    variant = VaultButtonVariant.Secondary,
                    compact = true,
                )
                VaultButton(
                    text = stringResource(R.string.shortcuts_sleep_confirm_action),
                    onClick = {
                        confirmSleep = false
                        fireMacro("SLEEP_PC", R.string.ui_toast_macro_sleep, strongHaptic = true)
                    },
                    variant = VaultButtonVariant.Primary,
                    compact = true,
                )
            },
        )
    }
}

@Composable
private fun VerticalHairline() {
    Box(
        modifier = Modifier
            .width(1.dp)
            .fillMaxHeight()
            .background(VaultTheme.colors.divider),
    )
}

@Composable
private fun PresentationButton(
    label: String,
    icon: Int,
    primary: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    iconTrailing: Boolean = false,
) {
    val colors = VaultTheme.colors
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.97f else 1f,
        animationSpec = tween(durationMillis = 100, easing = VaultEaseOut),
        label = "pres_btn_scale",
    )
    val bg = if (primary) colors.accent else colors.canvas
    val fg = if (primary) colors.onAccent else colors.textPrimary
    val shape = RoundedCornerShape(12.dp)

    Surface(
        modifier = modifier
            .scale(scale)
            .heightIn(min = 58.dp)
            .clip(shape)
            .clickable(
                interactionSource = interaction,
                indication = null,
                role = Role.Button,
                onClick = onClick,
            ),
        shape = shape,
        color = bg,
        border = if (primary) null else BorderStroke(1.dp, colors.borderStrong),
        tonalElevation = 0.dp,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        ) {
            if (!iconTrailing) {
                Icon(
                    painter = painterResource(icon),
                    contentDescription = null,
                    tint = fg,
                    modifier = Modifier.size(18.dp),
                )
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge.copy(fontSize = 14.sp),
                color = fg,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (iconTrailing) {
                Icon(
                    painter = painterResource(icon),
                    contentDescription = null,
                    tint = fg,
                    modifier = Modifier.size(18.dp),
                )
            }
        }
    }
}

@Composable
private fun SegmentedActionCell(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: Int? = null,
) {
    val colors = VaultTheme.colors
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val bg by animateColorAsState(
        targetValue = if (pressed) colors.elevated else Color.Transparent,
        animationSpec = tween(120, easing = VaultEaseOut),
        label = "seg_cell_bg",
    )

    Column(
        modifier = modifier
            .heightIn(min = if (icon != null) 64.dp else 44.dp)
            .background(bg)
            .clickable(
                interactionSource = interaction,
                indication = null,
                role = Role.Button,
                onClick = onClick,
            )
            .padding(horizontal = 8.dp, vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically),
    ) {
        if (icon != null) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = colors.accent,
                modifier = Modifier.size(19.dp),
            )
        }
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium.copy(fontSize = 12.sp),
            color = colors.textPrimary,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun PairedNavCell(
    label: String,
    icon: Int,
    iconTrailing: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = VaultTheme.colors
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val bg by animateColorAsState(
        targetValue = if (pressed) colors.elevated else Color.Transparent,
        animationSpec = tween(120, easing = VaultEaseOut),
        label = "nav_cell_bg",
    )

    Row(
        modifier = modifier
            .heightIn(min = 50.dp)
            .background(bg)
            .clickable(
                interactionSource = interaction,
                indication = null,
                role = Role.Button,
                onClick = onClick,
            )
            .padding(horizontal = 12.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
    ) {
        if (!iconTrailing) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = colors.accent,
                modifier = Modifier.size(17.dp),
            )
        }
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge.copy(fontSize = 13.sp),
            color = colors.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        if (iconTrailing) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = colors.accent,
                modifier = Modifier.size(17.dp),
            )
        }
    }
}

@Composable
private fun UtilityListRow(
    label: String,
    icon: Int,
    onClick: () -> Unit,
    iconTint: Color = VaultTheme.colors.accent,
    trailing: (@Composable () -> Unit)? = null,
) {
    val colors = VaultTheme.colors
    VaultGroupedRow(
        onClick = onClick,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = iconTint,
                modifier = Modifier.size(20.dp),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.bodyLarge.copy(fontSize = 14.5.sp),
                color = colors.textPrimary,
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (trailing != null) {
                trailing()
            } else {
                Icon(
                    painter = painterResource(R.drawable.ic_vault_chevron_right),
                    contentDescription = null,
                    tint = colors.textMuted,
                    modifier = Modifier.size(16.dp),
                )
            }
        }
    }
}

private fun click(button: String) = input("MOUSE_CLICK", JSONObject().put("button", button))

@Composable
internal fun FindPhoneOverlay(onStop: () -> Unit) {
    val colors = VaultTheme.colors
    val infinite = rememberInfiniteTransition(label = "ring_pulse")
    val pulse by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1500, easing = FastOutSlowInEasing), RepeatMode.Restart),
        label = "ring_pulse_val",
    )

    Dialog(
        onDismissRequest = {},
        properties = DialogProperties(
            dismissOnBackPress = false,
            dismissOnClickOutside = false,
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
        ),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(colors.canvas.copy(alpha = 0.96f))
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 24.dp, vertical = 32.dp),
        ) {
            Column(
                modifier = Modifier.align(Alignment.Center),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(18.dp),
            ) {
                Box(
                    modifier = Modifier.size(156.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val center = Offset(size.width / 2f, size.height / 2f)
                        val minR = 38.dp.toPx()
                        val maxR = size.minDimension / 2f
                        val r1 = minR + (maxR - minR) * pulse
                        val alpha1 = (1f - pulse) * 0.45f
                        drawCircle(
                            color = colors.accent.copy(alpha = alpha1),
                            radius = r1,
                            center = center,
                            style = Stroke(width = 2.dp.toPx()),
                        )
                        val p2 = (pulse + 0.5f) % 1f
                        val r2 = minR + (maxR - minR) * p2
                        val alpha2 = (1f - p2) * 0.35f
                        drawCircle(
                            color = colors.accent.copy(alpha = alpha2),
                            radius = r2,
                            center = center,
                            style = Stroke(width = 1.5.dp.toPx()),
                        )
                    }
                    Box(
                        modifier = Modifier
                            .size(74.dp)
                            .clip(CircleShape)
                            .background(colors.accentSubtle)
                            .border(1.5.dp, colors.accentBorder, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_vault_bell),
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(32.dp),
                        )
                    }
                }
                Text(
                    text = stringResource(R.string.phase3_ring_title),
                    style = MaterialTheme.typography.headlineSmall,
                    color = colors.textPrimary,
                    textAlign = TextAlign.Center,
                )
                Text(
                    text = stringResource(R.string.ui_ring_subtitle),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.widthIn(max = 300.dp),
                )
            }

            VaultButton(
                text = stringResource(R.string.phase3_ring_stop),
                onClick = onStop,
                variant = VaultButtonVariant.Primary,
                icon = R.drawable.ic_vault_bell,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(54.dp),
            )
        }
    }
}

@Composable
private fun TrackpadScreen(pcName: String, onClose: () -> Unit) {
    var sensitivity by rememberSaveable { mutableFloatStateOf(1f) }
    val currentSensitivity by rememberUpdatedState(sensitivity)
    var keyboard by rememberSaveable { mutableStateOf(false) }
    var touched by remember { mutableStateOf(false) }
    val hintsAlpha by animateFloatAsState(
        targetValue = if (touched) 0f else 1f,
        animationSpec = tween(220, easing = VaultEaseOut),
        label = "trackpad_hints_alpha",
    )
    val touch = LocalView.current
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
                .imePadding()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Clean Top Bar
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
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
                        text = stringResource(if (keyboard) R.string.phase3_keyboard else R.string.phase3_trackpad),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 19.sp),
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (pcName.isNotBlank()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            VaultStatusDot(color = colors.connected, size = 6.dp)
                            Text(
                                text = pcName,
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }

            if (!keyboard) {
                // Compact Sensitivity Bar
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.surface)
                        .border(1.dp, colors.border, RoundedCornerShape(12.dp))
                        .padding(horizontal = 14.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        text = stringResource(R.string.phase3_sensitivity),
                        style = MaterialTheme.typography.labelMedium,
                        color = colors.textSecondary,
                    )
                    VaultVolumeSlider(
                        value = sensitivity,
                        onValueChange = { sensitivity = it },
                        valueRange = 0.5f..2f,
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        text = "${(sensitivity * 100).roundToInt()}%",
                        style = VaultMonoStyle.copy(fontSize = 12.sp),
                        color = colors.textPrimary,
                        textAlign = TextAlign.End,
                        modifier = Modifier.widthIn(min = 40.dp),
                    )
                }

                // Spacious Matte Touch Surface
                val shape = RoundedCornerShape(18.dp)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .clip(shape)
                        .background(colors.surface)
                        .border(1.dp, colors.border, shape)
                        .pointerInput(Unit) {
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false)
                                if (!touched) touched = true
                                var fingers = 1
                                var delta = Offset.Zero
                                var motion = 0f
                                var scroll = 0f
                                var last = down.uptimeMillis
                                var until = last
                                do {
                                    val event = awaitPointerEvent()
                                    val live = event.changes.filter { it.pressed }
                                    fingers = maxOf(fingers, live.size)
                                    until = event.changes.firstOrNull()?.uptimeMillis ?: until
                                    if (live.isNotEmpty()) {
                                        val offset = live.fold(Offset.Zero) { acc, change ->
                                            acc + change.position - change.previousPosition
                                        } / live.size.toFloat()
                                        motion += offset.getDistance()
                                        if (motion >= viewConfiguration.touchSlop) {
                                            if (fingers >= 2) scroll += offset.y else delta += offset
                                            event.changes.forEach { it.consume() }
                                            if (until - last >= 16) {
                                                last = until
                                                if (fingers >= 2) {
                                                    val ticks = (scroll / 34f).toInt()
                                                    if (ticks != 0) {
                                                        input("SCROLL", JSONObject().put("dy", -ticks))
                                                        scroll -= ticks * 34
                                                    }
                                                } else {
                                                    val x = (delta.x * currentSensitivity).roundToInt()
                                                    val y = (delta.y * currentSensitivity).roundToInt()
                                                    if (x != 0 || y != 0) {
                                                        input("MOUSE_MOVE", JSONObject().put("dx", x).put("dy", y))
                                                    }
                                                    delta = Offset.Zero
                                                }
                                            }
                                        }
                                    }
                                } while (event.changes.any { it.pressed })
                                if (motion < viewConfiguration.touchSlop && until - down.uptimeMillis <= 320 && fingers <= 2) {
                                    touch.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                                    click(if (fingers == 2) "RIGHT" else "LEFT")
                                }
                            }
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    if (hintsAlpha > 0.01f) {
                        Column(
                            modifier = Modifier
                                .alpha(hintsAlpha)
                                .padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_vault_trackpad),
                                contentDescription = null,
                                tint = colors.textMuted.copy(alpha = 0.6f),
                                modifier = Modifier.size(28.dp),
                            )
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = stringResource(R.string.ui_trackpad_hint_move),
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.textMuted,
                                textAlign = TextAlign.Center,
                            )
                            Text(
                                text = stringResource(R.string.ui_trackpad_hint_click),
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textMuted.copy(alpha = 0.85f),
                                textAlign = TextAlign.Center,
                            )
                            Text(
                                text = stringResource(R.string.ui_trackpad_hint_scroll),
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textMuted.copy(alpha = 0.85f),
                                textAlign = TextAlign.Center,
                            )
                        }
                    }
                }

                // Bottom Physical Controls: Left Click · Right Click · Keyboard
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    VaultButton(
                        text = stringResource(R.string.phase3_left),
                        onClick = { click("LEFT") },
                        variant = VaultButtonVariant.Secondary,
                        modifier = Modifier.weight(1f),
                    )
                    VaultButton(
                        text = stringResource(R.string.phase3_right),
                        onClick = { click("RIGHT") },
                        variant = VaultButtonVariant.Secondary,
                        modifier = Modifier.weight(1f),
                    )
                    VaultButton(
                        text = stringResource(R.string.phase3_keyboard),
                        onClick = { keyboard = true },
                        variant = VaultButtonVariant.Primary,
                        icon = R.drawable.ic_vault_keyboard,
                    )
                }
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .padding(top = 8.dp),
                ) {
                    RemoteText()
                }
                VaultButton(
                    text = stringResource(R.string.phase3_trackpad),
                    onClick = { keyboard = false },
                    variant = VaultButtonVariant.Secondary,
                    icon = R.drawable.ic_vault_trackpad,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun RemoteText() {
    val anchor = "\u2060"
    val focus = remember { FocusRequester() }
    val ime = LocalSoftwareKeyboardController.current
    LaunchedEffect(focus) {
        focus.requestFocus()
        ime?.show()
    }
    var field by remember { mutableStateOf(TextFieldValue(anchor, TextRange(1))) }
    var mirrored by remember { mutableStateOf("") }

    fun deliver(text: String) {
        val points = text.codePoints().toArray()
        points.toList().chunked(40).forEach { part ->
            input("KEY_TEXT", JSONObject().put("text", String(part.toIntArray(), 0, part.size)))
        }
    }

    VaultTextFieldValue(
        value = field,
        onValueChange = { next ->
            val clean = next.text.replace(anchor, "").filterNot { it.isISOControl() && it != '\n' }.takeLast(1024)
            val removedAnchor = !next.text.contains(anchor)
            deliver(remoteTextEdit(mirrored, clean, removedAnchor))
            mirrored = clean
            field = if (next.composition != null) next else TextFieldValue(anchor + clean, TextRange(clean.length + 1))
        },
        label = stringResource(R.string.phase3_type),
        modifier = Modifier.fillMaxWidth().focusRequester(focus),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
        keyboardActions = KeyboardActions(
            onSend = {
                deliver("\n")
                mirrored = ""
                field = TextFieldValue(anchor, TextRange(1))
            },
        ),
    )
}
