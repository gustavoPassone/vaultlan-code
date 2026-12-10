package com.vaultlan.app.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import com.vaultlan.app.ui.theme.VaultOutlinedButton as OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import com.vaultlan.app.ui.theme.VaultTextButton as TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePreferences
import com.vaultlan.app.ui.theme.readableAccent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Locale

private data class Permissions(val listener: Boolean, val battery: Boolean, val service: Boolean)

private fun Context.permissions() = Permissions(
    packageName in NotificationManagerCompat.getEnabledListenerPackages(this),
    getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(packageName) == true,
    Build.VERSION.SDK_INT < 33 ||
        (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            && NotificationManagerCompat.from(this).areNotificationsEnabled()),
)

@Composable
internal fun PermissionChecklist(alwaysShow: Boolean = false) {
    val context = LocalContext.current
    var status by remember { mutableStateOf(context.permissions()) }
    var problem by rememberSaveable { mutableStateOf(false) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { status = context.permissions() }
    val notifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        status = context.permissions()
    }
    if (!alwaysShow && status.listener && status.battery && status.service) return

    val vendor = Build.MANUFACTURER.lowercase(Locale.ROOT)
    val vendorNote = when {
        listOf("xiaomi", "redmi", "poco").any(vendor::contains) -> R.string.permission_vendor_xiaomi
        "samsung" in vendor -> R.string.permission_vendor_samsung
        "huawei" in vendor || "honor" in vendor -> R.string.permission_vendor_huawei
        else -> null
    }

    fun launch(intent: Intent) { problem = runCatching { context.startActivity(intent) }.isFailure }
    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(stringResource(R.string.permission_checklist), style = MaterialTheme.typography.titleMedium)
            PermissionRow(R.string.permission_access, status.listener) {
                launch(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }
            PermissionRow(R.string.permission_battery, status.battery) {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", context.packageName, null))
                if (runCatching { context.startActivity(intent) }.isFailure) {
                    launch(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                }
            }
            if ((alwaysShow || !status.battery) && vendorNote != null) {
                Text(stringResource(vendorNote), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (Build.VERSION.SDK_INT >= 33) {
                PermissionRow(R.string.permission_service, status.service) {
                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        problem = runCatching { notifications.launch(Manifest.permission.POST_NOTIFICATIONS) }.isFailure
                    } else {
                        launch(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
                    }
                }
            }
            if (problem) Text(stringResource(R.string.permission_settings_failed), color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun PermissionRow(label: Int, granted: Boolean, action: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(label), modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        if (granted) {
            Text(stringResource(R.string.permission_ready), color = readableAccent(),
                style = MaterialTheme.typography.labelMedium)
        } else {
            TextButton(onClick = action) { Text(stringResource(R.string.permission_enable)) }
        }
    }
}

@Composable
internal fun ExchangeSettings() {
    val context = LocalContext.current
    val preferences = remember(context) { ExchangePreferences(context) }
    var automatic by remember { mutableStateOf(preferences.clipboardAuto) }
    var showFilter by rememberSaveable { mutableStateOf(false) }
    PermissionChecklist(alwaysShow = true)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.permission_app_filter), style = MaterialTheme.typography.titleMedium)
        Text(stringResource(R.string.permission_app_filter_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
        OutlinedButton(onClick = { showFilter = true }) { Text(stringResource(R.string.permission_app_filter)) }
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.exchange_clipboard), style = MaterialTheme.typography.titleMedium)
        ToggleRow(stringResource(R.string.exchange_clip_auto), automatic) { enabled ->
            automatic = enabled
            preferences.clipboardAuto = enabled
        }
        Text(stringResource(R.string.exchange_clip_auto_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    if (showFilter) AppFilter(preferences) { showFilter = false }
}

private data class InstalledApp(val id: String, val label: String, val enabled: Boolean)

@Composable
private fun AppFilter(preferences: ExchangePreferences, close: () -> Unit) {
    val context = LocalContext.current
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
        apps?.filter { it.label.contains(query.trim(), ignoreCase = true) || it.id.contains(query.trim(), ignoreCase = true) }
    }
    AlertDialog(
        onDismissRequest = close,
        title = { Text(stringResource(R.string.permission_app_filter)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text(stringResource(R.string.permission_find_app)) })
                when {
                    failed -> Text(stringResource(R.string.permission_apps_failed))
                    results == null -> Text(stringResource(R.string.permission_apps_loading))
                    results.isEmpty() -> Text(stringResource(R.string.permission_apps_empty))
                    else -> LazyColumn(modifier = Modifier.heightIn(max = 320.dp)) {
                        items(results, key = { it.id }) { app ->
                            ToggleRow(app.label, app.enabled) { enabled ->
                                preferences.enable(app.id, enabled)
                                apps = apps?.map { if (it.id == app.id) it.copy(enabled = enabled) else it }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = close) { Text(stringResource(R.string.permission_done)) } },
    )
}

@Composable
internal fun ToggleRow(label: String, on: Boolean, change: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(on, role = Role.Switch, onValueChange = change),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(label, modifier = Modifier.weight(1f))
        Switch(checked = on, onCheckedChange = null)
    }
}
