package com.vaultlan.app.ui

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import com.vaultlan.app.R
import kotlinx.coroutines.flow.StateFlow

enum class Destination(val label: Int, val heading: Int, val description: Int, val icon: Int) {
    Connection(R.string.connection, R.string.connection, R.string.connection_description, R.drawable.ic_link),
    Shortcuts(R.string.shortcuts, R.string.shortcuts, R.string.shortcuts_description, R.drawable.ic_command),
    Guides(R.string.guides, R.string.guides_heading, R.string.guides_description, R.drawable.ic_book_open),
    Settings(R.string.settings, R.string.settings, R.string.settings_description, R.drawable.ic_settings),
}

class MainViewModel(private val savedState: SavedStateHandle) : ViewModel() {
    val destination: StateFlow<Destination> =
        savedState.getStateFlow(DESTINATION_KEY, Destination.Connection)

    fun navigate(destination: Destination) {
        savedState[DESTINATION_KEY] = destination
    }

    private companion object {
        const val DESTINATION_KEY = "destination"
    }
}
