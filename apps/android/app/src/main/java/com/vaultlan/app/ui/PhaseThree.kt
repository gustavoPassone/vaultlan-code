package com.vaultlan.app.ui

import android.Manifest
import android.os.SystemClock
import android.text.format.Formatter
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import com.vaultlan.app.ui.theme.VaultOutlinedButton as OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import com.vaultlan.app.ui.theme.VaultTextButton as TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.network.LanPhase
import com.vaultlan.app.network.LanView
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.network.PcMedia
import com.vaultlan.app.ui.connection.ConnectionViewModel
import com.vaultlan.app.transfer.TransferRow
import com.vaultlan.app.transfer.TransferRules
import com.vaultlan.app.transfer.TransferStage
import com.vaultlan.app.transfer.TransferStorage
import com.vaultlan.app.ui.theme.TechnicalFont
import org.json.JSONObject
import kotlin.math.roundToInt

@Composable
internal fun PhaseThreeConnection(model: ConnectionViewModel, state: LanView) {
    val rows by model.transfers.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var publicDownloads by remember { mutableStateOf(TransferStorage.canPublishDownloads(context)) }
    val storagePermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        publicDownloads = TransferStorage.canPublishDownloads(context)
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        publicDownloads = TransferStorage.canPublishDownloads(context)
    }
    var pickerError by remember { mutableStateOf(false) }
    var trackpad by rememberSaveable { mutableStateOf(false) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) pickerError = !ExchangePort.sendFiles(uris)
    }
    if (state.ringing) {
        Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.primaryContainer) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(R.string.phase3_ring_title), style = MaterialTheme.typography.titleMedium)
                Button(onClick = model::stopAlarm) { Text(stringResource(R.string.phase3_ring_stop)) }
            }
        }
    }
    if (state.phase == LanPhase.CONNECTED) {
        if ("transfer" in state.features) {
            OutlinedButton(onClick = { pickerError = runCatching { picker.launch(arrayOf("*/*")) }.isFailure }) {
                Text(stringResource(R.string.phase3_send_files))
            }
            if (!publicDownloads) {
                TextButton(onClick = { storagePermission.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE) }) {
                    Text(stringResource(R.string.phase3_allow_downloads))
                }
            }
        }
        if (pickerError) Text(stringResource(R.string.phase3_file_error), color = MaterialTheme.colorScheme.error)
        if ("media" in state.features) MediaCard(state.media)
        if ("input" in state.features) {
            OutlinedButton(onClick = { trackpad = true }, enabled = state.inputEnabled) {
                Text(stringResource(R.string.phase3_trackpad))
            }
            if (!state.inputEnabled) Text(stringResource(R.string.phase3_enable_pc), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
    if (rows.isNotEmpty()) TransferCards(rows, model::cancelTransfer)
    if (trackpad && state.inputEnabled) Trackpad { trackpad = false }
}

@Composable
private fun TransferCards(rows: List<TransferRow>, cancel: (java.util.UUID) -> Unit) {
    val context = LocalContext.current
    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.phase3_files), style = MaterialTheme.typography.titleMedium)
            rows.forEach { row ->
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
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(row.name, style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(stringResource(label), style = MaterialTheme.typography.bodySmall)
                    if (row.stage == TransferStage.PREPARING) {
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                    } else {
                        LinearProgressIndicator(progress = { if (row.stage == TransferStage.COMPLETE) 1f else
                            if (row.size == 0L) 0f else TransferRules.progress(row.bytes, row.size) },
                            modifier = Modifier.fillMaxWidth())
                    }
                    if (row.size > 0) {
                        val current = Formatter.formatShortFileSize(context, row.bytes)
                        val size = Formatter.formatShortFileSize(context, row.size)
                        val progress = stringResource(R.string.phase3_amount, current, size)
                        Text(if (row.bytesPerSecond > 0) stringResource(R.string.phase3_speed, progress,
                            Formatter.formatShortFileSize(context, row.bytesPerSecond)) else progress,
                            style = MaterialTheme.typography.bodySmall.copy(fontFamily = TechnicalFont, fontFeatureSettings = "tnum"),
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (row.stage in listOf(TransferStage.PREPARING, TransferStage.WAITING, TransferStage.ACTIVE, TransferStage.PAUSED)) {
                        TextButton(onClick = { cancel(row.id) }) { Text(stringResource(R.string.lan_cancel)) }
                    }
                }
            }
        }
    }
}

