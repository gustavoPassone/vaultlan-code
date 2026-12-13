package com.vaultlan.app.ui

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePreferences
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultBreadcrumbPath
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultGroupedRow
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.components.VaultSectionHeader
import com.vaultlan.app.ui.components.VaultStatusDot
import com.vaultlan.app.ui.components.VaultSwitch
import com.vaultlan.app.ui.components.VaultTextField
import com.vaultlan.app.ui.theme.VaultMonoStyle
import com.vaultlan.app.ui.theme.VaultTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Locale

private data class Permissions(
    val listener: Boolean,
    val battery: Boolean,
    val service: Boolean,
    val camera: Boolean,
    val dndPolicy: Boolean,
    val writeSettings: Boolean,
)

private fun Context.permissions() = Permissions(
    listener = packageName in NotificationManagerCompat.getEnabledListenerPackages(this),
    battery = getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(packageName) == true,
    service = Build.VERSION.SDK_INT < 33 ||
        (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED &&
            NotificationManagerCompat.from(this).areNotificationsEnabled()),
    camera = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED,
    dndPolicy = runCatching {
        getSystemService(NotificationManager::class.java)?.isNotificationPolicyAccessGranted == true
    }.getOrDefault(false),
    writeSettings = runCatching { Settings.System.canWrite(this) }.getOrDefault(false),
)

@Composable
internal fun PermissionChecklist(alwaysShow: Boolean = false) {
    val context = LocalContext.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors

    var status by remember { mutableStateOf(context.permissions()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { status = context.permissions() }

    val notificationsLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        status = context.permissions()
    }
    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        status = context.permissions()
    }

    val coreGranted = status.listener && status.battery && status.service
    if (!alwaysShow && coreGranted) return

    val vendor = Build.MANUFACTURER.lowercase(Locale.ROOT)
    val vendorNote = when {
        listOf("xiaomi", "redmi", "poco").any(vendor::contains) -> R.string.permission_vendor_xiaomi
        "samsung" in vendor -> R.string.permission_vendor_samsung
        "motorola" in vendor || "moto" in vendor -> R.string.permission_vendor_motorola
        "huawei" in vendor || "honor" in vendor -> R.string.permission_vendor_huawei
        else -> null
    }

    fun launch(intent: Intent) {
        if (runCatching { context.startActivity(intent) }.isFailure) {
            toast.error(context.getString(R.string.permission_settings_failed))
        }
    }

    val appName = stringResource(R.string.app_name)
    val androidPrefix = stringResource(R.string.ui_path_prefix_android)
    val settingsLabel = stringResource(R.string.permission_path_settings)
    val appsLabel = stringResource(R.string.permission_path_apps)

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.ui_section_system_permissions))
        VaultGroupedList {
            PermissionItem(
                label = stringResource(R.string.permission_access),
                granted = status.listener,
                pathPrefix = androidPrefix,
                pathSegments = listOf(
                    settingsLabel,
                    stringResource(R.string.permission_path_notifications),
                    stringResource(R.string.permission_path_notif_access),
                    appName,
                ),
                onEnable = { launch(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) },
            )

            VaultGroupedDivider(startIndent = 16.dp)

            PermissionItem(
                label = stringResource(R.string.permission_battery),
                granted = status.battery,
                pathPrefix = androidPrefix,
                pathSegments = listOf(
                    settingsLabel,
                    appsLabel,
                    appName,
                    stringResource(R.string.permission_path_battery),
                    stringResource(R.string.permission_path_unrestricted),
                ),
                onEnable = {
                    val direct = Intent(
                        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        Uri.fromParts("package", context.packageName, null),
                    )
                    if (runCatching { context.startActivity(direct) }.isFailure) {
                        launch(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                    }
                },
                extraContent = if ((alwaysShow || !status.battery) && vendorNote != null) {
                    {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(colors.warningSubtle)
                                .padding(horizontal = 10.dp, vertical = 9.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_vault_alert),
                                contentDescription = null,
                                tint = colors.warning,
                                modifier = Modifier.size(15.dp).padding(top = 2.dp),
                            )
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = stringResource(R.string.permission_vendor_tip_title),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = colors.warning,
                                )
                                Text(
                                    text = stringResource(vendorNote),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textPrimary,
                                )
                            }
                        }
                    }
                } else {
                    null
                },
            )

            if (Build.VERSION.SDK_INT >= 33) {
                VaultGroupedDivider(startIndent = 16.dp)
                PermissionItem(
                    label = stringResource(R.string.permission_service),
                    granted = status.service,
                    pathPrefix = androidPrefix,
                    pathSegments = listOf(
                        settingsLabel,
                        appsLabel,
                        appName,
                        stringResource(R.string.permission_path_notifications),
                    ),
                    onEnable = {
                        if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                            if (runCatching { notificationsLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }.isFailure) {
                                toast.error(context.getString(R.string.permission_settings_failed))
                            }
                        } else {
                            launch(
                                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                    .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName),
                            )
                        }
                    },
                )
            }

            if (alwaysShow || !status.camera) {
                VaultGroupedDivider(startIndent = 16.dp)
                PermissionItem(
                    label = stringResource(R.string.permission_camera),
                    granted = status.camera,
                    pathPrefix = androidPrefix,
                    pathSegments = listOf(
                        settingsLabel,
                        appsLabel,
                        appName,
                        stringResource(R.string.permission_path_permissions),
                        stringResource(R.string.permission_path_camera),
                    ),
                    onEnable = {
                        if (runCatching { cameraLauncher.launch(Manifest.permission.CAMERA) }.isFailure) {
                            launch(
                                Intent(
                                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.fromParts("package", context.packageName, null),
                                ),
                            )
                        }
                    },
                )
            }

            if (alwaysShow) {
                VaultGroupedDivider(startIndent = 16.dp)
                PermissionItem(
                    label = stringResource(R.string.permission_dnd),
                    granted = status.dndPolicy,
                    pathPrefix = androidPrefix,
                    pathSegments = listOf(
                        settingsLabel,
                        appsLabel,
                        stringResource(R.string.permission_path_special_access),
                        stringResource(R.string.permission_path_dnd_access),
                        appName,
                    ),
                    onEnable = {
                        launch(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
                    },
                )

                VaultGroupedDivider(startIndent = 16.dp)
                PermissionItem(
                    label = stringResource(R.string.permission_write_settings),
                    granted = status.writeSettings,
                    pathPrefix = androidPrefix,
                    pathSegments = listOf(
                        settingsLabel,
                        appsLabel,
                        stringResource(R.string.permission_path_special_access),
                        stringResource(R.string.permission_path_modify_settings),
                        appName,
                    ),
                    onEnable = {
                        val direct = Intent(
                            Settings.ACTION_MANAGE_WRITE_SETTINGS,
                            Uri.fromParts("package", context.packageName, null),
                        )
                        if (runCatching { context.startActivity(direct) }.isFailure) {
                            launch(Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS))
                        }
                    },
                )
            }
        }
    }
}

