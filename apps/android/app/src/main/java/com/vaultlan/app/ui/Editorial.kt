@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package com.vaultlan.app.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.HapticFeedbackConstants
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vaultlan.app.R
import com.vaultlan.app.blog.BlogPost
import com.vaultlan.app.blog.BlogView
import com.vaultlan.app.blog.siteUrl
import com.vaultlan.app.docs.UserDocsRepository
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultEaseOut
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultStatusDot
import com.vaultlan.app.ui.components.VaultTextField
import com.vaultlan.app.ui.theme.VaultMonoStyle
import com.vaultlan.app.ui.theme.VaultTheme
import java.text.Normalizer
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

@DrawableRes
private fun docIconRes(icon: String): Int = when (icon) {
    "link" -> R.drawable.ic_link
    "bell" -> R.drawable.ic_book_open
    "clipboard" -> R.drawable.ic_vault_clipboard
    "file-up" -> R.drawable.ic_phase4_file
    "radio" -> R.drawable.ic_command
    "shield" -> R.drawable.ic_phase_lock
    "wrench" -> R.drawable.ic_settings
    "sparkles" -> R.drawable.ic_vault_spark
    else -> R.drawable.ic_book_open
}

private enum class Filter(@get:StringRes val label: Int) {
    All(R.string.phase4_all),
    Productivity(R.string.phase4_productivity),
    Security(R.string.phase4_security),
    Platforms(R.string.phase4_platforms),
    Updates(R.string.phase4_updates),
    Other(R.string.phase4_other),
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
    showBlog: Boolean,
    onTab: (Boolean) -> Unit,
    state: BlogView,
    refresh: () -> Unit,
    language: String,
    header: @Composable () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = VaultTheme.colors
    Column(modifier.fillMaxSize()) {
        Column(
            modifier = Modifier.padding(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            header()
            Text(
                text = stringResource(R.string.guides_heading),
                style = MaterialTheme.typography.headlineMedium,
                color = colors.textPrimary,
                modifier = Modifier.semantics { heading() },
            )
            // Apple/iOS-inspired Segmented Control (smooth elevated active thumb)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (colors.isDark) colors.surface else colors.elevated)
                    .border(1.dp, colors.border, RoundedCornerShape(12.dp))
                    .padding(3.dp),
                horizontalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                SegmentedTab(
                    label = stringResource(R.string.phase4_docs_tab),
                    selected = !showBlog,
                    onClick = { onTab(false) },
                    modifier = Modifier.weight(1f),
                )
                SegmentedTab(
                    label = stringResource(R.string.phase4_blog_tab),
                    selected = showBlog,
                    onClick = { onTab(true) },
                    modifier = Modifier.weight(1f),
                )
            }
        }
        if (showBlog) {
            News(state, refresh, language, Modifier.weight(1f))
        } else {
            Guides(language, Modifier.weight(1f))
        }
    }
}

