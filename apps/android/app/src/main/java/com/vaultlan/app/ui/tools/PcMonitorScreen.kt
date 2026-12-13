package com.vaultlan.app.ui.tools

import android.text.format.Formatter
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.tools.SystemStatsSample
import com.vaultlan.app.tools.formatUptime
import com.vaultlan.app.ui.components.VaultBadge
import com.vaultlan.app.ui.components.VaultBadgeTone
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultGroupedRow
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.theme.VaultMonoStyle
import com.vaultlan.app.ui.theme.VaultTheme
import org.json.JSONObject
import kotlin.math.roundToInt

@Composable
internal fun PcMonitorScreen(
    connected: Boolean,
    latest: SystemStatsSample?,
    history: List<SystemStatsSample>,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val colors = VaultTheme.colors

    // Strictly On-Demand: subscribe ONLY while this screen is mounted (0% idle overhead on PC!)
    DisposableEffect(connected) {
        if (connected) {
            ExchangePort.send(MessageType.SYSTEM_STATS_SUBSCRIBE, JSONObject().put("active", true))
        }
        onDispose {
            ExchangePort.send(MessageType.SYSTEM_STATS_SUBSCRIBE, JSONObject().put("active", false))
        }
    }

    val cpuSeries = history.map { it.cpuPercent.coerceIn(0f, 100f) / 100f }
    val ramSeries = history.map { sample ->
        if (sample.ramTotalBytes > 0L) {
            (sample.ramUsedBytes.toFloat() / sample.ramTotalBytes.toFloat()).coerceIn(0f, 1f)
        } else {
            0f
        }
    }
    val ramPercent = latest?.let { s ->
        if (s.ramTotalBytes > 0L) ((s.ramUsedBytes.toDouble() / s.ramTotalBytes.toDouble()) * 100.0).roundToInt() else 0
    } ?: 0

    Dialog(
        onDismissRequest = onClose,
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
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultIconButton(
                    icon = R.drawable.ic_vault_arrow_back,
                    contentDescription = stringResource(R.string.ui_back),
                    onClick = onClose,
                    tint = colors.textPrimary,
                    backgroundColor = colors.surface,
                    size = 44.dp,
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.tools_monitor_title),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = latest?.hostname?.takeIf { it.isNotBlank() }
                            ?: stringResource(R.string.tools_monitor_waiting),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                        maxLines = 1,
                    )
                }
                if (latest != null) {
                    VaultBadge(
                        text = stringResource(R.string.tools_monitor_live),
                        tone = VaultBadgeTone.Connected,
                        dot = true,
                        pulse = true,
                    )
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                // Single unified telemetry group with hairline dividers (zero card soup)
                VaultGroupedList {
                    // CPU Row + Sparkline
                    VaultGroupedRow(contentPadding = PaddingValues(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = stringResource(R.string.tools_monitor_cpu),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = colors.textSecondary,
                                )
                                Text(
                                    text = latest?.let { "%.1f%%".format(it.cpuPercent) } ?: "—",
                                    style = VaultMonoStyle.copy(fontSize = 28.sp),
                                    color = colors.textPrimary,
                                )
                            }
                            Text(
                                text = stringResource(R.string.tools_monitor_window),
                                style = VaultMonoStyle.copy(fontSize = 11.sp),
                                color = colors.textMuted,
                            )
                        }
                        SparklineGraph(
                            samples = cpuSeries,
                            strokeColor = colors.accent,
                            gridColor = colors.divider,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(84.dp),
                        )
                    }

                    VaultGroupedDivider(startIndent = 0.dp)

                    // RAM Row + Sparkline
                    VaultGroupedRow(contentPadding = PaddingValues(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = stringResource(R.string.tools_monitor_ram),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = colors.textSecondary,
                                )
                                Text(
                                    text = latest?.let { "$ramPercent%" } ?: "—",
                                    style = VaultMonoStyle.copy(fontSize = 28.sp),
                                    color = colors.textPrimary,
                                )
                            }
                            if (latest != null && latest.ramTotalBytes > 0L) {
                                Text(
                                    text = "${Formatter.formatShortFileSize(context, latest.ramUsedBytes)} / ${Formatter.formatShortFileSize(context, latest.ramTotalBytes)}",
                                    style = VaultMonoStyle.copy(fontSize = 12.sp),
                                    color = colors.textSecondary,
                                )
                            }
                        }
                        SparklineGraph(
                            samples = ramSeries,
                            strokeColor = colors.accent,
                            gridColor = colors.divider,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(84.dp),
                        )
                    }

                    VaultGroupedDivider(startIndent = 0.dp)

                    // Uptime Row
                    VaultGroupedRow(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = stringResource(R.string.tools_monitor_uptime),
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.textSecondary,
                            )
                            Text(
                                text = latest?.let { formatUptime(it.uptimeSec) } ?: "—",
                                style = VaultMonoStyle.copy(fontSize = 14.sp),
                                color = colors.textPrimary,
                            )
                        }
                    }
                }

                Text(
                    text = stringResource(R.string.tools_monitor_idle_note),
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textMuted,
                    modifier = Modifier.padding(horizontal = 4.dp),
                )
            }
        }
    }
}

@Composable
private fun SparklineGraph(
    samples: List<Float>,
    strokeColor: Color,
    gridColor: Color,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val padY = 6.dp.toPx()
        val usableH = (h - padY * 2f).coerceAtLeast(1f)

        // Subtle horizontal 50% and baseline guide hairlines
        drawLine(
            color = gridColor,
            start = Offset(0f, padY + usableH * 0.5f),
            end = Offset(w, padY + usableH * 0.5f),
            strokeWidth = 1.dp.toPx(),
        )
        drawLine(
            color = gridColor,
            start = Offset(0f, h - padY),
            end = Offset(w, h - padY),
            strokeWidth = 1.dp.toPx(),
        )

        if (samples.size < 2) {
            val single = samples.firstOrNull() ?: 0f
            val y = padY + usableH * (1f - single)
            drawCircle(color = strokeColor, radius = 3.dp.toPx(), center = Offset(w - 4.dp.toPx(), y))
            return@Canvas
        }

        val stepX = w / (samples.size - 1).toFloat()
        val linePath = Path()
        val fillPath = Path()
        samples.forEachIndexed { idx, value ->
            val x = idx * stepX
            val y = padY + usableH * (1f - value.coerceIn(0f, 1f))
            if (idx == 0) {
                linePath.moveTo(x, y)
                fillPath.moveTo(x, h - padY)
                fillPath.lineTo(x, y)
            } else {
                linePath.lineTo(x, y)
                fillPath.lineTo(x, y)
            }
        }
        fillPath.lineTo(w, h - padY)
        fillPath.close()

        drawPath(
            path = fillPath,
            brush = Brush.verticalGradient(
                colors = listOf(strokeColor.copy(alpha = 0.24f), strokeColor.copy(alpha = 0.0f)),
                startY = padY,
                endY = h - padY,
            ),
        )
        drawPath(
            path = linePath,
            color = strokeColor,
            style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        val lastY = padY + usableH * (1f - samples.last().coerceIn(0f, 1f))
        drawCircle(color = strokeColor, radius = 3.5.dp.toPx(), center = Offset(w, lastY))
    }
}