@Composable
private fun PermissionItem(
    label: String,
    granted: Boolean,
    pathPrefix: String,
    pathSegments: List<String>,
    onEnable: () -> Unit,
    extraContent: (@Composable () -> Unit)? = null,
) {
    val colors = VaultTheme.colors
    VaultGroupedRow(
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.titleSmall,
                    color = colors.textPrimary,
                    maxLines = 2,
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    VaultStatusDot(
                        color = if (granted) colors.connected else colors.warning,
                        size = 6.dp,
                    )
                    Text(
                        text = stringResource(if (granted) R.string.permission_ready else R.string.permission_pending),
                        style = MaterialTheme.typography.labelSmall,
                        color = if (granted) colors.connectedText else colors.warning,
                    )
                }
            }
            if (!granted) {
                VaultButton(
                    text = stringResource(R.string.permission_enable),
                    onClick = onEnable,
                    variant = VaultButtonVariant.Secondary,
                    compact = true,
                )
            }
        }
        if (!granted) {
            VaultBreadcrumbPath(prefix = pathPrefix, segments = pathSegments)
        }
        extraContent?.invoke()
    }
}

@Composable
internal fun ExchangeSettings() {
    val context = LocalContext.current
    val colors = VaultTheme.colors
    val preferences = remember(context) { ExchangePreferences(context) }
    var automatic by remember { mutableStateOf(preferences.clipboardAuto) }
    var showFilter by rememberSaveable { mutableStateOf(false) }

    PermissionChecklist(alwaysShow = true)

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.ui_section_notifications_2fa))

        VaultGroupedList {
            // Row 1: Native clickable App Filter row
            VaultGroupedRow(
                onClick = { showFilter = true },
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = stringResource(R.string.permission_app_filter),
                            style = MaterialTheme.typography.titleSmall,
                            color = colors.textPrimary,
                        )
                        Text(
                            text = stringResource(R.string.permission_app_filter_hint),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                    }
                    Icon(
                        painter = painterResource(R.drawable.ic_vault_chevron_right),
                        contentDescription = null,
                        tint = colors.textMuted,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }

            VaultGroupedDivider(startIndent = 16.dp)

            // Row 2: Native Clipboard Sync Toggle Row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 54.dp)
                    .toggleable(
                        value = automatic,
                        role = Role.Switch,
                        onValueChange = { enabled ->
                            automatic = enabled
                            preferences.clipboardAuto = enabled
                        },
                    )
                    .padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        text = stringResource(R.string.exchange_clip_auto),
                        style = MaterialTheme.typography.titleSmall,
                        color = colors.textPrimary,
                    )
                    Text(
                        text = stringResource(R.string.exchange_clip_auto_hint),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )
                }
                VaultSwitch(checked = automatic, onCheckedChange = null)
            }

            VaultGroupedDivider(startIndent = 16.dp)

            // Row 3: 2FA Zero-Auto-Copy Guarantee
            VaultGroupedRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_vault_shield_check),
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.padding(top = 2.dp).size(18.dp),
                    )
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = stringResource(R.string.ui_security_2fa_local),
                            style = MaterialTheme.typography.titleSmall,
                            color = colors.textPrimary,
                        )
                        Text(
                            text = stringResource(R.string.ui_security_2fa_local_hint),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                    }
                }
            }
        }
    }

    if (showFilter) AppFilterScreen(preferences) { showFilter = false }
}