@Composable
private fun SegmentedTab(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = VaultTheme.colors
    val view = LocalView.current
    val activeBg = if (colors.isDark) colors.elevated else colors.surface
    val bg by animateColorAsState(
        targetValue = if (selected) activeBg else Color.Transparent,
        animationSpec = tween(170, easing = VaultEaseOut),
        label = "seg_tab_bg",
    )
    val border by animateColorAsState(
        targetValue = if (selected && colors.isDark) colors.borderStrong else Color.Transparent,
        animationSpec = tween(170, easing = VaultEaseOut),
        label = "seg_tab_border",
    )
    val shadowMod = if (selected && !colors.isDark) {
        Modifier.shadow(2.dp, RoundedCornerShape(9.dp), ambientColor = Color.Black.copy(0.08f), spotColor = Color.Black.copy(0.08f))
    } else {
        Modifier
    }

    Box(
        modifier = modifier
            .heightIn(min = 40.dp)
            .then(shadowMod)
            .clip(RoundedCornerShape(9.dp))
            .background(bg)
            .border(1.dp, border, RoundedCornerShape(9.dp))
            .clickable(role = Role.Tab) {
                view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                onClick()
            }
            .padding(horizontal = 12.dp, vertical = 9.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge.copy(
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            ),
            color = if (selected) colors.textPrimary else colors.textSecondary,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun Guides(language: String, modifier: Modifier) {
    val context = LocalContext.current
    val colors = VaultTheme.colors
    var query by rememberSaveable { mutableStateOf("") }
    var opened by rememberSaveable { mutableStateOf<String?>("getting-started") }
    val keyboard = LocalSoftwareKeyboardController.current
    val focus = LocalFocusManager.current
    val view = LocalView.current

    val allGuides = remember(context, language) {
        UserDocsRepository.loadGuides(context, language)
    }
    val terms = loose(query).trim().split(Regex("\\s+")).filter(String::isNotBlank)
    val rows = remember(allGuides, terms) {
        allGuides.filter { guide ->
            val searchable = loose(
                buildList {
                    add(guide.title)
                    add(guide.description)
                    guide.sections.forEach {
                        add(it.heading)
                        add(it.body)
                    }
                    add(guide.tip)
                }.joinToString(" "),
            )
            terms.all(searchable::contains)
        }
    }
    val base = "https://vaultlan.com/$language/docs"

    LazyColumn(
        modifier = modifier.fillMaxWidth(),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 6.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            VaultTextField(
                value = query,
                onValueChange = { query = it },
                label = stringResource(R.string.phase4_search),
                leadingIcon = R.drawable.ic_vault_search,
            )
        }
        item { SiteLinkRow(base, R.string.phase4_guide_link) }
        if (rows.isEmpty()) {
            item {
                Text(
                    text = stringResource(R.string.phase4_guides_empty),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textSecondary,
                    modifier = Modifier.padding(vertical = 12.dp),
                )
            }
        } else {
            item {
                // Single continuous grouped accordion powered by master docs/USER_DOCS.json
                VaultGroupedList {
                    rows.forEachIndexed { idx, row ->
                        val expanded = opened == row.slug
                        val chevronRotation by animateFloatAsState(
                            targetValue = if (expanded) 180f else 0f,
                            animationSpec = tween(180, easing = VaultEaseOut),
                            label = "guide_chevron_${row.slug}",
                        )
                        if (idx > 0) {
                            VaultGroupedDivider(startIndent = 16.dp)
                        }
                        Column(modifier = Modifier.fillMaxWidth()) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 56.dp)
                                    .clickable {
                                        focus.clearFocus()
                                        keyboard?.hide()
                                        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                                        opened = if (expanded) null else row.slug
                                    }
                                    .padding(horizontal = 16.dp, vertical = 14.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(
                                    painter = painterResource(docIconRes(row.icon)),
                                    contentDescription = null,
                                    tint = if (expanded) colors.accent else colors.textMuted,
                                    modifier = Modifier.size(19.dp),
                                )
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(2.dp),
                                ) {
                                    Text(
                                        text = row.title,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = colors.textPrimary,
                                        modifier = Modifier.semantics { heading() },
                                    )
                                    if (row.description.isNotBlank()) {
                                        Text(
                                            text = row.description,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.textSecondary,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                                Icon(
                                    painter = painterResource(R.drawable.ic_phase4_chevron),
                                    contentDescription = stringResource(
                                        if (expanded) R.string.phase4_collapse else R.string.phase4_expand,
                                    ),
                                    tint = if (expanded) colors.accent else colors.textMuted,
                                    modifier = Modifier.size(18.dp).rotate(chevronRotation),
                                )
                            }

                            AnimatedVisibility(
                                visible = expanded,
                                enter = expandVertically(tween(180, easing = VaultEaseOut)) + fadeIn(tween(180)),
                                exit = shrinkVertically(tween(140, easing = VaultEaseOut)) + fadeOut(tween(140)),
                            ) {
                                Column(
                                    modifier = Modifier.padding(start = 47.dp, end = 16.dp, bottom = 16.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    row.sections.forEachIndexed { stepIdx, section ->
                                        Row(
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Text(
                                                text = "${stepIdx + 1}.",
                                                style = VaultMonoStyle.copy(fontSize = 12.5.sp),
                                                color = colors.accentText,
                                            )
                                            Column(
                                                modifier = Modifier.weight(1f),
                                                verticalArrangement = Arrangement.spacedBy(3.dp),
                                            ) {
                                                if (section.heading.isNotBlank()) {
                                                    Text(
                                                        text = section.heading,
                                                        style = MaterialTheme.typography.labelLarge.copy(
                                                            fontWeight = FontWeight.SemiBold,
                                                        ),
                                                        color = colors.textPrimary,
                                                    )
                                                }
                                                Text(
                                                    text = section.body,
                                                    style = MaterialTheme.typography.bodyMedium,
                                                    color = colors.textSecondary,
                                                )
                                            }
                                        }
                                    }
                                    if (row.tip.isNotBlank()) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(if (row.caution) colors.warningSubtle else colors.accentSubtle)
                                                .padding(horizontal = 10.dp, vertical = 9.dp),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Icon(
                                                painter = painterResource(
                                                    if (row.caution) R.drawable.ic_vault_alert else R.drawable.ic_vault_shield_check,
                                                ),
                                                contentDescription = null,
                                                tint = if (row.caution) colors.warning else colors.accent,
                                                modifier = Modifier.padding(top = 2.dp).size(14.dp),
                                            )
                                            Text(
                                                text = row.tip,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = colors.textPrimary,
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                    SiteLinkRow("$base/${row.slug}", R.string.phase4_guide_link)
                                }
                            }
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
    val colors = VaultTheme.colors
    var filter by rememberSaveable { mutableStateOf(Filter.All) }
    val posts = state.issue.feed?.posts.orEmpty()
    val shown = if (filter == Filter.All) posts else posts.filter { category(it.category) == filter }

    PullToRefreshBox(
        isRefreshing = state.refreshing,
        onRefresh = refresh,
        modifier = modifier.fillMaxWidth(),
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 6.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(0.dp),
        ) {
            if (posts.isNotEmpty()) {
                item {
                    FlowRow(
                        modifier = Modifier.padding(bottom = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Filter.entries.filter { it != Filter.Other }.forEach { value ->
                            val active = filter == value
                            Surface(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable { filter = value },
                                shape = RoundedCornerShape(8.dp),
                                color = if (active) colors.accentSubtle else colors.surface,
                                border = BorderStroke(1.dp, if (active) colors.accentBorder else colors.border),
                                tonalElevation = 0.dp,
                            ) {
                                Text(
                                    text = stringResource(value.label),
                                    style = MaterialTheme.typography.labelMedium.copy(
                                        fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                    ),
                                    color = if (active) colors.accentText else colors.textSecondary,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                )
                            }
                        }
                    }
                }
            }

            if ((state.issue.offline || !state.online) && state.issue.feed != null) {
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 10.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(colors.warningSubtle)
                            .border(1.dp, colors.warningBorder, RoundedCornerShape(10.dp))
                            .padding(horizontal = 12.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        VaultStatusDot(color = colors.warning, size = 7.dp)
                        Text(
                            text = stringResource(R.string.phase4_offline),
                            style = MaterialTheme.typography.labelMedium,
                            color = colors.warning,
                        )
                    }
                }
            }

            if (state.failed) {
                item {
                    Text(
                        text = stringResource(R.string.phase4_refresh_error),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.error,
                        modifier = Modifier.padding(bottom = 10.dp),
                    )
                }
            }

            if (shown.isEmpty() && (!state.refreshing || state.issue.feed != null)) {
                item {
                    val uncached = state.issue.feed == null
                    val message = when {
                        uncached -> R.string.phase4_offline_empty
                        filter != Filter.All && posts.isNotEmpty() -> R.string.phase4_filtered_empty
                        else -> R.string.phase4_empty
                    }
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(
                            text = stringResource(message),
                            style = MaterialTheme.typography.bodyMedium,
                            color = colors.textSecondary,
                        )
                        if (uncached) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                VaultButton(
                                    text = stringResource(R.string.phase4_retry),
                                    onClick = refresh,
                                    variant = VaultButtonVariant.Secondary,
                                    enabled = !state.refreshing,
                                    compact = true,
                                    icon = R.drawable.ic_vault_refresh,
                                    modifier = Modifier.align(Alignment.CenterVertically),
                                )
                                Box(modifier = Modifier.align(Alignment.CenterVertically)) {
                                    SiteLinkRow("https://vaultlan.com/", R.string.phase4_visit)
                                }
                            }
                        }
                    }
                }
            }

            // Clean borderless editorial list separated by subtle 1.dp hairlines
            itemsIndexed(shown, key = { _, post -> post.id }) { idx, post ->
                if (idx > 0) {
                    VaultGroupedDivider(startIndent = 0.dp)
                }
                BlogArticleRow(post)
            }

            item {
                Box(modifier = Modifier.padding(top = 12.dp)) {
                    VaultCard(
                        elevated = true,
                        contentPadding = PaddingValues(16.dp),
                    ) {
                        Text(
                            text = stringResource(R.string.phase4_newsletter),
                            style = MaterialTheme.typography.titleLarge.copy(fontSize = 18.sp),
                            color = colors.textPrimary,
                        )
                        Text(
                            text = stringResource(R.string.phase4_newsletter_copy),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                        SiteLinkRow("https://vaultlan.com/$language/newsletter", R.string.phase4_subscribe)
                    }
                }
            }
        }
    }
}

@Composable
private fun BlogArticleRow(post: BlogPost) {
    val colors = VaultTheme.colors
    val cat = category(post.category)
    val locale = LocalConfiguration.current.locales[0]
    val date = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(locale)
        .withZone(ZoneId.systemDefault()).format(post.publishedAt)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = stringResource(cat.label),
                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                color = colors.accentText,
                modifier = Modifier.align(Alignment.CenterVertically),
            )
            Text(
                text = "·",
                style = MaterialTheme.typography.labelSmall,
                color = colors.textMuted,
                modifier = Modifier.align(Alignment.CenterVertically),
            )
            Text(
                text = date,
                style = MaterialTheme.typography.labelSmall,
                color = colors.textMuted,
                modifier = Modifier.align(Alignment.CenterVertically),
            )
        }
        Text(
            text = post.title,
            style = MaterialTheme.typography.titleLarge.copy(fontSize = 18.sp),
            color = colors.textPrimary,
            modifier = Modifier.semantics { heading() },
        )
        Text(
            text = post.excerpt,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.bodyMedium,
            color = colors.textSecondary,
        )
        SiteLinkRow(post.url, R.string.phase4_read)
    }
}

private fun openSite(context: Context, raw: String): Boolean {
    val url = siteUrl(raw) ?: return false
    return runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url.toString()))) }.isSuccess
}

@Composable
private fun SiteLinkRow(url: String, @StringRes label: Int) {
    val context = LocalContext.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable(role = Role.Button) {
                if (!openSite(context, url)) {
                    toast.error(context.getString(R.string.phase4_link_error))
                }
            }
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(
            text = stringResource(label),
            style = MaterialTheme.typography.labelLarge,
            color = colors.accentText,
        )
        Icon(
            painter = painterResource(R.drawable.ic_vault_external),
            contentDescription = null,
            tint = colors.accentText,
            modifier = Modifier.size(15.dp),
        )
    }
}
