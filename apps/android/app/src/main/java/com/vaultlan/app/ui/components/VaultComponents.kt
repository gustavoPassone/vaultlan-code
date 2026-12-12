@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package com.vaultlan.app.ui.components

import android.view.HapticFeedbackConstants
import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.vaultlan.app.R
import com.vaultlan.app.ui.Destination
import com.vaultlan.app.ui.theme.JetBrainsMonoFamily
import com.vaultlan.app.ui.theme.VaultTheme
import kotlinx.coroutines.delay

internal val VaultEaseOut = CubicBezierEasing(0.23f, 1f, 0.32f, 1f)

@Composable
internal fun VaultCard(
    modifier: Modifier = Modifier,
    elevated: Boolean = false,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    borderColor: Color? = null,
    backgroundColor: Color? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = VaultTheme.colors
    val shape = RoundedCornerShape(12.dp)
    val fill = backgroundColor ?: if (elevated) colors.elevated else colors.surface
    val stroke = borderColor ?: if (elevated) colors.borderStrong else colors.border
    val specular = colors.topSpecular
    val lightShadow = if (!colors.isDark) {
        Modifier.shadow(
            elevation = if (elevated) 6.dp else 2.dp,
            shape = shape,
            ambientColor = Color.Black.copy(alpha = 0.08f),
            spotColor = Color.Black.copy(alpha = 0.08f),
        )
    } else {
        Modifier
    }

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .then(lightShadow)
            .drawWithContent {
                drawContent()
                if (colors.isDark) {
                    val inset = 12.dp.toPx()
                    drawLine(
                        color = specular,
                        start = Offset(inset, 1.dp.toPx()),
                        end = Offset(size.width - inset, 1.dp.toPx()),
                        strokeWidth = 1.dp.toPx(),
                    )
                }
            },
        shape = shape,
        color = fill,
        border = BorderStroke(1.dp, stroke),
        tonalElevation = 0.dp,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(contentPadding),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            content = content,
        )
    }
}

/**
 * Native Android/iOS Inset Grouped List container.
 * Uses a single continuous surface tier with subtle 1.dp hairlines between rows (zero card-in-card).
 */
@Composable
internal fun VaultGroupedList(
    modifier: Modifier = Modifier,
    elevated: Boolean = false,
    borderColor: Color? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = VaultTheme.colors
    val shape = RoundedCornerShape(14.dp)
    val fill = if (elevated) colors.elevated else colors.surface
    val stroke = borderColor ?: colors.border
    val specular = colors.topSpecular
    val lightShadow = if (!colors.isDark) {
        Modifier.shadow(
            elevation = if (elevated) 4.dp else 1.5.dp,
            shape = shape,
            ambientColor = Color.Black.copy(alpha = 0.06f),
            spotColor = Color.Black.copy(alpha = 0.06f),
        )
    } else {
        Modifier
    }

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .then(lightShadow)
            .drawWithContent {
                drawContent()
                if (colors.isDark) {
                    val inset = 14.dp.toPx()
                    drawLine(
                        color = specular,
                        start = Offset(inset, 1.dp.toPx()),
                        end = Offset(size.width - inset, 1.dp.toPx()),
                        strokeWidth = 1.dp.toPx(),
                    )
                }
            },
        shape = shape,
        color = fill,
        border = BorderStroke(1.dp, stroke),
        tonalElevation = 0.dp,
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            content = content,
        )
    }
}

@Composable
internal fun VaultGroupedDivider(
    modifier: Modifier = Modifier,
    startIndent: Dp = 16.dp,
) {
    val colors = VaultTheme.colors
    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(start = startIndent)
            .height(1.dp)
            .background(colors.divider),
    )
}

@Composable
internal fun VaultGroupedRow(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    role: Role = Role.Button,
    contentPadding: PaddingValues = PaddingValues(horizontal = 16.dp, vertical = 13.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val view = LocalView.current
    val clickMod = if (onClick != null) {
        Modifier.clickable(
            role = role,
            onClick = {
                view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                onClick()
            },
        )
    } else {
        Modifier
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 50.dp)
            .then(clickMod)
            .padding(contentPadding),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        content = content,
    )
}

@Composable
internal fun VaultSectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    trailing: (@Composable () -> Unit)? = null,
) {
    val colors = VaultTheme.colors
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            text = title.uppercase(),
            style = MaterialTheme.typography.labelMedium.copy(
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.07.em,
                fontSize = 11.5.sp,
            ),
            color = colors.textMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        trailing?.invoke()
    }
}

