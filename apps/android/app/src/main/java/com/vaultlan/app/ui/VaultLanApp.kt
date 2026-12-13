package com.vaultlan.app.ui

import android.text.format.Formatter
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.vaultlan.app.R
import com.vaultlan.app.blog.BlogViewModel
import com.vaultlan.app.blog.feedLanguages
import com.vaultlan.app.network.LanPhase
import com.vaultlan.app.transfer.TransferRow
import com.vaultlan.app.transfer.TransferRules
import com.vaultlan.app.transfer.TransferStage
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultAlertDialog
import com.vaultlan.app.ui.components.VaultBadge
import com.vaultlan.app.ui.components.VaultBadgeTone
import com.vaultlan.app.ui.components.VaultBottomBar
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultEaseOut
import com.vaultlan.app.ui.components.VaultProgressBar
import com.vaultlan.app.ui.components.VaultToastController
import com.vaultlan.app.ui.components.VaultToastHost
import com.vaultlan.app.ui.connection.ConnectionScreen
import com.vaultlan.app.ui.connection.ConnectionViewModel
import com.vaultlan.app.ui.theme.VaultMonoStyle
import com.vaultlan.app.ui.theme.VaultTheme
import com.vaultlan.app.ui.theme.VaultWordmarkStyle
import com.vaultlan.app.ui.tools.SpecialistTool
import com.vaultlan.app.ui.tools.SpecialistToolModalHost
import kotlinx.coroutines.delay
import java.util.UUID

