@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package com.vaultlan.app.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.HapticFeedbackConstants
import androidx.annotation.ArrayRes
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import com.vaultlan.app.ui.theme.VaultOutlinedButton as OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import com.vaultlan.app.ui.theme.VaultTextButton as TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.vaultlan.app.R
import com.vaultlan.app.blog.BlogPost
import com.vaultlan.app.blog.BlogView
import com.vaultlan.app.blog.siteUrl
import java.text.Normalizer
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

private data class Guide(val slug: String, @get:StringRes val title: Int, @get:ArrayRes val steps: Int, @get:DrawableRes val icon: Int)
private val guides = listOf(
    Guide("getting-started", R.string.guide_getting_started_title, R.array.guide_getting_started_steps, R.drawable.ic_link),
    Guide("notifications", R.string.guide_notifications_title, R.array.guide_notifications_steps, R.drawable.ic_book_open),
    Guide("clipboard-and-links", R.string.guide_clipboard_and_links_title, R.array.guide_clipboard_and_links_steps, R.drawable.ic_link),
    Guide("file-transfer", R.string.guide_file_transfer_title, R.array.guide_file_transfer_steps, R.drawable.ic_phase4_file),
    Guide("media-and-remote", R.string.guide_media_and_remote_title, R.array.guide_media_and_remote_steps, R.drawable.ic_command),
    Guide("privacy-and-security", R.string.guide_privacy_and_security_title, R.array.guide_privacy_and_security_steps, R.drawable.ic_phase_lock),
    Guide("troubleshooting", R.string.guide_troubleshooting_title, R.array.guide_troubleshooting_steps, R.drawable.ic_settings),
)

private enum class Filter(@get:StringRes val label: Int) {
    All(R.string.phase4_all), Productivity(R.string.phase4_productivity), Security(R.string.phase4_security),
    Platforms(R.string.phase4_platforms), Updates(R.string.phase4_updates), Other(R.string.phase4_other),
}

private val marks = Regex("\\p{M}+")
private val joiners = Regex("\\s*(?:&|\\+| e | y | and )\\s*")
private fun loose(text: String) = Normalizer.normalize(text, Normalizer.Form.NFD).replace(marks, "").lowercase(Locale.ROOT)

private fun category(raw: String) = when (loose(raw).trim().replace(joiners, " ")) {
    "productivity", "produtividade", "productividad" -> Filter.Productivity
    "security", "seguranca", "seguridad" -> Filter.Security
    "windows android", "platforms" -> Filter.Platforms
    "updates", "atualizacoes", "actualizaciones" -> Filter.Updates
    else -> Filter.Other
}

@Composable
internal fun EditorialPage(
    showBlog: Boolean, onTab: (Boolean) -> Unit, state: BlogView, refresh: () -> Unit, language: String,
    modifier: Modifier = Modifier,
) {
    Column(modifier.fillMaxSize()) {
        Column(Modifier.padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 12.dp)) {
            Text(stringResource(R.string.guides_heading), style = MaterialTheme.typography.headlineLarge,
                modifier = Modifier.semantics { heading() })
        }
        TabRow(selectedTabIndex = if (showBlog) 1 else 0, containerColor = MaterialTheme.colorScheme.surface) {
            Tab(selected = !showBlog, onClick = { onTab(false) }, text = { Text(stringResource(R.string.phase4_docs_tab)) })
            Tab(selected = showBlog, onClick = { onTab(true) }, text = { Text(stringResource(R.string.phase4_blog_tab)) })
        }
        if (showBlog) News(state, refresh, language, Modifier.weight(1f)) else Guides(language, Modifier.weight(1f))
    }
}

private data class LocalGuide(val guide: Guide, val title: String, val steps: List<String>)

