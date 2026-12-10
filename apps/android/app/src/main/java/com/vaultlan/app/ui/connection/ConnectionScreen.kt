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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import com.vaultlan.app.ui.theme.VaultOutlinedButton as OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import com.vaultlan.app.ui.theme.VaultTextButton as TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.vaultlan.app.ui.theme.TechnicalFont
import com.vaultlan.app.ui.theme.readableAccent
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.vaultlan.app.R
import com.vaultlan.app.ui.PermissionChecklist
import com.vaultlan.app.ui.findActivity
import com.vaultlan.app.network.AndroidClipboard
import com.vaultlan.app.transferMessage
import com.vaultlan.app.network.LanIssue
import com.vaultlan.app.network.LanPhase
import com.vaultlan.app.security.TrustedComputer


@OptIn(ExperimentalMaterial3Api::class, androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun ConnectionScreen(model: ConnectionViewModel) {
    val state by model.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val view = LocalView.current
    var camera by rememberSaveable { mutableStateOf(false) }
    var cameraPermission by remember { mutableStateOf(context.canUseCamera()) }
    var manual by rememberSaveable { mutableStateOf(false) }
    var localIssue by rememberSaveable { mutableStateOf<Int?>(null) }
    var revoke by remember { mutableStateOf<TrustedComputer?>(null) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        cameraPermission = granted && context.canUseCamera()
        camera = cameraPermission
        if (!cameraPermission) localIssue = R.string.lan_camera_denied
    }
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current
    androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_RESUME, lifecycle) {
        cameraPermission = context.canUseCamera()
        if (camera && !cameraPermission) {
            camera = false
            localIssue = R.string.lan_camera_denied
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
            context.getString(R.string.lan_network_title), context.getString(R.string.lan_network_hint, pending.name),
        ) ?: return false
        credentials.launch(intent)
        return true
    }
    val launchCredential by rememberUpdatedState(::deviceCredential)
    val biometric = remember(activity, model) {
        activity?.let {
            BiometricPrompt(it, ContextCompat.getMainExecutor(context), object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { model.authResult(true) }
                override fun onAuthenticationError(code: Int, message: CharSequence) {
                    if (code != BiometricPrompt.ERROR_NEGATIVE_BUTTON || !runCatching(launchCredential).getOrDefault(false)) {
                        model.cancelApproval()
                    }
                }
            })
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(stringResource(R.string.connection), style = MaterialTheme.typography.headlineLarge,
            modifier = Modifier.semantics { heading() })
        Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val status = when (state.phase) {
                    LanPhase.STARTING -> stringResource(R.string.lan_starting)
                    LanPhase.OFFLINE -> stringResource(R.string.lan_offline)
                    LanPhase.CONNECTING -> stringResource(R.string.lan_connecting)
                    LanPhase.VERIFYING -> stringResource(R.string.lan_verifying)
                    LanPhase.AWAITING_NETWORK_TRUST -> stringResource(R.string.lan_network_waiting)
                    LanPhase.CONNECTED -> stringResource(R.string.lan_connected_to, state.name.orEmpty())
                    LanPhase.ERROR -> stringResource(R.string.lan_issue_unavailable)
                    LanPhase.SEARCHING -> stringResource(if (state.peers.isEmpty()) R.string.connection_description else R.string.lan_searching)
                }
                Text(status, style = MaterialTheme.typography.titleMedium)
                if (state.phase == LanPhase.CONNECTED) {
                    Text(stringResource(R.string.lan_encrypted), color = readableAccent())
                    state.latencyMs?.let {
                        Text(stringResource(R.string.lan_latency, it), fontFamily = TechnicalFont,
                            style = MaterialTheme.typography.bodyMedium.copy(fontFeatureSettings = "tnum"))
                    }
                    OutlinedButton(onClick = {
                        localIssue = transferMessage(AndroidClipboard.sendCopied(context))
                    }) { Text(stringResource(R.string.exchange_send_clip)) }
                    OutlinedButton(onClick = model::disconnect) { Text(stringResource(R.string.lan_disconnect)) }
                }
            }
        }
        (localIssue ?: state.issue?.let(::issueText))?.let {
            Text(stringResource(it), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (state.phase == LanPhase.ERROR) {
            OutlinedButton(onClick = model::start) { Text(stringResource(R.string.lan_retry)) }
        }
        val canPair = state.phase in listOf(LanPhase.SEARCHING, LanPhase.AWAITING_NETWORK_TRUST)
        if (canPair) {
            Button(onClick = {
                localIssue = null
                cameraPermission = context.canUseCamera()
                if (cameraPermission) {
                    camera = true
                } else if (runCatching { permission.launch(Manifest.permission.CAMERA) }.isFailure) {
                    localIssue = R.string.lan_camera_denied
                }
            }) { Text(stringResource(R.string.lan_scan)) }
            OutlinedButton(onClick = { localIssue = null; manual = true }) { Text(stringResource(R.string.lan_manual)) }
        }
        com.vaultlan.app.ui.PhaseThreeConnection(model, state)
        PermissionChecklist()
        if (state.peers.isNotEmpty()) {
            Text(stringResource(R.string.lan_saved), style = MaterialTheme.typography.titleLarge)
            state.peers.forEach { peer ->
                Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
                    Column(Modifier.fillMaxWidth().padding(12.dp)) {
                        Text(peer.name, style = MaterialTheme.typography.titleMedium)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TextButton(onClick = { model.select(peer.id) }, enabled = state.phase != LanPhase.CONNECTED) {
                                Text(stringResource(R.string.lan_connect))
                            }
                            TextButton(onClick = { revoke = peer }) { Text(stringResource(R.string.lan_revoke)) }
                        }
                    }
                }
            }
        }
    }

    if (camera && cameraPermission) {
        AlertDialog(
            onDismissRequest = { camera = false },
            title = { Text(stringResource(R.string.lan_scan)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(stringResource(R.string.lan_camera_hint))
                    QrCamera(Modifier.fillMaxWidth().aspectRatio(1f), onResult = {
                        camera = false
                        model.scan(it)
                    }, onFailure = {
                        camera = false
                        localIssue = R.string.lan_camera_unavailable
                    })
                }
            },
            confirmButton = { TextButton(onClick = { camera = false }) { Text(stringResource(R.string.lan_cancel)) } },
        )
    }
    if (manual) {
        ModalBottomSheet(onDismissRequest = { manual = false }) {
            ManualPairing { ip, port, pin ->
                manual = false
                model.manual(ip, port, pin)
            }
        }
    }

    state.confirmation?.let { confirmation ->
        AlertDialog(
            onDismissRequest = { if (!confirmation.accepted) model.confirm(confirmation.sessionId, false) },
            title = { Text(stringResource(R.string.lan_match_title)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(stringResource(R.string.lan_match_hint, confirmation.name))
                    Text(confirmation.sas, style = MaterialTheme.typography.headlineLarge.copy(fontFeatureSettings = "tnum"),
                        fontFamily = TechnicalFont)
                    if (confirmation.accepted) Text(stringResource(R.string.lan_waiting_pc))
                }
            },
            dismissButton = {
                TextButton(onClick = { model.confirm(confirmation.sessionId, false) }, enabled = !confirmation.accepted) {
                    Text(stringResource(R.string.lan_decline))
                }
            },
            confirmButton = {
                Button(onClick = {
                    val feedback = if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
                    view.performHapticFeedback(feedback)
                    model.confirm(confirmation.sessionId, true)
                }, enabled = !confirmation.accepted) { Text(stringResource(R.string.lan_confirm)) }
            },
        )
    }

    state.networkApproval?.let { approval ->
        val title = stringResource(R.string.lan_network_title)
        val description = stringResource(R.string.lan_network_hint, approval.name)
        val useCredential = stringResource(R.string.lan_use_device_credential)
        AlertDialog(
            onDismissRequest = { model.declineNetwork(approval) },
            title = { Text(title) },
            text = { Text(description) },
            confirmButton = {
                Button(onClick = {
                    model.setApproval(approval)
                    val started = runCatching {
                        if (Build.VERSION.SDK_INT >= 30 && biometric != null) {
                            biometric.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle(title)
                                .setSubtitle(description).setAllowedAuthenticators(BIOMETRIC_STRONG or DEVICE_CREDENTIAL).build())
                            true
                        } else {
                            val supportsStrong = BiometricManager.from(context).canAuthenticate(BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS
                            if (supportsStrong && biometric != null) {
                                biometric.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle(title)
                                    .setSubtitle(description).setAllowedAuthenticators(BIOMETRIC_STRONG)
                                    .setNegativeButtonText(useCredential).build())
                                true
                            } else deviceCredential()
                        }
                    }.getOrDefault(false)
                    if (!started) {
                        model.cancelApproval()
                        localIssue = R.string.lan_auth_unavailable
                        model.declineNetwork(approval)
                    }
                }) { Text(stringResource(R.string.lan_verify_identity)) }
            },
            dismissButton = {
                TextButton(onClick = { model.declineNetwork(approval) }) { Text(stringResource(R.string.lan_cancel)) }
            },
        )
    }

    revoke?.let { peer ->
        AlertDialog(
            onDismissRequest = { revoke = null },
            title = { Text(stringResource(R.string.lan_revoke)) },
            text = { Text(stringResource(R.string.lan_revoke_hint, peer.name)) },
            dismissButton = {
                TextButton(onClick = { revoke = null }) { Text(stringResource(R.string.lan_cancel)) }
            },
            confirmButton = {
                Button(onClick = { model.revoke(peer.id); revoke = null }) { Text(stringResource(R.string.lan_revoke)) }
            },
        )
    }
}