@Composable
internal fun VaultLanApp(
    theme: ProductTheme,
    onTheme: (ProductTheme) -> Unit,
    viewModel: MainViewModel = viewModel(),
    connection: ConnectionViewModel = viewModel(),
    blog: BlogViewModel = viewModel(),
) {
    val selected by viewModel.destination.collectAsStateWithLifecycle()
    val blogState by blog.view.collectAsStateWithLifecycle()
    val lanState by connection.state.collectAsStateWithLifecycle()
    val transfers by connection.transfers.collectAsStateWithLifecycle()
    var showBlog by rememberSaveable { mutableStateOf(false) }
    var activeTool by rememberSaveable { mutableStateOf<SpecialistTool?>(null) }
    var scanInitialMode by rememberSaveable { mutableStateOf("DOCUMENT") }
    var scanInitialCopy by rememberSaveable { mutableStateOf(true) }
    val toastController = remember { VaultToastController() }
    val language = LocalConfiguration.current.locales[0].language.takeIf(feedLanguages::contains) ?: "en"

    LaunchedEffect(language) { blog.select(language) }
    LaunchedEffect(selected, showBlog) { blog.setReading(selected == Destination.Guides && showBlog) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { blog.select(language) }
    BackHandler(enabled = selected != Destination.Connection) {
        viewModel.navigate(Destination.Connection)
    }

    val colors = VaultTheme.colors
    val context = LocalContext.current

    CompositionLocalProvider(LocalVaultToast provides toastController) {
        Scaffold(
            containerColor = colors.canvas,
            contentWindowInsets = WindowInsets.safeDrawing,
            bottomBar = {
                Column(modifier = Modifier.fillMaxWidth()) {
                    GlobalTransferBanner(transfers = transfers)
                    VaultBottomBar(
                        selected = selected,
                        unread = blogState.issue.unread,
                        onSelect = viewModel::navigate,
                    )
                }
            },
        ) { insets ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(colors.canvas)
                    .padding(insets)
                    .consumeWindowInsets(insets),
            ) {
                if (selected == Destination.Guides) {
                    EditorialPage(
                        showBlog = showBlog,
                        onTab = { showBlog = it },
                        state = blogState,
                        refresh = { blog.refresh(manual = true) },
                        language = language,
                        header = {
                            BrandHeader(
                                connectedName = if (lanState.phase == LanPhase.CONNECTED) lanState.name else null,
                                searching = lanState.phase == LanPhase.SEARCHING || lanState.phase == LanPhase.CONNECTING,
                            )
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    key(selected) {
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .verticalScroll(rememberScrollState())
                                .padding(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 28.dp),
                            verticalArrangement = Arrangement.spacedBy(20.dp),
                        ) {
                            BrandHeader(
                                connectedName = if (lanState.phase == LanPhase.CONNECTED) lanState.name else null,
                                searching = lanState.phase == LanPhase.SEARCHING || lanState.phase == LanPhase.CONNECTING,
                            )
                            when (selected) {
                                Destination.Connection -> ConnectionScreen(connection)
                                Destination.Shortcuts -> RemoteShortcuts(
                                    model = connection,
                                    onGoToConnection = { viewModel.navigate(Destination.Connection) },
                                    onOpenTool = { tool ->
                                        if (tool == SpecialistTool.Scanner) {
                                            scanInitialMode = "DOCUMENT"
                                            scanInitialCopy = true
                                        }
                                        activeTool = tool
                                    },
                                )
                                Destination.Settings -> {
                                    Text(
                                        text = stringResource(Destination.Settings.heading),
                                        style = MaterialTheme.typography.headlineMedium,
                                        color = colors.textPrimary,
                                        modifier = Modifier.semantics { heading() },
                                    )
                                    ExchangeSettings()
                                    SecuritySettingsSection(
                                        savedCount = lanState.peers.size,
                                        onManageSaved = { viewModel.navigate(Destination.Connection) },
                                    )
                                    ProductSettings(theme, onTheme, blogState.notify, blog::setNotify)
                                    if (blogState.failed) {
                                        Text(
                                            stringResource(R.string.phase4_setting_error),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.error,
                                        )
                                    }
                                }
                                Destination.Guides -> Unit
                            }
                        }
                    }
                }

                VaultToastHost(
                    controller = toastController,
                    modifier = Modifier.align(Alignment.BottomCenter),
                )
            }
        }

        if (lanState.ringing) {
            FindPhoneOverlay(
                onStop = {
                    connection.stopAlarm()
                    toastController.info(context.getString(R.string.ui_toast_alarm_stopped))
                },
            )
        }

        SpecialistToolModalHost(
            activeTool = activeTool,
            scanInitialMode = scanInitialMode,
            scanInitialCopy = scanInitialCopy,
            state = lanState,
            onClose = { activeTool = null },
        )

        // PC-initiated Scanner request prompt (clean 1-tap launch without hijacking camera unannounced)
        lanState.pendingScanRequest?.let { req ->
            if (activeTool == null) {
                VaultAlertDialog(
                    title = stringResource(R.string.tools_pc_request_scan_title),
                    icon = R.drawable.ic_vault_scan,
                    onDismissRequest = connection::clearPendingScanRequest,
                    body = {
                        Text(
                            text = stringResource(R.string.tools_pc_request_scan_body),
                            style = MaterialTheme.typography.bodyMedium,
                            color = colors.textSecondary,
                        )
                    },
                    actions = {
                        VaultButton(
                            text = stringResource(R.string.lan_cancel),
                            onClick = connection::clearPendingScanRequest,
                            variant = VaultButtonVariant.Secondary,
                            compact = true,
                        )
                        VaultButton(
                            text = stringResource(R.string.tools_pc_request_open),
                            onClick = {
                                scanInitialMode = req.mode
                                scanInitialCopy = req.copyToClipboard
                                connection.clearPendingScanRequest()
                                activeTool = SpecialistTool.Scanner
                            },
                            variant = VaultButtonVariant.Primary,
                            compact = true,
                        )
                    },
                )
            }
        }

        // PC-initiated Barcode reader request prompt
        lanState.pendingBarcodeRequest?.let {
            if (activeTool == null && lanState.pendingScanRequest == null) {
                VaultAlertDialog(
                    title = stringResource(R.string.tools_pc_request_barcode_title),
                    icon = R.drawable.ic_vault_barcode,
                    onDismissRequest = connection::clearPendingBarcodeRequest,
                    body = {
                        Text(
                            text = stringResource(R.string.tools_pc_request_barcode_body),
                            style = MaterialTheme.typography.bodyMedium,
                            color = colors.textSecondary,
                        )
                    },
                    actions = {
                        VaultButton(
                            text = stringResource(R.string.lan_cancel),
                            onClick = connection::clearPendingBarcodeRequest,
                            variant = VaultButtonVariant.Secondary,
                            compact = true,
                        )
                        VaultButton(
                            text = stringResource(R.string.tools_pc_request_open),
                            onClick = {
                                connection.clearPendingBarcodeRequest()
                                activeTool = SpecialistTool.Barcode
                            },
                            variant = VaultButtonVariant.Primary,
                            compact = true,
                        )
                    },
                )
            }
        }
    }
}

/**
 * Discrete global transfer progress strip docked above VaultBottomBar across all tabs.
 * Shows active transfer progress + % + MB/s, briefly confirms "Done" for 3s upon completion,
 * and collapses automatically (never stays stuck).
 */
@Composable
private fun GlobalTransferBanner(transfers: List<TransferRow>) {
    val colors = VaultTheme.colors
    val context = LocalContext.current

    val activeRows = remember(transfers) {
        transfers.filter {
            it.stage in listOf(TransferStage.PREPARING, TransferStage.WAITING, TransferStage.ACTIVE)
        }
    }
    val seenActive = remember { mutableStateMapOf<UUID, TransferStage>() }
    var completedName by remember { mutableStateOf<String?>(null) }
    var completedToken by remember { mutableStateOf(0L) }

    LaunchedEffect(transfers) {
        var finishedNow: String? = null
        transfers.forEach { row ->
            val prev = seenActive[row.id]
            if (prev != null && row.stage == TransferStage.COMPLETE) {
                finishedNow = row.name
            }
        }
        seenActive.clear()
        activeRows.forEach { seenActive[it.id] = it.stage }

        if (activeRows.isNotEmpty()) {
            completedName = null
        } else if (finishedNow != null) {
            completedName = finishedNow
            completedToken += 1L
        }
    }

    LaunchedEffect(completedToken) {
        if (completedName != null) {
            delay(3_000L)
            completedName = null
        }
    }

    val primary = activeRows.firstOrNull()
    val visible = primary != null || completedName != null

    AnimatedVisibility(
        visible = visible,
        enter = slideInVertically(tween(180, easing = VaultEaseOut)) { it / 2 } + fadeIn(tween(180)),
        exit = slideOutVertically(tween(140, easing = VaultEaseOut)) { it / 2 } + fadeOut(tween(140)),
    ) {
        val doneState = primary == null && completedName != null
        val progress = when {
            doneState -> 1f
            primary == null -> 0f
            primary.stage == TransferStage.PREPARING -> null
            primary.size <= 0L -> 0f
            else -> TransferRules.progress(primary.bytes, primary.size)
        }
        val percent = ((progress ?: 0f) * 100f).toInt().coerceIn(0, 100)
        val borderColor = if (doneState) colors.connectedBorder else colors.accentBorder

        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 6.dp)
                .shadow(
                    elevation = 8.dp,
                    shape = RoundedCornerShape(12.dp),
                    ambientColor = Color.Black.copy(alpha = 0.25f),
                    spotColor = Color.Black.copy(alpha = 0.25f),
                ),
            shape = RoundedCornerShape(12.dp),
            color = colors.elevated,
            border = BorderStroke(1.dp, borderColor),
            tonalElevation = 0.dp,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 9.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        painter = painterResource(
                            if (doneState) R.drawable.ic_vault_check else R.drawable.ic_phase4_file,
                        ),
                        contentDescription = null,
                        tint = if (doneState) colors.connected else colors.accent,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = primary?.name ?: completedName.orEmpty(),
                        style = MaterialTheme.typography.labelLarge.copy(fontSize = 12.5.sp),
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        text = when {
                            doneState -> stringResource(R.string.phase3_complete)
                            primary != null && primary.bytesPerSecond > 0 ->
                                "$percent% · ${Formatter.formatShortFileSize(context, primary.bytesPerSecond)}/s"
                            else -> "$percent%"
                        },
                        style = VaultMonoStyle.copy(fontSize = 11.5.sp),
                        color = if (doneState) colors.connectedText else colors.textSecondary,
                        maxLines = 1,
                    )
                }
                VaultProgressBar(
                    progress = progress,
                    color = if (doneState) colors.connected else colors.accent,
                )
            }
        }
    }
}

@Composable
private fun BrandHeader(connectedName: String?, searching: Boolean) {
    val colors = VaultTheme.colors
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Image(
                painter = painterResource(R.drawable.ic_vaultlan),
                contentDescription = null,
                modifier = Modifier
                    .size(28.dp)
                    .clip(RoundedCornerShape(7.dp)),
            )
            Text(
                text = stringResource(R.string.app_name),
                style = VaultWordmarkStyle,
                color = colors.textPrimary,
                maxLines = 1,
            )
        }
        VaultBadge(
            text = connectedName ?: stringResource(R.string.ui_status_standby),
            tone = if (connectedName != null) VaultBadgeTone.Connected else VaultBadgeTone.Neutral,
            dot = true,
            pulse = connectedName == null && searching,
            modifier = Modifier.widthIn(max = 176.dp),
        )
    }
}
