package com.vaultlan.app.ui.connection

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.os.Build
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultSectionHeader
import com.vaultlan.app.ui.components.VaultTextField
import com.vaultlan.app.ui.findActivity
import com.vaultlan.app.ui.theme.TechnicalFont
import com.vaultlan.app.ui.theme.VaultTheme

@Composable
fun ConnectionScreen(model: ConnectionViewModel) {
    val state by model.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val view = LocalView.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors

    var camera by rememberSaveable { mutableStateOf(false) }
    var cameraPermission by remember { mutableStateOf(context.canUseCamera()) }
    var manual by rememberSaveable { mutableStateOf(false) }
    var revoke by remember { mutableStateOf<TrustedComputer?>(null) }
    var confirmDisconnect by rememberSaveable { mutableStateOf(false) }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        cameraPermission = granted && context.canUseCamera()
        camera = cameraPermission
        if (!cameraPermission) {
            toast.warning(context.getString(R.string.lan_camera_denied))
        }
    }

    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME, lifecycle) {
        cameraPermission = context.canUseCamera()
        if (camera && !cameraPermission) {
            camera = false
            toast.warning(context.getString(R.string.lan_camera_denied))
        }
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
            // Section 1: Active Connection Card
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                VaultSectionHeader(title = stringResource(R.string.ui_section_session))
                VaultCard(elevated = true) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .background(colors.connectedSubtle, RoundedCornerShape(11.dp))
                                .border(1.dp, colors.connectedBorder, RoundedCornerShape(11.dp)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_vault_laptop),
                                contentDescription = null,
                                tint = colors.connected,
                                modifier = Modifier.size(22.dp),
                            )
                        }
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Text(
                                text = state.name.orEmpty(),
                                style = MaterialTheme.typography.titleMedium,
                                color = colors.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            VaultBadge(
                                text = stringResource(R.string.ui_tls_badge),
                                tone = VaultBadgeTone.Connected,
                                dot = true,
                            )
                            state.latencyMs?.let { latency ->
                                Text(
                                    text = stringResource(R.string.lan_latency, latency),
                                    style = MaterialTheme.typography.labelMedium.copy(
                                        fontFamily = TechnicalFont,
                                        fontFeatureSettings = "tnum",
                                    ),
                                    color = colors.textSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(1.dp)
                            .background(colors.border),
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.End,
                    ) {
                        VaultButton(
                            text = stringResource(R.string.lan_disconnect),
                            onClick = { confirmDisconnect = true },
                            variant = VaultButtonVariant.Secondary,
                            compact = true,
                            icon = R.drawable.ic_vault_unplug,
                        )
                    }
                }
            }

            // Sections 2 & 3: Quick Actions (Grid 2x2) + PC Media Player + Transfers
            ConnectedDashboardSections(model = model, state = state)
        } else {
            // DISCONNECTED STATE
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

            VaultCard(
                contentPadding = PaddingValues(14.dp),
                borderColor = if (state.phase == LanPhase.ERROR || state.phase == LanPhase.OFFLINE) colors.warningBorder else colors.border,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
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
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )
                }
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
                    VaultCard(elevated = true) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(42.dp)
                                    .background(colors.accentSubtle, RoundedCornerShape(10.dp))
                                    .border(1.dp, colors.accentBorder, RoundedCornerShape(10.dp)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    painter = painterResource(R.drawable.ic_vault_qr),
                                    contentDescription = null,
                                    tint = colors.accent,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = stringResource(R.string.lan_scan),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = colors.textPrimary,
                                )
                                Text(
                                    text = stringResource(R.string.ui_pairing_hero_hint),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textSecondary,
                                )
                            }
                        }

                        VaultButton(
                            text = stringResource(R.string.lan_scan),
                            onClick = {
                                cameraPermission = context.canUseCamera()
                                if (cameraPermission) {
                                    camera = true
                                } else if (runCatching { permission.launch(Manifest.permission.CAMERA) }.isFailure) {
                                    toast.warning(context.getString(R.string.lan_camera_denied))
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
                state.peers.forEach { peer ->
                    val isCurrent = state.phase == LanPhase.CONNECTED && state.name == peer.name
                    VaultCard(contentPadding = PaddingValues(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(38.dp)
                                    .background(
                                        if (isCurrent) colors.connectedSubtle else colors.elevated,
                                        RoundedCornerShape(9.dp),
                                    )
                                    .border(
                                        1.dp,
                                        if (isCurrent) colors.connectedBorder else colors.border,
                                        RoundedCornerShape(9.dp),
                                    ),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    painter = painterResource(R.drawable.ic_vault_laptop),
                                    contentDescription = null,
                                    tint = if (isCurrent) colors.connected else colors.textSecondary,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                Text(
                                    text = peer.name,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = colors.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (isCurrent) {
                                    Text(
                                        text = stringResource(R.string.lan_encrypted),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.connected,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(2.dp))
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

    // QR Code Camera Modal
    if (camera && cameraPermission) {
        VaultAlertDialog(
            title = stringResource(R.string.lan_scan),
            icon = R.drawable.ic_vault_qr,
            onDismissRequest = { camera = false },
            body = {
                Text(
                    text = stringResource(R.string.lan_camera_hint),
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textSecondary,
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .border(1.dp, colors.accentBorder, RoundedCornerShape(12.dp)),
                ) {
                    QrCamera(
                        modifier = Modifier.fillMaxWidth().aspectRatio(1f),
                        onResult = {
                            camera = false
                            model.scan(it)
                        },
                        onFailure = {
                            camera = false
                            toast.error(context.getString(R.string.lan_camera_unavailable))
                        },
                    )
                }
            },
            actions = {
                VaultButton(
                    text = stringResource(R.string.lan_cancel),
                    onClick = { camera = false },
                    variant = VaultButtonVariant.Secondary,
                    compact = true,
                )
            },
        )
    }

    // Manual Pairing Modal (IP, Port, PIN)
    if (manual) {
        ManualPairingDialog(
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
                            fontFamily = TechnicalFont,
                            fontFeatureSettings = "tnum",
                            fontWeight = FontWeight.Bold,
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
private fun ManualPairingDialog(
    onDismiss: () -> Unit,
    onConnect: (String, String, String) -> Unit,
) {
    var ip by rememberSaveable { mutableStateOf("") }
    var port by rememberSaveable { mutableStateOf("") }
    var pin by rememberSaveable { mutableStateOf("") }
    val colors = VaultTheme.colors

    VaultAlertDialog(
        title = stringResource(R.string.lan_manual_short),
        icon = R.drawable.ic_vault_key,
        onDismissRequest = onDismiss,
        body = {
            Text(
                text = stringResource(R.string.lan_manual_hint),
                style = MaterialTheme.typography.bodySmall,
                color = colors.textSecondary,
            )
            VaultTextField(
                value = ip,
                onValueChange = { ip = it.filter { ch -> ch in '0'..'9' || ch == '.' }.take(15) },
                label = stringResource(R.string.lan_ip),
                placeholder = "192.168.1.15",
                monospace = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
            )
            VaultTextField(
                value = port,
                onValueChange = { port = it.filter { ch -> ch in '0'..'9' }.take(5) },
                label = stringResource(R.string.lan_port),
                placeholder = "53317",
                monospace = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            )
            VaultTextField(
                value = pin,
                onValueChange = { pin = it.filter { ch -> ch in '0'..'9' }.take(6) },
                label = stringResource(R.string.lan_pin),
                placeholder = "000000",
                monospace = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            )
        },
        actions = {
            VaultButton(
                text = stringResource(R.string.lan_cancel),
                onClick = onDismiss,
                variant = VaultButtonVariant.Secondary,
                compact = true,
            )
            VaultButton(
                text = stringResource(R.string.lan_connect),
                onClick = { onConnect(ip, port, pin) },
                variant = VaultButtonVariant.Primary,
                enabled = ip.isNotBlank() && port.isNotBlank() && pin.length == 6,
                compact = true,
            )
        },
    )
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
