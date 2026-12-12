package com.vaultlan.app.ui

import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.vaultlan.app.R
import com.vaultlan.app.blog.BlogViewModel
import com.vaultlan.app.blog.feedLanguages
import com.vaultlan.app.network.LanPhase
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultBadge
import com.vaultlan.app.ui.components.VaultBadgeTone
import com.vaultlan.app.ui.components.VaultBottomBar
import com.vaultlan.app.ui.components.VaultToastController
import com.vaultlan.app.ui.components.VaultToastHost
import com.vaultlan.app.ui.connection.ConnectionScreen
import com.vaultlan.app.ui.connection.ConnectionViewModel
import com.vaultlan.app.ui.theme.VaultTheme
import com.vaultlan.app.ui.theme.VaultWordmarkStyle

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
    var showBlog by rememberSaveable { mutableStateOf(false) }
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
                VaultBottomBar(
                    selected = selected,
                    unread = blogState.issue.unread,
                    onSelect = viewModel::navigate,
                )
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