private fun media(command: String, percent: Int? = null) {
    val data = JSONObject().put("command", command)
    percent?.let { data.put("volumePercent", it) }
    ExchangePort.send(MessageType.MEDIA_COMMAND, data)
}

@Composable
private fun MediaCard(item: PcMedia?) {
    var volume by remember { mutableFloatStateOf(item?.volume?.toFloat() ?: 0f) }
    var sliding by remember { mutableStateOf(false) }
    var sentAt by remember { mutableStateOf(0L) }
    val hasTrack = item?.title?.isNotBlank() == true || item?.playing == true
    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(stringResource(R.string.phase3_media), style = MaterialTheme.typography.titleMedium)
            Text(item?.title?.takeIf { it.isNotBlank() } ?: stringResource(R.string.phase3_no_media),
                style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            item?.artist?.takeIf { it.isNotBlank() }?.let {
                Text(it, maxLines = 1, overflow = TextOverflow.Ellipsis, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                MediaButton(R.drawable.ic_phase_prev, R.string.phase3_prev, hasTrack) { media("PREV") }
                MediaButton(if (item?.playing == true) R.drawable.ic_phase_pause else R.drawable.ic_phase_play,
                    if (item?.playing == true) R.string.phase3_pause else R.string.phase3_play, hasTrack) { media("PLAY_PAUSE") }
                MediaButton(R.drawable.ic_phase_next, R.string.phase3_next, hasTrack) { media("NEXT") }
                MediaButton(if (item?.muted == true) R.drawable.ic_phase_muted else R.drawable.ic_phase_sound,
                    if (item?.muted == true) R.string.phase3_unmute else R.string.phase3_mute, item != null) { media("MUTE_TOGGLE") }
            }
            val value = if (sliding) volume else item?.volume?.toFloat() ?: 0f
            Text(stringResource(R.string.phase3_volume, value.roundToInt()), style = MaterialTheme.typography.labelMedium)
            Slider(value = value, valueRange = 0f..100f, enabled = item != null,
                onValueChange = {
                    volume = it; sliding = true
                    val now = SystemClock.elapsedRealtime()
                    if (now - sentAt >= 50) { media("VOLUME_SET", it.roundToInt()); sentAt = now }
                },
                onValueChangeFinished = { media("VOLUME_SET", volume.roundToInt()); sliding = false })
        }
    }
}

@Composable
private fun MediaButton(icon: Int, label: Int, enabled: Boolean, click: () -> Unit) {
    val view = LocalView.current
    IconButton(onClick = { view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP); click() }, enabled = enabled) {
        Icon(painterResource(icon), stringResource(label), Modifier.size(20.dp))
    }
}

private fun input(kind: String, payload: JSONObject = JSONObject()) {
    ExchangePort.send(MessageType.INPUT_EVENT, payload.put("kind",kind))
}

private data class Shortcut(val label: Int, val icon: Int, val macro: String)
private val shortcuts = listOf(
    Shortcut(R.string.phase3_lock, R.drawable.ic_phase_lock, "LOCK_PC"),
    Shortcut(R.string.phase3_slide_prev, R.drawable.ic_phase_prev, "SLIDE_PREV"),
    Shortcut(R.string.phase3_slide_next, R.drawable.ic_phase_next, "SLIDE_NEXT"),
    Shortcut(R.string.phase3_mic, R.drawable.ic_phase_mic, "MUTE_MIC"),
    Shortcut(R.string.phase3_capture, R.drawable.ic_phase_capture, "SCREENSHOT"),
    Shortcut(R.string.phase3_calc, R.drawable.ic_phase_calc, "OPEN_CALC"),
)

@Composable
internal fun RemoteShortcuts(model: ConnectionViewModel) {
    val state by model.state.collectAsStateWithLifecycle()
    val view = LocalView.current
    Text(stringResource(R.string.shortcuts), style = MaterialTheme.typography.headlineLarge)
    if (state.phase != LanPhase.CONNECTED || !state.inputEnabled) {
        Text(stringResource(if (state.phase == LanPhase.CONNECTED) R.string.phase3_enable_pc else R.string.phase3_connect_shortcuts),
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        shortcuts.chunked(2).forEach { pair ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                pair.forEach { item ->
                    FilledTonalButton(modifier = Modifier.weight(1f), onClick = {
                        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                        input("MACRO",JSONObject().put("macroId",item.macro))
                    }) {
                        Column(Modifier.padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(painterResource(item.icon), null, Modifier.size(20.dp))
                            Text(stringResource(item.label))
                        }
                    }
                }
            }
        }
    }
}