internal enum class VaultButtonVariant { Primary, Secondary, Ghost, DangerSubtle }

@Composable
internal fun VaultButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: VaultButtonVariant = VaultButtonVariant.Primary,
    enabled: Boolean = true,
    compact: Boolean = false,
    @DrawableRes icon: Int? = null,
) {
    val colors = VaultTheme.colors
    val view = LocalView.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed && enabled) 0.97f else 1f,
        animationSpec = tween(durationMillis = 100, easing = VaultEaseOut),
        label = "vault_button_scale",
    )

    val containerColor = when (variant) {
        VaultButtonVariant.Primary -> colors.accent
        VaultButtonVariant.Secondary -> if (colors.isDark) Color(0xFF1E2129) else colors.elevated
        VaultButtonVariant.Ghost -> Color.Transparent
        VaultButtonVariant.DangerSubtle -> colors.errorSubtle
    }
    val contentColor = when (variant) {
        VaultButtonVariant.Primary -> colors.onAccent
        VaultButtonVariant.Secondary -> colors.textPrimary
        VaultButtonVariant.Ghost -> colors.accentText
        VaultButtonVariant.DangerSubtle -> colors.error
    }
    val border = when (variant) {
        VaultButtonVariant.Primary -> null
        VaultButtonVariant.Secondary -> BorderStroke(1.dp, colors.borderStrong)
        VaultButtonVariant.Ghost -> null
        VaultButtonVariant.DangerSubtle -> BorderStroke(1.dp, colors.errorBorder)
    }

    val shape = RoundedCornerShape(12.dp)
    val minHeight = if (compact) 40.dp else 48.dp

    Surface(
        modifier = modifier
            .scale(scale)
            .alpha(if (enabled) 1f else 0.45f)
            .heightIn(min = minHeight)
            .clip(shape)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onClick()
                },
            ),
        shape = shape,
        color = containerColor,
        border = border,
        tonalElevation = 0.dp,
    ) {
        Row(
            modifier = Modifier.padding(
                horizontal = if (compact) 12.dp else 16.dp,
                vertical = if (compact) 8.dp else 11.dp,
            ),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        ) {
            if (icon != null) {
                Icon(
                    painter = painterResource(icon),
                    contentDescription = null,
                    tint = contentColor,
                    modifier = Modifier.size(if (compact) 16.dp else 18.dp),
                )
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelLarge.copy(
                    fontWeight = FontWeight.SemiBold,
                    fontSize = if (compact) 13.sp else 14.sp,
                ),
                color = contentColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
internal fun VaultIconButton(
    @DrawableRes icon: Int,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    tint: Color = VaultTheme.colors.textPrimary,
    backgroundColor: Color = Color.Transparent,
    size: Dp = 44.dp,
    iconSize: Dp = 20.dp,
) {
    val view = LocalView.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed && enabled) 0.92f else 1f,
        animationSpec = tween(durationMillis = 100, easing = VaultEaseOut),
        label = "vault_icon_btn_scale",
    )

    Box(
        modifier = modifier
            .scale(scale)
            .size(size)
            .alpha(if (enabled) 1f else 0.4f)
            .clip(CircleShape)
            .background(backgroundColor)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onClickLabel = contentDescription,
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onClick()
                },
            ),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = contentDescription,
            tint = tint,
            modifier = Modifier.size(iconSize),
        )
    }
}

