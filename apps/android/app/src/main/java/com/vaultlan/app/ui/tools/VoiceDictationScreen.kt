package com.vaultlan.app.ui.tools

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultBreadcrumbPath
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.components.VaultSwitch
import com.vaultlan.app.ui.theme.VaultTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

private fun sendKeyTextChunked(text: String) {
    if (text.isEmpty()) return
    var index = 0
    while (index < text.length) {
        val end = (index + 120).coerceAtMost(text.length)
        val chunk = text.substring(index, end)
        ExchangePort.send(MessageType.INPUT_EVENT, JSONObject().put("kind", "KEY_TEXT").put("text", chunk))
        index = end
    }
}

@Composable
internal fun VoiceDictationScreen(
    connected: Boolean,
    inputEnabled: Boolean,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors
    val scope = rememberCoroutineScope()

    val appLang = LocalConfiguration.current.locales[0].language.lowercase()
    val speechLocale = when (appLang) {
        "pt" -> "pt-BR"
        "es" -> "es-ES"
        else -> "en-US"
    }

    val engineAvailable = remember(context) { SpeechRecognizer.isRecognitionAvailable(context) }
    var hasMicPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED,
        )
    }
    var permissionDenied by rememberSaveable { mutableStateOf(false) }
    var listening by remember { mutableStateOf(false) }
    var continuousMode by rememberSaveable { mutableStateOf(false) }
    var partialText by remember { mutableStateOf("") }
    var lastFinalText by remember { mutableStateOf("") }
    var lastSentCount by remember { mutableIntStateOf(0) }
    var hasSentAny by remember { mutableStateOf(false) }

    val currentContinuous by rememberUpdatedState(continuousMode)
    val currentConnected by rememberUpdatedState(connected)
    val currentInputEnabled by rememberUpdatedState(inputEnabled)

    var recognizer by remember { mutableStateOf<SpeechRecognizer?>(null) }

    fun buildRecognizerIntent(): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, speechLocale)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, speechLocale)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
    }

    fun startListeningInternal() {
        val rec = recognizer ?: return
        if (!currentConnected || !currentInputEnabled) {
            toast.warning(context.getString(R.string.phase3_enable_pc))
            return
        }
        runCatching {
            partialText = ""
            rec.startListening(buildRecognizerIntent())
            listening = true
        }.onFailure {
            listening = false
            toast.error(context.getString(R.string.tools_voice_unavailable))
        }
    }

    fun stopListeningInternal() {
        listening = false
        partialText = ""
        runCatching { recognizer?.stopListening() }
        runCatching { recognizer?.cancel() }
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasMicPermission = granted
        permissionDenied = !granted
        if (granted) startListeningInternal()
    }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        hasMicPermission = granted
        if (granted) permissionDenied = false
    }

    DisposableEffect(context, engineAvailable) {
        val rec = if (engineAvailable) {
            runCatching { SpeechRecognizer.createSpeechRecognizer(context) }.getOrNull()
        } else {
            null
        }
        rec?.setRecognitionListener(
            object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    listening = true
                }

                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}

                override fun onEndOfSpeech() {
                    listening = false
                }

                override fun onError(error: Int) {
                    listening = false
                    partialText = ""
                    val restartable = error == SpeechRecognizer.ERROR_NO_MATCH ||
                        error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
                    if (currentContinuous && restartable && currentConnected && currentInputEnabled) {
                        scope.launch {
                            delay(250L)
                            if (currentContinuous) startListeningInternal()
                        }
                    } else if (!restartable && error != SpeechRecognizer.ERROR_CLIENT) {
                        toast.warning(context.getString(R.string.tools_voice_error))
                    }
                }

                override fun onResults(results: Bundle?) {
                    listening = false
                    val spoken = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        ?.trim()
                        .orEmpty()
                    partialText = ""
                    if (spoken.isNotEmpty() && currentConnected && currentInputEnabled) {
                        val payloadText = if (hasSentAny) " $spoken" else spoken
                        sendKeyTextChunked(payloadText)
                        lastFinalText = spoken
                        lastSentCount = payloadText.length
                        hasSentAny = true
                    }
                    if (currentContinuous && currentConnected && currentInputEnabled) {
                        scope.launch {
                            delay(220L)
                            if (currentContinuous) startListeningInternal()
                        }
                    }
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val live = partialResults
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        ?.trim()
                        .orEmpty()
                    if (live.isNotEmpty()) partialText = live
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            },
        )
        recognizer = rec
        onDispose {
            runCatching { rec?.cancel() }
            runCatching { rec?.destroy() }
            recognizer = null
        }
    }

    val infinite = rememberInfiniteTransition(label = "voice_pulse")
    val pulse by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1200, easing = FastOutSlowInEasing), RepeatMode.Restart),
        label = "voice_pulse_val",
    )

    Dialog(
        onDismissRequest = {
            stopListeningInternal()
            onClose()
        },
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
            // Top Bar
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultIconButton(
                    icon = R.drawable.ic_vault_arrow_back,
                    contentDescription = stringResource(R.string.ui_back),
                    onClick = {
                        stopListeningInternal()
                        onClose()
                    },
                    tint = colors.textPrimary,
                    backgroundColor = colors.surface,
                    size = 44.dp,
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.tools_voice_title),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = stringResource(R.string.tools_voice_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            if (!engineAvailable) {
                VaultCard(
                    elevated = true,
                    contentPadding = PaddingValues(18.dp),
                    borderColor = colors.warningBorder,
                ) {
                    Text(
                        text = stringResource(R.string.tools_voice_unavailable),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.textPrimary,
                    )
                }
                return@Column
            }

            if (permissionDenied && !hasMicPermission) {
                VaultCard(
                    elevated = true,
                    contentPadding = PaddingValues(18.dp),
                    borderColor = colors.warningBorder,
                ) {
                    Text(
                        text = stringResource(R.string.tools_voice_permission_title),
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                    )
                    Text(
                        text = stringResource(R.string.tools_voice_permission_body),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )
                    VaultBreadcrumbPath(
                        prefix = stringResource(R.string.ui_path_prefix_android),
                        segments = listOf(
                            stringResource(R.string.permission_path_settings),
                            stringResource(R.string.permission_path_apps),
                            stringResource(R.string.app_name),
                            stringResource(R.string.permission_path_permissions),
                            stringResource(R.string.permission_path_microphone),
                        ),
                    )
                    VaultButton(
                        text = stringResource(R.string.ui_qr_open_settings),
                        onClick = {
                            val intent = Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package", context.packageName, null),
                            )
                            runCatching { context.startActivity(intent) }
                        },
                        variant = VaultButtonVariant.Primary,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            // Center Stage: Live Transcript Preview + Pulsing Mic Button
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterVertically),
            ) {
                VaultCard(
                    contentPadding = PaddingValues(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = when {
                            partialText.isNotEmpty() -> partialText
                            lastFinalText.isNotEmpty() -> lastFinalText
                            listening -> stringResource(R.string.tools_voice_listening)
                            else -> stringResource(R.string.tools_voice_idle_hint)
                        },
                        style = MaterialTheme.typography.bodyLarge.copy(fontSize = 17.sp, lineHeight = 25.sp),
                        color = if (partialText.isNotEmpty() || lastFinalText.isNotEmpty()) colors.textPrimary else colors.textSecondary,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                Box(
                    modifier = Modifier.size(144.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    if (listening) {
                        Canvas(modifier = Modifier.fillMaxSize()) {
                            val center = Offset(size.width / 2f, size.height / 2f)
                            val minR = 44.dp.toPx()
                            val maxR = size.minDimension / 2f
                            val r1 = minR + (maxR - minR) * pulse
                            drawCircle(
                                color = colors.accent.copy(alpha = (1f - pulse) * 0.48f),
                                radius = r1,
                                center = center,
                                style = Stroke(width = 2.dp.toPx()),
                            )
                        }
                    }
                    Box(
                        modifier = Modifier
                            .size(84.dp)
                            .clip(CircleShape)
                            .background(if (listening) colors.accent else colors.surface)
                            .border(
                                width = 1.5.dp,
                                color = if (listening) colors.accent else colors.accentBorder,
                                shape = CircleShape,
                            )
                            .clickable(
                                role = Role.Button,
                                enabled = connected && inputEnabled,
                            ) {
                                view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                                if (listening) {
                                    continuousMode = false
                                    stopListeningInternal()
                                } else if (hasMicPermission) {
                                    startListeningInternal()
                                } else {
                                    micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                }
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_phase_mic),
                            contentDescription = stringResource(
                                if (listening) R.string.tools_voice_stop else R.string.tools_voice_start,
                            ),
                            tint = if (listening) colors.onAccent else colors.accent,
                            modifier = Modifier.size(34.dp),
                        )
                    }
                }

                Text(
                    text = stringResource(
                        if (listening) R.string.tools_voice_tap_stop else R.string.tools_voice_tap_start,
                    ),
                    style = MaterialTheme.typography.labelMedium,
                    color = if (listening) colors.accentText else colors.textSecondary,
                )
            }

            // Practical Bottom Controls: Enter, Undo Last Phrase & Continuous Mode
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    VaultButton(
                        text = stringResource(R.string.tools_voice_enter),
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            sendKeyTextChunked("\n")
                            hasSentAny = false
                            lastSentCount = 0
                        },
                        variant = VaultButtonVariant.Secondary,
                        compact = true,
                        enabled = connected && inputEnabled,
                        modifier = Modifier.weight(1f),
                    )
                    VaultButton(
                        text = stringResource(R.string.tools_voice_delete_last),
                        onClick = {
                            if (lastSentCount > 0) {
                                view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                                sendKeyTextChunked("\u0008".repeat(lastSentCount.coerceAtMost(240)))
                                lastSentCount = 0
                                lastFinalText = ""
                            }
                        },
                        variant = VaultButtonVariant.Secondary,
                        compact = true,
                        enabled = connected && inputEnabled && lastSentCount > 0,
                        modifier = Modifier.weight(1f),
                    )
                }

                VaultGroupedList {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 52.dp)
                            .toggleable(
                                value = continuousMode,
                                role = Role.Switch,
                                onValueChange = { enabled ->
                                    continuousMode = enabled
                                    if (!enabled && listening) stopListeningInternal()
                                },
                            )
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.tools_voice_continuous),
                                style = MaterialTheme.typography.titleSmall,
                                color = colors.textPrimary,
                            )
                            Text(
                                text = stringResource(R.string.tools_voice_continuous_hint),
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textSecondary,
                            )
                        }
                        VaultSwitch(checked = continuousMode, onCheckedChange = null)
                    }
                }
            }
        }
    }
}