@Composable
internal fun SecuritySettingsSection(
    savedCount: Int,
    onManageSaved: () -> Unit,
) {
    val colors = VaultTheme.colors
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        VaultSectionHeader(title = stringResource(R.string.ui_section_security))
        VaultGroupedList {
            VaultGroupedRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_phase_lock),
                        contentDescription = null,
                        tint = colors.connected,
                        modifier = Modifier.padding(top = 2.dp).size(18.dp),
                    )
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = stringResource(R.string.ui_security_local_only),
                            style = MaterialTheme.typography.titleSmall,
                            color = colors.textPrimary,
                        )
                        Text(
                            text = stringResource(R.string.ui_security_local_only_hint),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                    }
                }
            }

            VaultGroupedDivider(startIndent = 16.dp)

            VaultGroupedRow(
                onClick = onManageSaved,
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = stringResource(R.string.ui_security_saved_pcs_count, savedCount),
                            style = MaterialTheme.typography.titleSmall,
                            color = colors.textPrimary,
                        )
                        Text(
                            text = stringResource(R.string.ui_security_manage_pcs),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                    }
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
}

private data class InstalledApp(val id: String, val label: String, val enabled: Boolean)

@Composable
private fun AppFilterScreen(preferences: ExchangePreferences, close: () -> Unit) {
    val context = LocalContext.current
    val colors = VaultTheme.colors
    var query by rememberSaveable { mutableStateOf("") }
    var apps by remember { mutableStateOf<List<InstalledApp>?>(null) }
    var failed by remember { mutableStateOf(false) }

    LaunchedEffect(context) {
        val result = withContext(Dispatchers.IO) {
            runCatching {
                val packages = context.packageManager
                @Suppress("DEPRECATION")
                val visible = packages.getInstalledApplications(0)
                visible.filter { it.packageName != context.packageName }.map {
                    val label = packages.getApplicationLabel(it).toString()
                    InstalledApp(it.packageName, label, preferences.enabled(it.packageName))
                }.sortedBy { it.label.lowercase(Locale.ROOT) }
            }
        }
        apps = result.getOrNull()
        failed = result.isFailure
    }

    val results = remember(apps, query) {
        apps?.filter {
            it.label.contains(query.trim(), ignoreCase = true) ||
                it.id.contains(query.trim(), ignoreCase = true)
        }
    }

    Dialog(
        onDismissRequest = close,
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
            verticalArrangement = Arrangement.spacedBy(14.dp),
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
                    onClick = close,
                    tint = colors.textPrimary,
                    backgroundColor = colors.surface,
                    size = 44.dp,
                )
                Text(
                    text = stringResource(R.string.permission_app_filter),
                    style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                    color = colors.textPrimary,
                    modifier = Modifier.weight(1f),
                )
                VaultButton(
                    text = stringResource(R.string.permission_done),
                    onClick = close,
                    variant = VaultButtonVariant.Ghost,
                    compact = true,
                )
            }

            VaultTextField(
                value = query,
                onValueChange = { query = it },
                label = stringResource(R.string.permission_find_app),
                leadingIcon = R.drawable.ic_vault_search,
            )

            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                when {
                    failed -> Text(
                        stringResource(R.string.permission_apps_failed),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.error,
                    )
                    results == null -> Text(
                        stringResource(R.string.permission_apps_loading),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.textSecondary,
                    )
                    results.isEmpty() -> Text(
                        stringResource(R.string.permission_apps_empty),
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.textSecondary,
                    )
                    else -> LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .clip(RoundedCornerShape(14.dp))
                            .background(colors.surface)
                            .border(1.dp, colors.border, RoundedCornerShape(14.dp)),
                        contentPadding = PaddingValues(vertical = 4.dp),
                    ) {
                        itemsIndexed(results, key = { _, app -> app.id }) { idx, app ->
                            if (idx > 0) {
                                VaultGroupedDivider(startIndent = 16.dp)
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 56.dp)
                                    .toggleable(
                                        value = app.enabled,
                                        role = Role.Switch,
                                        onValueChange = { enabled ->
                                            preferences.enable(app.id, enabled)
                                            apps = apps?.map {
                                                if (it.id == app.id) it.copy(enabled = enabled) else it
                                            }
                                        },
                                    )
                                    .padding(horizontal = 16.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = app.label,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = app.id,
                                        style = VaultMonoStyle.copy(fontSize = 11.sp),
                                        color = colors.textMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                VaultSwitch(checked = app.enabled, onCheckedChange = null)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun ToggleRow(label: String, on: Boolean, change: (Boolean) -> Unit) {
    val colors = VaultTheme.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .toggleable(on, role = Role.Switch, onValueChange = change),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.titleSmall,
            color = colors.textPrimary,
            modifier = Modifier.weight(1f),
        )
        VaultSwitch(checked = on, onCheckedChange = null)
    }
}