@Composable
internal fun VaultActionTile(
    label: String,
    @DrawableRes icon: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    warningTone: Boolean = false,
    subtitle: String? = null,
) {
    val colors = VaultTheme.colors
    val view = LocalView.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed && enabled) 0.97f else 1f,
        animationSpec = tween(durationMillis = 110, easing = VaultEaseOut),
        label = "vault_tile_scale",
    )

    val shape = RoundedCornerShape(14.dp)
    val specular = colors.topSpecular
    val targetBg = when {
        warningTone -> colors.warningSubtle
        pressed && enabled -> colors.elevated
        else -> colors.surface
    }
    val targetBorder = when {
        warningTone -> colors.warningBorder
        pressed && enabled -> colors.accentBorder
        else -> colors.border
    }
    val bg by animateColorAsState(
        targetValue = targetBg,
        animationSpec = tween(durationMillis = 140, easing = VaultEaseOut),
        label = "vault_tile_bg",
    )
    val border by animateColorAsState(
        targetValue = targetBorder,
        animationSpec = tween(durationMillis = 140, easing = VaultEaseOut),
        label = "vault_tile_border",
    )
    val iconTint = if (warningTone) colors.warning else colors.accent

    Surface(
        modifier = modifier
            .scale(scale)
            .alpha(if (enabled) 1f else 0.45f)
            .heightIn(min = 86.dp)
            .clip(shape)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onClick()
                },
            )
            .drawWithContent {
                drawContent()
                if (colors.isDark && !warningTone) {
                    val inset = 14.dp.toPx()
                    drawLine(
                        color = specular,
                        start = Offset(inset, 1.dp.toPx()),
                        end = Offset(size.width - inset, 1.dp.toPx()),
                        strokeWidth = 1.dp.toPx(),
                    )
                }
            },
        shape = shape,
        color = bg,
        border = BorderStroke(1.dp, border),
        tonalElevation = 0.dp,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = iconTint,
                modifier = Modifier.size(22.dp),
            )
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelLarge.copy(fontSize = 13.5.sp),
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (subtitle != null) {
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.5.sp),
                        color = colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@Composable
internal fun VaultVolumeSlider(
    value: Float,
    onValueChange: (Float) -> Unit,
    modifier: Modifier = Modifier,
    valueRange: ClosedFloatingPointRange<Float> = 0f..100f,
    enabled: Boolean = true,
    onValueChangeFinished: (() -> Unit)? = null,
) {
    val colors = VaultTheme.colors
    var dragging by remember { mutableStateOf(false) }
    val thumbScale by animateFloatAsState(
        targetValue = if (dragging) 1.14f else 1f,
        animationSpec = tween(durationMillis = 120, easing = VaultEaseOut),
        label = "vault_slider_thumb",
    )

    val latestOnChange by rememberUpdatedState(onValueChange)
    val latestOnFinished by rememberUpdatedState(onValueChangeFinished)
    val span = (valueRange.endInclusive - valueRange.start).coerceAtLeast(0.0001f)
    val fraction = ((value - valueRange.start) / span).coerceIn(0f, 1f)

    fun mapOffsetToValue(x: Float, width: Float, thumbRadiusPx: Float): Float {
        val usable = (width - thumbRadiusPx * 2f).coerceAtLeast(1f)
        val clamped = ((x - thumbRadiusPx) / usable).coerceIn(0f, 1f)
        return valueRange.start + clamped * span
    }

    val trackInactive = colors.surfaceActive
    val trackActive = colors.accent
    val thumbFill = if (colors.isDark) Color(0xFFF4F4F6) else Color.White
    val thumbRing = colors.accent
    val thumbShadow = Color.Black.copy(alpha = if (colors.isDark) 0.45f else 0.22f)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(36.dp)
            .alpha(if (enabled) 1f else 0.45f)
            .semantics {
                progressBarRangeInfo = ProgressBarRangeInfo(value, valueRange)
            }
            .pointerInput(enabled, valueRange) {
                if (!enabled) return@pointerInput
                detectTapGestures { offset ->
                    val radiusPx = 9.dp.toPx()
                    val next = mapOffsetToValue(offset.x, size.width.toFloat(), radiusPx)
                    latestOnChange(next)
                    latestOnFinished?.invoke()
                }
            }
            .pointerInput(enabled, valueRange) {
                if (!enabled) return@pointerInput
                detectHorizontalDragGestures(
                    onDragStart = { offset ->
                        dragging = true
                        val radiusPx = 9.dp.toPx()
                        latestOnChange(mapOffsetToValue(offset.x, size.width.toFloat(), radiusPx))
                    },
                    onDragEnd = {
                        dragging = false
                        latestOnFinished?.invoke()
                    },
                    onDragCancel = {
                        dragging = false
                        latestOnFinished?.invoke()
                    },
                    onHorizontalDrag = { change, _ ->
                        change.consume()
                        val radiusPx = 9.dp.toPx()
                        latestOnChange(mapOffsetToValue(change.position.x, size.width.toFloat(), radiusPx))
                    },
                )
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(36.dp),
        ) {
            val trackHeight = 6.dp.toPx()
            val thumbRadius = 9.dp.toPx()
            val centerY = size.height / 2f
            val startX = thumbRadius
            val endX = (size.width - thumbRadius).coerceAtLeast(startX + 1f)
            val usableWidth = endX - startX
            val thumbCenterX = startX + usableWidth * fraction
            val corner = CornerRadius(trackHeight / 2f, trackHeight / 2f)

            // Background rounded track
            drawRoundRect(
                color = trackInactive,
                topLeft = Offset(startX, centerY - trackHeight / 2f),
                size = Size(usableWidth, trackHeight),
                cornerRadius = corner,
            )

            // Signal Orange active fill
            val activeWidth = (thumbCenterX - startX).coerceAtLeast(0f)
            if (activeWidth > 0f) {
                drawRoundRect(
                    color = trackActive,
                    topLeft = Offset(startX, centerY - trackHeight / 2f),
                    size = Size(activeWidth, trackHeight),
                    cornerRadius = corner,
                )
            }

            val scaledRadius = thumbRadius * thumbScale

            // Soft contact shadow under thumb
            drawCircle(
                color = thumbShadow,
                radius = scaledRadius + 1.5.dp.toPx(),
                center = Offset(thumbCenterX, centerY + 1.dp.toPx()),
            )

            // Contrast outer ring in Vault Orange
            drawCircle(
                color = thumbRing,
                radius = scaledRadius,
                center = Offset(thumbCenterX, centerY),
            )

            // Clean inner circle
            drawCircle(
                color = thumbFill,
                radius = (scaledRadius - 2.2.dp.toPx()).coerceAtLeast(2f),
                center = Offset(thumbCenterX, centerY),
            )
        }
    }
}

