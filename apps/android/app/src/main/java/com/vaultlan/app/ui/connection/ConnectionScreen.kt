package com.vaultlan.app.ui.connection

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.vaultlan.app.R
import com.vaultlan.app.network.LanIssue
import com.vaultlan.app.network.LanPhase
import com.vaultlan.app.security.TrustedComputer
import com.vaultlan.app.ui.ConnectedDashboardSections
import com.vaultlan.app.ui.PermissionChecklist
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultAlertDialog
import com.vaultlan.app.ui.components.VaultBadge
import com.vaultlan.app.ui.components.VaultBadgeTone
import com.vaultlan.app.ui.components.VaultBreadcrumbPath
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultGroupedRow
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.components.VaultSectionHeader
import com.vaultlan.app.ui.components.VaultStatusDot
import com.vaultlan.app.ui.components.VaultTextField
import com.vaultlan.app.ui.findActivity
import com.vaultlan.app.ui.theme.JetBrainsMonoFamily
import com.vaultlan.app.ui.theme.VaultMonoStyle
import com.vaultlan.app.ui.theme.VaultTheme
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@Composable
fun ConnectionScreen(model: ConnectionViewModel) {
    val state by model.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val view = LocalView.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors

    var camera by rememberSaveable { mutableStateOf(false) }
    var cameraPermission by remember { mutableStateOf(context.canUseCamera()) }
    var cameraFailed by rememberSaveable { mutableStateOf(false) }
    var manual by rememberSaveable { mutableStateOf(false) }
    var revoke by remember { mutableStateOf<TrustedComputer?>(null) }
    var confirmDisconnect by rememberSaveable { mutableStateOf(false) }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        cameraPermission = granted && context.canUseCamera()
        cameraFailed = false
        camera = true
    }

    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME, lifecycle) {
        val granted = context.canUseCamera()
        if (granted && !cameraPermission) {
            cameraFailed = false
        }
        cameraPermission = granted
    }

    val credentials = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        model.authResult(result.resultCode == Activity.RESULT_OK)
    }

    val activity = context.findActivity() as? FragmentActivity
    val currentApproval by rememberUpdatedState(state.networkApproval)

    @Suppress("DEPRECATION")
    fun deviceCredential(): Boolean {
        val pending = currentApproval ?: return false
        val intent = context.getSystemService(KeyguardManager::class.java)?.createConfirmDeviceCredentialIntent(
            context.getString(R.string.lan_network_title),
            context.getString(R.string.lan_network_hint, pending.name),
        ) ?: return false
        credentials.launch(intent)
        return true
    }

    val launchCredential by rememberUpdatedState(::deviceCredential)
    val biometric = remember(activity, model) {
        activity?.let {
            BiometricPrompt(
                it,
                ContextCompat.getMainExecutor(context),
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        model.authResult(true)
                    }

                    override fun onAuthenticationError(code: Int, message: CharSequence) {
                        if (code != BiometricPrompt.ERROR_NEGATIVE_BUTTON || !runCatching(launchCredential).getOrDefault(false)) {
                            model.cancelApproval()
                        }
                    }
                },
            )
        }
    }

    var lastIssue by remember { mutableStateOf<LanIssue?>(null) }
    LaunchedEffect(state.issue) {
        if (state.issue != null && state.issue != lastIssue) {
            toast.warning(context.getString(issueText(state.issue!!)))
        }
        lastIssue = state.issue
    }

    Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
        Text(
            text = stringResource(R.string.connection),
            style = MaterialTheme.typography.headlineMedium,
            color = colors.textPrimary,
            modifier = Modifier.semantics { heading() },
        )

        if (state.phase == LanPhase.CONNECTED) {
            // Section 1: Clean System-Status Active Session Header (no heavy card wrapper)
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                VaultSectionHeader(title = stringResource(R.string.ui_section_session))
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = state.name.orEmpty(),
                        style = MaterialTheme.typography.headlineSmall,
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            VaultBadge(
                                text = stringResource(R.string.ui_tls_badge),
                                tone = VaultBadgeTone.Connected,
                                dot = true,
                            )
                            state.latencyMs?.let { latency ->
                                Text(
                                    text = stringResource(R.string.lan_latency, latency),
                                    style = VaultMonoStyle.copy(fontSize = 12.5.sp),
                                    color = colors.textSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                        VaultButton(
                            text = stringResource(R.string.lan_disconnect),
                            onClick = { confirmDisconnect = true },
                            variant = VaultButtonVariant.Secondary,
                            compact = true,
                            icon = R.drawable.ic_vault_unplug,
                        )
                    }
                }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp)
                        .height(1.dp)
                        .background(colors.divider),
                )
            }

            // Sections 2 & 3: Quick Settings Tiles (2x2) + Native PC Media Player + Transfers
            ConnectedDashboardSections(model = model, state = state)
        } else {
            // DISCONNECTED STATE — Clean inline system status (no card wrapper)
            val statusText = when (state.phase) {
                LanPhase.STARTING -> stringResource(R.string.lan_starting)
                LanPhase.OFFLINE -> stringResource(R.string.lan_offline)
                LanPhase.CONNECTING -> stringResource(R.string.lan_connecting)
                LanPhase.VERIFYING -> stringResource(R.string.lan_verifying)
                LanPhase.AWAITING_NETWORK_TRUST -> stringResource(R.string.lan_network_waiting)
                LanPhase.ERROR -> stringResource(R.string.lan_issue_unavailable)
                LanPhase.SEARCHING -> stringResource(
                    if (state.peers.isEmpty()) R.string.connection_description else R.string.lan_searching,
                )
                LanPhase.CONNECTED -> ""
            }
            val statusTone = when (state.phase) {
                LanPhase.ERROR, LanPhase.OFFLINE -> VaultBadgeTone.Warning
                LanPhase.CONNECTING, LanPhase.VERIFYING -> VaultBadgeTone.Accent
                else -> VaultBadgeTone.Neutral
            }

            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                VaultBadge(
                    text = stringResource(
                        when (state.phase) {
                            LanPhase.OFFLINE -> R.string.phase4_offline
                            LanPhase.CONNECTING, LanPhase.VERIFYING -> R.string.lan_connecting
                            else -> R.string.ui_status_standby
                        },
                    ),
                    tone = statusTone,
                    dot = true,
                    pulse = state.phase in listOf(LanPhase.STARTING, LanPhase.SEARCHING, LanPhase.CONNECTING),
                )
                Text(
                    text = statusText,
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
                if (state.phase == LanPhase.ERROR) {
                    VaultButton(
                        text = stringResource(R.string.lan_retry),
                        onClick = model::start,
                        variant = VaultButtonVariant.Secondary,
                        compact = true,
                        icon = R.drawable.ic_vault_refresh,
                    )
                }
            }

            val canPair = state.phase in listOf(LanPhase.SEARCHING, LanPhase.AWAITING_NETWORK_TRUST)
            if (canPair) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    VaultSectionHeader(title = stringResource(R.string.ui_section_pairing))
                    VaultCard(
                        elevated = true,
                        contentPadding = PaddingValues(18.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_vault_qr),
                                contentDescription = null,
                                tint = colors.accent,
                                modifier = Modifier.size(26.dp),
                            )
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = stringResource(R.string.lan_scan),
                                    style = MaterialTheme.typography.titleLarge.copy(fontSize = 18.sp),
                                    color = colors.textPrimary,
                                )
                                Text(
                                    text = stringResource(R.string.ui_pairing_hero_hint),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textSecondary,
                                )
                            }
                        }

                        Spacer(Modifier.height(2.dp))

                        VaultButton(
                            text = stringResource(R.string.lan_scan),
                            onClick = {
                                cameraPermission = context.canUseCamera()
                                cameraFailed = false
                                if (cameraPermission) {
                                    camera = true
                                } else if (runCatching { permission.launch(Manifest.permission.CAMERA) }.isFailure) {
                                    camera = true
                                }
                            },
                            variant = VaultButtonVariant.Primary,
                            icon = R.drawable.ic_vault_qr,
                            modifier = Modifier.fillMaxWidth(),
                        )

                        VaultButton(
                            text = stringResource(R.string.lan_manual_short),
                            onClick = { manual = true },
                            variant = VaultButtonVariant.Secondary,
                            icon = R.drawable.ic_vault_key,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }

            // Transfers remain visible even if reconnecting after a drop
            ConnectedDashboardSections(model = model, state = state)
        }

        PermissionChecklist()

        if (state.peers.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                VaultSectionHeader(title = stringResource(R.string.ui_section_saved_pcs))
                VaultGroupedList {
                    state.peers.forEachIndexed { idx, peer ->
                        val isCurrent = state.phase == LanPhase.CONNECTED && state.name == peer.name
                        if (idx > 0) {
                            VaultGroupedDivider(startIndent = 16.dp)
                        }
                        VaultGroupedRow(
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
                        ) {
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(
                                    text = peer.name,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = colors.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (isCurrent) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        VaultStatusDot(color = colors.connected, size = 6.dp)
                                        Text(
                                            text = stringResource(R.string.lan_encrypted),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.connectedText,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                            }
                            Spacer(Modifier.height(4.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                            ) {
                                if (state.phase != LanPhase.CONNECTED) {
                                    VaultButton(
                                        text = stringResource(R.string.lan_connect),
                                        onClick = { model.select(peer.id) },
                                        variant = VaultButtonVariant.Secondary,
                                        compact = true,
                                    )
                                }
                                VaultButton(
                                    text = stringResource(R.string.lan_revoke),
                                    onClick = { revoke = peer },
                                    variant = VaultButtonVariant.DangerSubtle,
                                    compact = true,
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    // Full-Screen QR Code Camera Overlay (with geometric Vault Orange viewfinder & error/permission fallback)
    if (camera) {
        QrScannerOverlay(
            hasPermission = cameraPermission,
            cameraFailed = cameraFailed,
            onDismiss = {
                camera = false
                cameraFailed = false
            },
            onResult = { decoded ->
                camera = false
                cameraFailed = false
                model.scan(decoded)
            },
            onFailure = {
                cameraFailed = true
            },
            onOpenManual = {
                camera = false
                cameraFailed = false
                manual = true
            },
            onOpenSettings = {
                val intent = Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", context.packageName, null),
                )
                if (runCatching { context.startActivity(intent) }.isFailure) {
                    toast.error(context.getString(R.string.permission_settings_failed))
                }
            },
        )
    }

    // Manual Pairing Bottom Sheet (IP, Port, PIN with live validation & shake)
    if (manual) {
        ManualPairingSheet(
            onDismiss = { manual = false },
            onConnect = { ip, port, pin ->
                manual = false
                model.manual(ip, port, pin)
            },
        )
    }

    // SAS 6-Digit Confirmation Modal
    state.confirmation?.let { confirmation ->
        VaultAlertDialog(
            title = stringResource(R.string.lan_match_title),
            icon = R.drawable.ic_vault_shield_check,
            dismissOnClickOutside = !confirmation.accepted,
            onDismissRequest = { if (!confirmation.accepted) model.confirm(confirmation.sessionId, false) },
            body = {
                Text(
                    text = stringResource(R.string.lan_match_hint, confirmation.name),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(colors.canvas, RoundedCornerShape(12.dp))
                        .border(1.dp, colors.borderStrong, RoundedCornerShape(12.dp))
                        .padding(vertical = 18.dp, horizontal = 12.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = confirmation.sas,
                        style = MaterialTheme.typography.headlineLarge.copy(
                            fontFamily = JetBrainsMonoFamily,
                            fontFeatureSettings = "tnum",
                            fontWeight = FontWeight.Medium,
                            letterSpacing = 4.sp,
                        ),
                        color = colors.textPrimary,
                        textAlign = TextAlign.Center,
                    )
                }
                if (confirmation.accepted) {
                    Text(
                        text = stringResource(R.string.lan_waiting_pc),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.accentText,
                    )
                }
            },
            actions = {
                VaultButton(
                    text = stringResource(R.string.lan_decline),
                    onClick = { model.confirm(confirmation.sessionId, false) },
                    variant = VaultButtonVariant.Secondary,
                    enabled = !confirmation.accepted,
                    compact = true,
                )
                VaultButton(
                    text = stringResource(R.string.lan_confirm),
                    onClick = {
                        val feedback = if (Build.VERSION.SDK_INT >= 30) {
                            HapticFeedbackConstants.CONFIRM
                        } else {
                            HapticFeedbackConstants.VIRTUAL_KEY
                        }
                        view.performHapticFeedback(feedback)
                        model.confirm(confirmation.sessionId, true)
                    },
                    variant = VaultButtonVariant.Primary,
                    enabled = !confirmation.accepted,
                    compact = true,
                )
            },
        )
    }

    // Network Trust Prompt -> Native Android BiometricPrompt
    state.networkApproval?.let { approval ->
        val title = stringResource(R.string.lan_network_title)
        val description = stringResource(R.string.lan_network_hint, approval.name)
        val useCredential = stringResource(R.string.lan_use_device_credential)
        VaultAlertDialog(
            title = title,
            icon = R.drawable.ic_vault_shield_check,
            onDismissRequest = { model.declineNetwork(approval) },
            body = {
                Text(
                    text = description,
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
            },
            actions = {
                VaultButton(
                    text = stringResource(R.string.lan_cancel),
                    onClick = { model.declineNetwork(approval) },
                    variant = VaultButtonVariant.Secondary,
                    compact = true,
                )
                VaultButton(
                    text = stringResource(R.string.lan_verify_identity),
                    onClick = {
                        model.setApproval(approval)
                        val started = runCatching {
                            if (Build.VERSION.SDK_INT >= 30 && biometric != null) {
                                biometric.authenticate(
                                    BiometricPrompt.PromptInfo.Builder()
                                        .setTitle(title)
                                        .setSubtitle(description)
                                        .setAllowedAuthenticators(BIOMETRIC_STRONG or DEVICE_CREDENTIAL)
                                        .build(),
                                )
                                true
                            } else {
                                val supportsStrong = BiometricManager.from(context)
                                    .canAuthenticate(BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS
                                if (supportsStrong && biometric != null) {
                                    biometric.authenticate(
                                        BiometricPrompt.PromptInfo.Builder()
                                            .setTitle(title)
                                            .setSubtitle(description)
                                            .setAllowedAuthenticators(BIOMETRIC_STRONG)
                                            .setNegativeButtonText(useCredential)
                                            .build(),
                                    )
                                    true
                                } else {
                                    deviceCredential()
                                }
                            }
                        }.getOrDefault(false)
                        if (!started) {
                            model.cancelApproval()
                            toast.warning(context.getString(R.string.lan_auth_unavailable))
                            model.declineNetwork(approval)
                        }
                    },
                    variant = VaultButtonVariant.Primary,
                    compact = true,
                )
            },
        )
    }

    // Disconnect Confirmation Dialog
    if (confirmDisconnect && state.phase == LanPhase.CONNECTED) {
        val pcName = state.name.orEmpty()
        VaultAlertDialog(
            title = stringResource(R.string.ui_disconnect_title),
            icon = R.drawable.ic_vault_unplug,
            dangerIcon = true,
            onDismissRequest = { confirmDisconnect = false },
            body = {
                Text(
                    text = stringResource(R.string.ui_disconnect_body, pcName),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
            },
            actions = {
                VaultButton(
                    text = stringResource(R.string.lan_cancel),
                    onClick = { confirmDisconnect = false },
                    variant = VaultButtonVariant.Secondary,
                    compact = true,
                )
                VaultButton(
                    text = stringResource(R.string.lan_disconnect),
                    onClick = {
                        confirmDisconnect = false
                        model.disconnect()
                        toast.info(context.getString(R.string.ui_toast_disconnected))
                    },
                    variant = VaultButtonVariant.DangerSubtle,
                    compact = true,
                )
            },
        )
    }

    // Revoke Saved PC Confirmation Dialog
    revoke?.let { peer ->
        VaultAlertDialog(
            title = stringResource(R.string.lan_revoke),
            icon = R.drawable.ic_vault_trash,
            dangerIcon = true,
            onDismissRequest = { revoke = null },
            body = {
                Text(
                    text = stringResource(R.string.lan_revoke_hint, peer.name),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                )
            },
            actions = {
                VaultButton(
                    text = stringResource(R.string.lan_cancel),
                    onClick = { revoke = null },
                    variant = VaultButtonVariant.Secondary,
                    compact = true,
                )
                VaultButton(
                    text = stringResource(R.string.lan_revoke),
                    onClick = {
                        model.revoke(peer.id)
                        revoke = null
                        toast.success(context.getString(R.string.ui_toast_revoked, peer.name))
                    },
                    variant = VaultButtonVariant.DangerSubtle,
                    compact = true,
                )
            },
        )
    }
}

@Composable
private fun QrScannerOverlay(
    hasPermission: Boolean,
    cameraFailed: Boolean,
    onDismiss: () -> Unit,
    onResult: (String) -> Unit,
    onFailure: () -> Unit,
    onOpenManual: () -> Unit,
    onOpenSettings: () -> Unit,
) {
    val colors = VaultTheme.colors
    val infinite = rememberInfiniteTransition(label = "qr_brackets")
    val bracketAlpha by infinite.animateFloat(
        initialValue = 0.72f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1100, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "qr_brackets_alpha",
    )

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
        ),
    ) {
        if (hasPermission && !cameraFailed) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black),
            ) {
                QrCamera(
                    modifier = Modifier.fillMaxSize(),
                    onResult = onResult,
                    onFailure = onFailure,
                )

                // Translucent dark scrim with clear viewfinder window & Vault Orange corner brackets
                Canvas(
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen),
                ) {
                    val boxSize = minOf(size.width * 0.72f, 260.dp.toPx())
                    val left = (size.width - boxSize) / 2f
                    val top = (size.height - boxSize) / 2f - 20.dp.toPx()
                    val corner = 18.dp.toPx()

                    drawRect(color = Color.Black.copy(alpha = 0.62f))
                    drawRoundRect(
                        color = Color.Transparent,
                        topLeft = Offset(left, top),
                        size = Size(boxSize, boxSize),
                        cornerRadius = CornerRadius(corner, corner),
                        blendMode = BlendMode.Clear,
                    )

                    val stroke = 3.5.dp.toPx()
                    val arm = 30.dp.toPx()
                    val accent = Color(0xFFF97316).copy(alpha = bracketAlpha)
                    val right = left + boxSize
                    val bottom = top + boxSize

                    // Top-left
                    drawLine(accent, Offset(left, top + arm), Offset(left, top), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(left, top), Offset(left + arm, top), stroke, StrokeCap.Round)
                    // Top-right
                    drawLine(accent, Offset(right - arm, top), Offset(right, top), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(right, top), Offset(right, top + arm), stroke, StrokeCap.Round)
                    // Bottom-left
                    drawLine(accent, Offset(left, bottom - arm), Offset(left, bottom), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(left, bottom), Offset(left + arm, bottom), stroke, StrokeCap.Round)
                    // Bottom-right
                    drawLine(accent, Offset(right - arm, bottom), Offset(right, bottom), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(right, bottom), Offset(right, bottom - arm), stroke, StrokeCap.Round)
                }

                // Clean Top Bar
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .align(Alignment.TopCenter)
                        .statusBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = stringResource(R.string.lan_scan),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 19.sp),
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    VaultIconButton(
                        icon = R.drawable.ic_vault_close,
                        contentDescription = stringResource(R.string.ui_close),
                        onClick = onDismiss,
                        tint = Color.White,
                        backgroundColor = Color.Black.copy(alpha = 0.48f),
                        size = 44.dp,
                    )
                }

                // Bottom Guidance + Manual Switch
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(horizontal = 24.dp, vertical = 28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Text(
                        text = stringResource(R.string.lan_camera_hint),
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.88f),
                        textAlign = TextAlign.Center,
                    )
                    VaultButton(
                        text = stringResource(R.string.ui_qr_enter_manual),
                        onClick = onOpenManual,
                        variant = VaultButtonVariant.Secondary,
                        icon = R.drawable.ic_vault_key,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        } else {
            // Permission Denied / Camera Unavailable Branded Fallback with Exact Android Path
            val appName = stringResource(R.string.app_name)
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .background(colors.canvas)
                    .statusBarsPadding()
                    .navigationBarsPadding()
                    .padding(horizontal = 20.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = stringResource(R.string.lan_scan),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 19.sp),
                        color = colors.textPrimary,
                        modifier = Modifier.weight(1f),
                    )
                    VaultIconButton(
                        icon = R.drawable.ic_vault_close,
                        contentDescription = stringResource(R.string.ui_close),
                        onClick = onDismiss,
                        tint = colors.textPrimary,
                        backgroundColor = colors.surface,
                        size = 44.dp,
                    )
                }

                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_vault_alert),
                        contentDescription = null,
                        tint = colors.warning,
                        modifier = Modifier.size(32.dp),
                    )
                    Text(
                        text = stringResource(
                            if (!hasPermission) R.string.ui_qr_permission_title else R.string.lan_scan,
                        ),
                        style = MaterialTheme.typography.headlineSmall,
                        color = colors.textPrimary,
                    )
                    Text(
                        text = stringResource(
                            if (!hasPermission) R.string.lan_camera_denied else R.string.lan_camera_unavailable,
                        ),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.textSecondary,
                    )
                    if (!hasPermission) {
                        VaultBreadcrumbPath(
                            prefix = stringResource(R.string.ui_path_prefix_android),
                            segments = listOf(
                                stringResource(R.string.permission_path_settings),
                                stringResource(R.string.permission_path_apps),
                                appName,
                                stringResource(R.string.permission_path_permissions),
                                stringResource(R.string.permission_path_camera),
                            ),
                        )
                    }
                }

                Column(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (!hasPermission) {
                        VaultButton(
                            text = stringResource(R.string.ui_qr_open_settings),
                            onClick = onOpenSettings,
                            variant = VaultButtonVariant.Primary,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    VaultButton(
                        text = stringResource(R.string.ui_qr_enter_manual),
                        onClick = onOpenManual,
                        variant = if (!hasPermission) VaultButtonVariant.Secondary else VaultButtonVariant.Primary,
                        icon = R.drawable.ic_vault_key,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

private fun isValidIpv4(raw: String): Boolean {
    val parts = raw.trim().split('.')
    if (parts.size != 4) return false
    return parts.all { part ->
        part.isNotEmpty() && part.length <= 3 && part.all(Char::isDigit) && part.toIntOrNull() in 0..255
    }
}

private fun isValidPort(raw: String): Boolean = raw.trim().toIntOrNull() in 1024..65535

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ManualPairingSheet(
    onDismiss: () -> Unit,
    onConnect: (String, String, String) -> Unit,
) {
    var ip by rememberSaveable { mutableStateOf("") }
    var port by rememberSaveable { mutableStateOf("") }
    var pin by rememberSaveable { mutableStateOf("") }
    var attempted by rememberSaveable { mutableStateOf(false) }

    val colors = VaultTheme.colors
    val view = LocalView.current
    val focusManager = LocalFocusManager.current
    val scope = rememberCoroutineScope()
    val shakeX = remember { Animatable(0f) }
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    val ipError = if (attempted && !isValidIpv4(ip)) stringResource(R.string.ui_manual_error_ip) else null
    val portError = if (attempted && !isValidPort(port)) stringResource(R.string.ui_manual_error_port) else null
    val pinError = if (attempted && pin.length != 6) stringResource(R.string.ui_manual_error_pin) else null

    fun submit() {
        attempted = true
        if (isValidIpv4(ip) && isValidPort(port) && pin.length == 6) {
            onConnect(ip.trim(), port.trim(), pin.trim())
        } else {
            val reject = if (Build.VERSION.SDK_INT >= 30) {
                HapticFeedbackConstants.REJECT
            } else {
                HapticFeedbackConstants.LONG_PRESS
            }
            view.performHapticFeedback(reject)
            scope.launch {
                listOf(-12f, 12f, -8f, 8f, -4f, 0f).forEach { offset ->
                    shakeX.animateTo(offset, tween(durationMillis = 36))
                }
            }
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp),
        containerColor = colors.surface,
        contentColor = colors.textPrimary,
        scrimColor = Color.Black.copy(alpha = 0.58f),
        dragHandle = {
            Box(
                modifier = Modifier
                    .padding(top = 12.dp, bottom = 6.dp)
                    .size(width = 36.dp, height = 4.dp)
                    .clip(CircleShape)
                    .background(colors.borderStrong),
            )
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .offset { IntOffset(shakeX.value.roundToInt(), 0) }
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_vault_key),
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(22.dp),
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.lan_manual_short),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 19.sp),
                        color = colors.textPrimary,
                    )
                    Text(
                        text = stringResource(R.string.lan_manual_hint),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )
                }
            }

            VaultTextField(
                value = ip,
                onValueChange = { ip = it.filter { ch -> ch in '0'..'9' || ch == '.' }.take(15) },
                label = stringResource(R.string.lan_ip),
                placeholder = "192.168.1.15",
                error = ipError,
                monospace = true,
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Uri,
                    imeAction = ImeAction.Next,
                ),
                keyboardActions = KeyboardActions(
                    onNext = { focusManager.moveFocus(FocusDirection.Down) },
                ),
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultTextField(
                    value = port,
                    onValueChange = { port = it.filter { ch -> ch in '0'..'9' }.take(5) },
                    label = stringResource(R.string.lan_port),
                    placeholder = "53317",
                    error = portError,
                    monospace = true,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Number,
                        imeAction = ImeAction.Next,
                    ),
                    keyboardActions = KeyboardActions(
                        onNext = { focusManager.moveFocus(FocusDirection.Next) },
                    ),
                    modifier = Modifier.weight(1f),
                )
                VaultTextField(
                    value = pin,
                    onValueChange = { pin = it.filter { ch -> ch in '0'..'9' }.take(6) },
                    label = stringResource(R.string.lan_pin),
                    placeholder = "000000",
                    error = pinError,
                    monospace = true,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Number,
                        imeAction = ImeAction.Done,
                    ),
                    keyboardActions = KeyboardActions(
                        onDone = { submit() },
                    ),
                    modifier = Modifier.weight(1f),
                )
            }

            Spacer(Modifier.height(2.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultButton(
                    text = stringResource(R.string.lan_cancel),
                    onClick = onDismiss,
                    variant = VaultButtonVariant.Secondary,
                    modifier = Modifier.weight(1f),
                )
                VaultButton(
                    text = stringResource(R.string.lan_connect),
                    onClick = ::submit,
                    variant = VaultButtonVariant.Primary,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

private fun issueText(issue: LanIssue): Int = when (issue) {
    LanIssue.INVALID -> R.string.lan_issue_invalid
    LanIssue.EXPIRED -> R.string.lan_issue_expired
    LanIssue.DECLINED -> R.string.lan_issue_declined
    LanIssue.BUSY -> R.string.lan_issue_busy
    LanIssue.PAIR_REQUIRED -> R.string.lan_issue_pair_required
    LanIssue.REVOKED -> R.string.lan_issue_revoked
    LanIssue.DISCONNECTED -> R.string.lan_issue_disconnected
    LanIssue.UNAVAILABLE -> R.string.lan_issue_unavailable
}
