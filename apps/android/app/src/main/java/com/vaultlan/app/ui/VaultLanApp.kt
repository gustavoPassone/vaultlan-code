package com.vaultlan.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import com.vaultlan.app.R
import com.vaultlan.app.blog.BlogViewModel
import com.vaultlan.app.blog.feedLanguages
import com.vaultlan.app.ui.theme.VaultEmerald
import com.vaultlan.app.ui.theme.readableAccent
import com.vaultlan.app.ui.connection.ConnectionScreen
import com.vaultlan.app.ui.connection.ConnectionViewModel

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
    var showBlog by rememberSaveable { mutableStateOf(false) }
    val language = LocalConfiguration.current.locales[0].language.takeIf(feedLanguages::contains) ?: "en"
    LaunchedEffect(language) { blog.select(language) }
    LaunchedEffect(selected, showBlog) { blog.setReading(selected == Destination.Guides && showBlog) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { blog.select(language) }
    BackHandler(enabled = selected != Destination.Connection) {
        viewModel.navigate(Destination.Connection)
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        bottomBar = {
            DestinationBar(selected = selected, unread = blogState.issue.unread, onSelect = viewModel::navigate)
        },
    ) { insets ->
        if (selected == Destination.Guides) {
            EditorialPage(showBlog = showBlog, onTab = { showBlog = it }, state = blogState,
                refresh = { blog.refresh(manual = true) }, language = language,
                modifier = Modifier.padding(insets).consumeWindowInsets(insets))
        } else key(selected) { Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(insets)
                .consumeWindowInsets(insets)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            Text(stringResource(R.string.app_name), style = MaterialTheme.typography.titleLarge)
            when (selected) {
                Destination.Connection -> ConnectionScreen(connection)
                Destination.Shortcuts -> RemoteShortcuts(connection)
                Destination.Settings -> {
                    DestinationContent(selected)
                    ProductSettings(theme, onTheme, blogState.notify, blog::setNotify)
                    if (blogState.failed) Text(stringResource(R.string.phase4_setting_error), color = MaterialTheme.colorScheme.error)
                    ExchangeSettings()
                }
                Destination.Guides -> Unit
            }
        } }
    }
}

@Composable
private fun DestinationBar(selected: Destination, unread: Boolean, onSelect: (Destination) -> Unit) {
    val colors = MaterialTheme.colorScheme
    NavigationBar(
        containerColor = colors.surface,
        tonalElevation = 0.dp,
        windowInsets = WindowInsets.safeDrawing.only(
            WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal,
        ),
    ) {
        Destination.entries.forEach { destination ->
            val hasUnread = destination == Destination.Guides && unread
            val notice = stringResource(R.string.phase4_unread)
            NavigationBarItem(
                selected = destination == selected,
                onClick = { onSelect(destination) },
                modifier = Modifier.heightIn(min = 48.dp).semantics {
                    if (hasUnread) stateDescription = notice
                },
                icon = {
                    Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
                        Icon(painter = painterResource(destination.icon), contentDescription = null, modifier = Modifier.size(20.dp))
                        UnreadDot(hasUnread, Modifier.align(Alignment.TopEnd))
                    }
                },
                label = {
                    Text(
                        text = stringResource(destination.label),
                        textAlign = TextAlign.Center,
                    )
                },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = readableAccent(),
                    selectedTextColor = colors.onSurface,
                    indicatorColor = colors.primaryContainer,
                    unselectedIconColor = colors.onSurfaceVariant,
                    unselectedTextColor = colors.onSurfaceVariant,
                ),
            )
        }
    }
}

@Composable
private fun UnreadDot(visible: Boolean, modifier: Modifier) {
    AnimatedVisibility(visible, modifier, enter = fadeIn(tween(150)), exit = fadeOut(tween(150))) {
        Box(Modifier.size(6.dp).background(VaultEmerald, CircleShape))
    }
}

@Composable
private fun DestinationContent(destination: Destination) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = stringResource(destination.heading),
            style = MaterialTheme.typography.headlineLarge,
            modifier = Modifier.semantics { heading() },
        )
    }
}