@Composable
internal fun VaultProgressBar(
    progress: Float?,
    modifier: Modifier = Modifier,
    color: Color? = null,
) {
    val colors = VaultTheme.colors
    val fill = color ?: colors.accent
    val shape = RoundedCornerShape(999.dp)
    if (progress == null) {
        val infinite = rememberInfiniteTransition(label = "vault_progress_indeterminate")
        val shift by infinite.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(tween(1100, easing = FastOutSlowInEasing), RepeatMode.Reverse),
            label = "vault_progress_shift",
        )
        Box(
            modifier = modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(shape)
                .background(colors.surfaceActive),
        ) {
            Canvas(Modifier.fillMaxWidth().height(6.dp)) {
                val barW = size.width * 0.35f
                val left = (size.width - barW) * shift
                drawRoundRect(
                    color = fill,
                    topLeft = Offset(left, 0f),
                    size = Size(barW, size.height),
                    cornerRadius = CornerRadius(size.height / 2f, size.height / 2f),
                )
            }
        }
    } else {
        val animated by animateFloatAsState(
            targetValue = progress.coerceIn(0f, 1f),
            animationSpec = tween(180, easing = VaultEaseOut),
            label = "vault_progress_val",
        )
        Box(
            modifier = modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(shape)
                .background(colors.surfaceActive),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(animated)
                    .height(6.dp)
                    .background(fill, shape),
            )
        }
    }
}