@Composable
private fun Guides(language: String, modifier: Modifier) {
    var query by rememberSaveable { mutableStateOf("") }
    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    val keyboard = LocalSoftwareKeyboardController.current
    val focus = LocalFocusManager.current
    val view = LocalView.current
    val terms = loose(query).trim().split(Regex("\\s+")).filter(String::isNotBlank)
    val rows = guides.map { LocalGuide(it, stringResource(it.title), stringArrayResource(it.steps).toList()) }
        .filter { guide ->
            val text = loose((listOf(guide.title) + guide.steps).joinToString(" "))
            terms.all(text::contains)
        }
    val base = "https://vaultlan.com/$language/docs"
    LazyColumn(modifier.fillMaxWidth(), contentPadding = PaddingValues(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(),
                singleLine = true, label = { Text(stringResource(R.string.phase4_search)) })
        }
        item { SiteButton(base, R.string.phase4_guide_link) }
        if (rows.isEmpty()) item { Text(stringResource(R.string.phase4_guides_empty), color = MaterialTheme.colorScheme.onSurfaceVariant) }
        items(rows, key = { it.guide.slug }) { row ->
            val expanded = opened == row.guide.slug
            Surface(color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.medium) {
                Column(Modifier.fillMaxWidth()) {
                    Surface(onClick = {
                        focus.clearFocus()
                        keyboard?.hide()
                        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                        opened = if (expanded) null else row.guide.slug
                    },
                        color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.heightIn(min = 54.dp).padding(horizontal = 14.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(painterResource(row.guide.icon), null, Modifier.size(19.dp))
                            Text(row.title, modifier = Modifier.weight(1f).semantics { heading() },
                                style = MaterialTheme.typography.titleMedium)
                            Icon(painterResource(R.drawable.ic_phase4_chevron),
                                contentDescription = stringResource(if (expanded) R.string.phase4_collapse else R.string.phase4_expand),
                                modifier = Modifier.size(18.dp).rotate(if (expanded) 180f else 0f))
                        }
                    }
                    AnimatedVisibility(expanded,
                        enter = expandVertically(tween(180, easing = FastOutSlowInEasing)) + fadeIn(tween(180)),
                        exit = shrinkVertically(tween(150, easing = FastOutSlowInEasing)) + fadeOut(tween(150))) {
                        Column(Modifier.padding(start = 14.dp, end = 14.dp, bottom = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            row.steps.forEach { Text(it, style = MaterialTheme.typography.bodyLarge) }
                            SiteButton("$base/${row.guide.slug}", R.string.phase4_guide_link)
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun News(state: BlogView, refresh: () -> Unit, language: String, modifier: Modifier) {
    var filter by rememberSaveable { mutableStateOf(Filter.All) }
    val posts = state.issue.feed?.posts.orEmpty()
    val shown = if (filter == Filter.All) posts else posts.filter { category(it.category) == filter }
    PullToRefreshBox(isRefreshing = state.refreshing, onRefresh = refresh, modifier = modifier.fillMaxWidth()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (posts.isNotEmpty()) item {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Filter.entries.filter { it != Filter.Other }.forEach { value ->
                        FilterChip(selected = filter == value, onClick = { filter = value }, label = { Text(stringResource(value.label)) })
                    }
                }
            }
            if ((state.issue.offline || !state.online) && state.issue.feed != null) item {
                Text(stringResource(R.string.phase4_offline), color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium)
            }
            if (state.failed) item { Text(stringResource(R.string.phase4_refresh_error), color = MaterialTheme.colorScheme.error) }
            if (shown.isEmpty() && (!state.refreshing || state.issue.feed != null)) item {
                val uncached = state.issue.feed == null
                val message = when {
                    uncached -> R.string.phase4_offline_empty
                    filter != Filter.All && posts.isNotEmpty() -> R.string.phase4_filtered_empty
                    else -> R.string.phase4_empty
                }
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(stringResource(message), color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (uncached) {
                        OutlinedButton(onClick = refresh, enabled = !state.refreshing) { Text(stringResource(R.string.phase4_retry)) }
                        SiteButton("https://vaultlan.com/", R.string.phase4_visit)
                    }
                }
            }
            items(shown, key = BlogPost::id) { BlogCard(it) }
            item {
                Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
                    Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(stringResource(R.string.phase4_newsletter), style = MaterialTheme.typography.titleMedium)
                        Text(stringResource(R.string.phase4_newsletter_copy), color = MaterialTheme.colorScheme.onSurfaceVariant)
                        SiteButton("https://vaultlan.com/$language/newsletter", R.string.phase4_subscribe)
                    }
                }
            }
        }
    }
}

@Composable
private fun BlogCard(post: BlogPost) {
    val category = category(post.category)
    val locale = LocalConfiguration.current.locales[0]
    val date = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(locale)
        .withZone(ZoneId.systemDefault()).format(post.publishedAt)
    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
        Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Surface(Modifier.size(44.dp), shape = MaterialTheme.shapes.small, color = MaterialTheme.colorScheme.primaryContainer) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(painterResource(if (category == Filter.Security) R.drawable.ic_phase_lock else R.drawable.ic_book_open),
                        contentDescription = null, modifier = Modifier.size(20.dp))
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(stringResource(category.label), style = MaterialTheme.typography.labelMedium)
                    Text(date, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Text(post.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.semantics { heading() })
                Text(post.excerpt, maxLines = 2, overflow = TextOverflow.Ellipsis, color = MaterialTheme.colorScheme.onSurfaceVariant)
                SiteButton(post.url, R.string.phase4_read)
            }
        }
    }
}

private fun openSite(context: Context, raw: String): Boolean {
    val url = siteUrl(raw) ?: return false
    return runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url.toString()))) }.isSuccess
}

@Composable
private fun SiteButton(url: String, @StringRes label: Int) {
    val context = LocalContext.current
    var failed by rememberSaveable(url) { mutableStateOf(false) }
    TextButton(onClick = { failed = !openSite(context, url) }) {
        Text(stringResource(label))
    }
    if (failed) Text(stringResource(R.string.phase4_link_error), color = MaterialTheme.colorScheme.error)
}