private fun click(button: String) = input("MOUSE_CLICK", JSONObject().put("button", button))

@Composable
private fun Trackpad(close: () -> Unit) {
    var sensitivity by rememberSaveable { mutableFloatStateOf(1f) }
    val currentSensitivity by rememberUpdatedState(sensitivity)
    var keyboard by rememberSaveable { mutableStateOf(false) }
    val touch = LocalView.current
    AlertDialog(onDismissRequest = close,
        title = { Text(stringResource(R.string.phase3_trackpad)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (!keyboard) {
                    val shape = MaterialTheme.shapes.medium
                    Surface(modifier = Modifier.fillMaxWidth().height(172.dp).border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape),
                        shape = shape, color = MaterialTheme.colorScheme.surface) {
                        Box(Modifier.fillMaxWidth().pointerInput(Unit) {
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false)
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
                                        val offset = live.fold(Offset.Zero) { acc, change -> acc + change.position - change.previousPosition } / live.size.toFloat()
                                        motion += offset.getDistance()
                                        if (motion >= viewConfiguration.touchSlop) {
                                            if (fingers >= 2) scroll += offset.y else delta += offset
                                            event.changes.forEach { it.consume() }
                                            if (until - last >= 16) {
                                                last = until
                                                if (fingers >= 2) {
                                                    val ticks = (scroll / 34f).toInt()
                                                    if (ticks != 0) { input("SCROLL", JSONObject().put("dy", -ticks)); scroll -= ticks * 34 }
                                                } else {
                                                    val x = (delta.x * currentSensitivity).roundToInt()
                                                    val y = (delta.y * currentSensitivity).roundToInt()
                                                    if (x != 0 || y != 0) input("MOUSE_MOVE", JSONObject().put("dx",x).put("dy",y))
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
                        }, contentAlignment = Alignment.Center) {
                            Text(stringResource(R.string.phase3_gestures), style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(12.dp))
                        }
                    }
                    Text(stringResource(R.string.phase3_sensitivity), style = MaterialTheme.typography.labelMedium)
                    Slider(value = sensitivity, onValueChange = { sensitivity = it }, valueRange = .5f..2f)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { click("LEFT") }, modifier = Modifier.weight(1f)) { Text(stringResource(R.string.phase3_left)) }
                        OutlinedButton(onClick = { click("RIGHT") }, modifier = Modifier.weight(1f)) { Text(stringResource(R.string.phase3_right)) }
                    }
                }
                TextButton(onClick = { keyboard = !keyboard }) {
                    Text(stringResource(if (keyboard) R.string.phase3_trackpad else R.string.phase3_keyboard))
                }
                if (keyboard) RemoteText()
            }
        },
        confirmButton = { TextButton(onClick = close) { Text(stringResource(R.string.permission_done)) } })
}

@Composable
private fun RemoteText() {
    val anchor = "\u2060"
    val focus = remember { FocusRequester() }
    val ime = LocalSoftwareKeyboardController.current
    LaunchedEffect(focus) { focus.requestFocus(); ime?.show() }
    var field by remember { mutableStateOf(TextFieldValue(anchor,TextRange(1))) }
    var mirrored by remember { mutableStateOf("") }
    fun deliver(text: String) {
        val points = text.codePoints().toArray()
        points.toList().chunked(40).forEach { part ->
            input("KEY_TEXT",JSONObject().put("text",String(part.toIntArray(),0,part.size)))
        }
    }
    OutlinedTextField(field, { next ->
        val clean = next.text.replace(anchor,"").filterNot { it.isISOControl() && it != '\n' }.takeLast(1024)
        val removedAnchor = !next.text.contains(anchor)
        deliver(remoteTextEdit(mirrored, clean, removedAnchor))
        mirrored = clean
        // Keep the IME's composing range so it can replace the suffix it has already shown.
        field = if (next.composition != null) next else TextFieldValue(anchor + clean, TextRange(clean.length + 1))
    }, modifier = Modifier.fillMaxWidth().focusRequester(focus), label = { Text(stringResource(R.string.phase3_type)) },
        singleLine = true, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
        keyboardActions = KeyboardActions(onSend = { deliver("\n"); mirrored = ""; field = TextFieldValue(anchor,TextRange(1)) }))
}