@Composable
internal fun VaultSwitch(
    checked: Boolean,
    onCheckedChange: ((Boolean) -> Unit)?,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val colors = VaultTheme.colors
    val trackColor by animateColorAsState(
        targetValue = if (checked) colors.accent else colors.surfaceActive,
        animationSpec = tween(160, easing = VaultEaseOut),
        label = "vault_switch_track",
    )
    val thumbOffset by animateDpAsState(
        targetValue = if (checked) 20.dp else 0.dp,
        animationSpec = tween(170, easing = VaultEaseOut),
        label = "vault_switch_thumb",
    )
    val clickableMod = if (onCheckedChange != null) {
        Modifier.clickable(
            enabled = enabled,
            role = Role.Switch,
            onClick = { onCheckedChange(!checked) },
        )
    } else {
        Modifier
    }

    Box(
        modifier = modifier
            .size(width = 44.dp, height = 24.dp)
            .alpha(if (enabled) 1f else 0.45f)
            .clip(CircleShape)
            .background(trackColor)
            .border(1.dp, if (checked) colors.accent else colors.borderStrong, CircleShape)
            .then(clickableMod)
            .padding(3.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        Box(
            modifier = Modifier
                .padding(start = thumbOffset)
                .size(18.dp)
                .background(Color.White, CircleShape),
        )
    }
}

@Composable
internal fun VaultTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    error: String? = null,
    monospace: Boolean = false,
    @DrawableRes leadingIcon: Int? = null,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
) {
    val colors = VaultTheme.colors
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    val hasError = !error.isNullOrBlank()
    val border by animateColorAsState(
        targetValue = when {
            hasError -> colors.error
            focused -> colors.accent
            else -> colors.borderStrong
        },
        animationSpec = tween(150, easing = VaultEaseOut),
        label = "vault_input_border",
    )
    val textStyle = (if (monospace) {
        MaterialTheme.typography.bodyLarge.copy(fontFamily = JetBrainsMonoFamily, fontFeatureSettings = "tnum")
    } else {
        MaterialTheme.typography.bodyLarge
    }).copy(color = colors.textPrimary, fontSize = 15.sp)

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = if (hasError) colors.error else colors.textSecondary,
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .background(colors.canvas, RoundedCornerShape(10.dp))
                .border(if (focused || hasError) 1.5.dp else 1.dp, border, RoundedCornerShape(10.dp))
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (leadingIcon != null) {
                Icon(
                    painter = painterResource(leadingIcon),
                    contentDescription = null,
                    tint = when {
                        hasError -> colors.error
                        focused -> colors.accent
                        else -> colors.textMuted
                    },
                    modifier = Modifier.size(18.dp),
                )
            }
            Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                if (value.isEmpty() && placeholder != null) {
                    Text(placeholder, style = textStyle, color = colors.textMuted)
                }
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    textStyle = textStyle,
                    cursorBrush = SolidColor(colors.accent),
                    interactionSource = interaction,
                    keyboardOptions = keyboardOptions,
                    keyboardActions = keyboardActions,
                )
            }
        }
        if (hasError) {
            Text(
                text = error!!,
                style = MaterialTheme.typography.bodySmall.copy(fontSize = 12.sp),
                color = colors.error,
            )
        }
    }
}

@Composable
internal fun VaultTextFieldValue(
    value: TextFieldValue,
    onValueChange: (TextFieldValue) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
) {
    val colors = VaultTheme.colors
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    val border by animateColorAsState(
        targetValue = if (focused) colors.accent else colors.borderStrong,
        animationSpec = tween(150, easing = VaultEaseOut),
        label = "vault_tfv_border",
    )
    val textStyle: TextStyle = MaterialTheme.typography.bodyLarge.copy(color = colors.textPrimary, fontSize = 15.sp)

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(text = label, style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .background(colors.canvas, RoundedCornerShape(10.dp))
                .border(if (focused) 1.5.dp else 1.dp, border, RoundedCornerShape(10.dp))
                .padding(horizontal = 12.dp, vertical = 12.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                textStyle = textStyle,
                cursorBrush = SolidColor(colors.accent),
                interactionSource = interaction,
                keyboardOptions = keyboardOptions,
                keyboardActions = keyboardActions,
            )
        }
    }
}

internal enum class VaultBadgeTone { Neutral, Accent, Connected, Warning, Error }