@Composable
private fun ManualPairing(connect: (String, String, String) -> Unit) {
    var ip by rememberSaveable { mutableStateOf("") }
    var port by rememberSaveable { mutableStateOf("") }
    var pin by rememberSaveable { mutableStateOf("") }
    val technical = MaterialTheme.typography.bodyLarge.copy(fontFamily = TechnicalFont, fontFeatureSettings = "tnum")
    Column(Modifier.padding(start = 24.dp, end = 24.dp, bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.lan_manual), style = MaterialTheme.typography.titleLarge)
        Text(stringResource(R.string.lan_manual_hint))
        OutlinedTextField(ip, { ip = it.filter { ch -> ch in '0'..'9' || ch == '.' }.take(15) },
            label = { Text(stringResource(R.string.lan_ip)) }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), textStyle = technical)
        OutlinedTextField(port, { port = it.filter { ch -> ch in '0'..'9' }.take(5) },
            label = { Text(stringResource(R.string.lan_port)) }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), textStyle = technical)
        OutlinedTextField(pin, { pin = it.filter { ch -> ch in '0'..'9' }.take(6) },
            label = { Text(stringResource(R.string.lan_pin)) }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), textStyle = technical)
        Button(onClick = { connect(ip, port, pin) }, enabled = ip.isNotBlank() && port.isNotBlank() && pin.length == 6) {
            Text(stringResource(R.string.lan_connect))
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
