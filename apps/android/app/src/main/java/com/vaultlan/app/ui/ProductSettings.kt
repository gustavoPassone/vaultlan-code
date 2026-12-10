package com.vaultlan.app.ui

import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import com.vaultlan.app.ui.theme.VaultOutlinedButton as OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.os.LocaleListCompat
import com.vaultlan.app.R

internal enum class ProductTheme(val label: Int) {
    System(R.string.phase4_system), Dark(R.string.phase4_dark), Light(R.string.phase4_light);

    companion object {
        fun read(raw: String?) = entries.firstOrNull { it.name == raw } ?: Dark
    }
}

private val languages = listOf(
    "" to R.string.phase4_system,
    "pt-BR" to R.string.phase4_language_pt,
    "en" to R.string.phase4_language_en,
    "es" to R.string.phase4_language_es,
)

@Composable
internal fun ProductSettings(theme: ProductTheme, onTheme: (ProductTheme) -> Unit, notify: Boolean, onNotify: (Boolean) -> Unit) {
    val active = AppCompatDelegate.getApplicationLocales()[0]?.toLanguageTag().orEmpty()
    val language = languages.firstOrNull { it.first.equals(active, true) } ?: languages.first()
    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(stringResource(R.string.phase4_general), style = MaterialTheme.typography.titleMedium)
            SettingsChoice(stringResource(R.string.phase4_theme), theme, ProductTheme.entries,
                { stringResource(it.label) }, onTheme)
            SettingsChoice(stringResource(R.string.phase4_language), language, languages,
                { stringResource(it.second) }) {
                AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(it.first))
            }
            ToggleRow(stringResource(R.string.phase4_notify), notify, onNotify)
        }
    }
}

@Composable
private fun <T> SettingsChoice(label: String, selected: T, choices: List<T>, name: @Composable (T) -> String, onSelect: (T) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Column {
        Text(label, style = MaterialTheme.typography.labelLarge)
        OutlinedButton(onClick = { open = true }) {
            Text(name(selected))
            Icon(painterResource(R.drawable.ic_phase4_chevron), contentDescription = null, modifier = Modifier.padding(start = 8.dp))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            choices.forEach { choice ->
                DropdownMenuItem(text = { Text(name(choice)) }, onClick = { open = false; onSelect(choice) })
            }
        }
    }
}