@Composable
internal fun VaultBadge(
    text: String,
    modifier: Modifier = Modifier,
    tone: VaultBadgeTone = VaultBadgeTone.Neutral,
    dot: Boolean = false,
    pulse: Boolean = false,
) {
    val colors = VaultTheme.colors
    val (bg, border, fg, dotTint) = when (tone) {
        VaultBadgeTone.Neutral -> listOf(colors.elevated, colors.border, colors.textSecondary, colors.textMuted)
        VaultBadgeTone.Accent -> listOf(colors.accentSubtle, colors.accentBorder, colors.accentText, colors.accent)
        VaultBadgeTone.Connected -> listOf(colors.connectedSubtle, colors.connectedBorder, colors.connectedText, colors.connected)
        VaultBadgeTone.Warning -> listOf(colors.warningSubtle, colors.warningBorder, colors.warning, colors.warning)
        VaultBadgeTone.Error -> listOf(colors.errorSubtle, colors.errorBorder, colors.error, colors.error)
    }

    Row(
        modifier = modifier
            .background(bg, CircleShape)
            .border(1.dp, border, CircleShape)
            .padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (dot) {
            VaultStatusDot(color = dotTint, pulse = pulse)
        }
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold, fontSize = 11.5.sp),
            color = fg,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
internal fun VaultStatusDot(
    color: Color,
    modifier: Modifier = Modifier,
    size: Dp = 7.dp,
    pulse: Boolean = false,
) {
    if (!pulse) {
        Box(modifier.size(size).background(color, CircleShape))
        return
    }
    val transition = rememberInfiniteTransition(label = "vault_dot_pulse")
    val alpha by transition.animateFloat(
        initialValue = 1f,
        targetValue = 0.25f,
        animationSpec = infiniteRepeatable(tween(900, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "vault_dot_alpha",
    )
    Box(modifier.size(size).alpha(alpha).background(color, CircleShape))
}

@Composable
internal fun VaultBreadcrumbPath(
    segments: List<String>,
    modifier: Modifier = Modifier,
    prefix: String? = null,
) {
    val colors = VaultTheme.colors
    Box(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(if (colors.isDark) colors.elevated.copy(alpha = 0.65f) else colors.elevated)
            .padding(horizontal = 10.dp, vertical = 8.dp),
    ) {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            if (prefix != null) {
                Box(
                    modifier = Modifier
                        .align(Alignment.CenterVertically)
                        .padding(end = 4.dp)
                        .background(colors.accentSubtle, RoundedCornerShape(5.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                    Text(
                        text = prefix,
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontWeight = FontWeight.Bold,
                            fontSize = 10.5.sp,
                        ),
                        color = colors.accentText,
                    )
                }
            }
            segments.forEachIndexed { index, segment ->
                val isLast = index == segments.lastIndex
                if (index > 0) {
                    Icon(
                        painter = painterResource(R.drawable.ic_vault_chevron_right),
                        contentDescription = null,
                        tint = colors.textMuted,
                        modifier = Modifier.align(Alignment.CenterVertically).size(13.dp),
                    )
                }
                Text(
                    text = segment,
                    style = MaterialTheme.typography.bodySmall.copy(
                        fontWeight = if (isLast) FontWeight.SemiBold else FontWeight.Normal,
                        fontSize = 12.sp,
                    ),
                    color = if (isLast) colors.textPrimary else colors.textSecondary,
                    modifier = Modifier.align(Alignment.CenterVertically),
                )
            }
        }
    }
}

@Composable
internal fun VaultBottomBar(
    selected: Destination,
    unread: Boolean,
    onSelect: (Destination) -> Unit,
) {
    val colors = VaultTheme.colors
    val notice = stringResource(R.string.phase4_unread)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(colors.bottomBar)
            .windowInsetsPadding(
                WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal),
            ),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(1.dp)
                .background(colors.border),
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Destination.entries.forEach { destination ->
                val active = destination == selected
                val hasUnread = destination == Destination.Guides && unread
                val tint by animateColorAsState(
                    targetValue = if (active) colors.accent else colors.textSecondary,
                    animationSpec = tween(160, easing = VaultEaseOut),
                    label = "nav_tint",
                )
                val indicatorWidth by animateDpAsState(
                    targetValue = if (active) 24.dp else 0.dp,
                    animationSpec = tween(180, easing = VaultEaseOut),
                    label = "nav_indicator",
                )

                Column(
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 52.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(role = Role.Tab, onClick = { onSelect(destination) })
                        .semantics { if (hasUnread) stateDescription = notice }
                        .padding(vertical = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
                ) {
                    Box(
                        modifier = Modifier
                            .height(2.5.dp)
                            .width(indicatorWidth)
                            .background(colors.accent, CircleShape),
                    )
                    Box(Modifier.size(22.dp), contentAlignment = Alignment.Center) {
                        Icon(
                            painter = painterResource(destination.icon),
                            contentDescription = null,
                            tint = tint,
                            modifier = Modifier.size(19.dp),
                        )
                        androidx.compose.animation.AnimatedVisibility(
                            visible = hasUnread,
                            modifier = Modifier.align(Alignment.TopEnd),
                            enter = fadeIn(tween(150)),
                            exit = fadeOut(tween(150)),
                        ) {
                            Box(Modifier.size(6.dp).background(colors.accent, CircleShape))
                        }
                    }
                    Text(
                        text = stringResource(destination.label),
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                            fontSize = 11.sp,
                        ),
                        color = if (active) colors.textPrimary else colors.textSecondary,
                        textAlign = TextAlign.Center,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

internal enum class VaultToastTone { Success, Warning, Error, Info }

internal data class VaultToastMessage(
    val id: Long,
    val text: String,
    val tone: VaultToastTone,
)

@Stable
internal class VaultToastController {
    var current by mutableStateOf<VaultToastMessage?>(null)
        private set
    private var seq = 0L

    fun show(text: String, tone: VaultToastTone = VaultToastTone.Info) {
        current = VaultToastMessage(++seq, text, tone)
    }

    fun success(text: String) = show(text, VaultToastTone.Success)
    fun warning(text: String) = show(text, VaultToastTone.Warning)
    fun error(text: String) = show(text, VaultToastTone.Error)
    fun info(text: String) = show(text, VaultToastTone.Info)
    fun dismiss() {
        current = null
    }
}

internal val LocalVaultToast = compositionLocalOf<VaultToastController> {
    error("LocalVaultToast not provided")
}

@Composable
internal fun VaultToastHost(
    controller: VaultToastController,
    modifier: Modifier = Modifier,
) {
    val item = controller.current
    LaunchedEffect(item?.id) {
        if (item != null) {
            delay(if (item.tone == VaultToastTone.Error) 4200L else 2800L)
            if (controller.current?.id == item.id) controller.dismiss()
        }
    }

    AnimatedVisibility(
        visible = item != null,
        modifier = modifier.padding(horizontal = 16.dp, vertical = 14.dp),
        enter = slideInVertically(tween(180, easing = VaultEaseOut)) { it / 2 } + fadeIn(tween(180)),
        exit = slideOutVertically(tween(140, easing = VaultEaseOut)) { it / 2 } + fadeOut(tween(140)),
    ) {
        val current = item ?: return@AnimatedVisibility
        val colors = VaultTheme.colors
        val (icon, tint, iconBg, border) = when (current.tone) {
            VaultToastTone.Success -> listOf(R.drawable.ic_vault_check, colors.connected, colors.connectedSubtle, colors.connectedBorder)
            VaultToastTone.Warning -> listOf(R.drawable.ic_vault_alert, colors.warning, colors.warningSubtle, colors.warningBorder)
            VaultToastTone.Error -> listOf(R.drawable.ic_vault_alert, colors.error, colors.errorSubtle, colors.errorBorder)
            VaultToastTone.Info -> listOf(R.drawable.ic_vault_shield_check, colors.accent, colors.accentSubtle, colors.accentBorder)
        }
        val iconRes = icon as Int
        val tintColor = tint as Color
        val bgTint = iconBg as Color
        val borderColor = border as Color

        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(10.dp, RoundedCornerShape(12.dp), ambientColor = Color.Black.copy(0.35f), spotColor = Color.Black.copy(0.35f))
                .clickable(onClick = controller::dismiss),
            shape = RoundedCornerShape(12.dp),
            color = colors.elevated,
            border = BorderStroke(1.dp, borderColor),
            tonalElevation = 0.dp,
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 11.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .background(bgTint, RoundedCornerShape(8.dp))
                        .border(1.dp, borderColor, RoundedCornerShape(8.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(painterResource(iconRes), null, tint = tintColor, modifier = Modifier.size(15.dp))
                }
                Text(
                    text = current.text,
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                    color = colors.textPrimary,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
internal fun VaultAlertDialog(
    title: String,
    onDismissRequest: () -> Unit,
    @DrawableRes icon: Int? = null,
    dangerIcon: Boolean = false,
    dismissOnClickOutside: Boolean = true,
    body: @Composable ColumnScope.() -> Unit,
    actions: @Composable () -> Unit,
) {
    val colors = VaultTheme.colors
    Dialog(
        onDismissRequest = onDismissRequest,
        properties = DialogProperties(
            dismissOnBackPress = dismissOnClickOutside,
            dismissOnClickOutside = dismissOnClickOutside,
            usePlatformDefaultWidth = false,
        ),
    ) {
        VaultCard(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp),
            elevated = true,
            contentPadding = PaddingValues(20.dp),
            borderColor = colors.borderStrong,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (icon != null) {
                    val badgeBg = if (dangerIcon) colors.errorSubtle else colors.accentSubtle
                    val badgeBorder = if (dangerIcon) colors.errorBorder else colors.accentBorder
                    val badgeTint = if (dangerIcon) colors.error else colors.accent
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .background(badgeBg, RoundedCornerShape(10.dp))
                            .border(1.dp, badgeBorder, RoundedCornerShape(10.dp)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(painterResource(icon), null, tint = badgeTint, modifier = Modifier.size(19.dp))
                    }
                }
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleLarge.copy(fontSize = 18.sp),
                    color = colors.textPrimary,
                    modifier = Modifier.weight(1f),
                )
            }
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                content = body,
            )
            Spacer(Modifier.height(2.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                actions()
            }
        }
    }
}
