package com.vaultlan.app.ui.tools

import android.Manifest
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.ImageDecoder
import android.graphics.Paint
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultBreadcrumbPath
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultEaseOut
import com.vaultlan.app.ui.components.VaultGroupedDivider
import com.vaultlan.app.ui.components.VaultGroupedList
import com.vaultlan.app.ui.components.VaultGroupedRow
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.components.VaultSwitch
import com.vaultlan.app.ui.connection.canUseCamera
import com.vaultlan.app.ui.theme.VaultTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

private const val MAX_SCAN_EDGE = 2000

@Composable
internal fun ScannerToolScreen(
    initialMode: String = "DOCUMENT",
    initialCopyToClipboard: Boolean = true,
    connected: Boolean,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors
    val scope = rememberCoroutineScope()

    var mode by rememberSaveable(initialMode) { mutableStateOf(if (initialMode == "PHOTO") "PHOTO" else "DOCUMENT") }
    var copyToClipboard by rememberSaveable(initialCopyToClipboard) { mutableStateOf(initialCopyToClipboard) }
    var processing by remember { mutableStateOf(false) }
    var cameraDenied by rememberSaveable { mutableStateOf(false) }
    var pendingCaptureFile by remember { mutableStateOf<File?>(null) }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        if (context.canUseCamera()) cameraDenied = false
    }

    fun processSource(uri: Uri?, rawFile: File?) {
        if (!connected) {
            rawFile?.delete()
            toast.warning(context.getString(R.string.exchange_connect_first))
            return
        }
        processing = true
        val chosenMode = mode
        val chosenPurpose = if (copyToClipboard) "SCAN_CLIPBOARD" else "SCAN_FILE"
        scope.launch {
            val processedFile = withContext(Dispatchers.Default) {
                runCatching {
                    val bitmap = if (rawFile != null) {
                        decodeDownscaledFile(rawFile, MAX_SCAN_EDGE)
                    } else if (uri != null) {
                        decodeDownscaledUri(context, uri, MAX_SCAN_EDGE)
                    } else {
                        null
                    }
                    rawFile?.delete()
                    val sourceBitmap = bitmap ?: return@runCatching null
                    val finalBitmap = if (chosenMode == "DOCUMENT") {
                        applyDocumentEnhancement(sourceBitmap).also {
                            if (it !== sourceBitmap) sourceBitmap.recycle()
                        }
                    } else {
                        sourceBitmap
                    }
                    val outDir = File(context.cacheDir, "scans").apply { mkdirs() }
                    val outFile = File(outDir, "processed_${UUID.randomUUID()}.jpg")
                    outFile.outputStream().buffered().use { out ->
                        finalBitmap.compress(Bitmap.CompressFormat.JPEG, 88, out)
                    }
                    finalBitmap.recycle()
                    outFile
                }.getOrNull()
            }
            if (processedFile == null) {
                processing = false
                toast.error(context.getString(R.string.tools_scanner_error))
                return@launch
            }
            val started = ExchangePort.sendScanFile(processedFile, "scan.jpg", chosenPurpose) { ok ->
                processing = false
                if (ok) {
                    toast.success(
                        context.getString(
                            if (chosenPurpose == "SCAN_CLIPBOARD") {
                                R.string.tools_scanner_sent_clipboard
                            } else {
                                R.string.tools_scanner_sent_file
                            },
                        ),
                    )
                } else {
                    toast.error(context.getString(R.string.tools_scanner_error))
                }
            }
            if (!started) {
                processing = false
                toast.error(context.getString(R.string.tools_scanner_error))
            }
        }
    }

    val takePictureLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { saved ->
        val file = pendingCaptureFile
        pendingCaptureFile = null
        if (saved && file != null && file.exists() && file.length() > 0L) {
            processSource(uri = null, rawFile = file)
        } else {
            runCatching { file?.delete() }
        }
    }

    fun launchCameraCapture() {
        runCatching {
            val dir = File(context.cacheDir, "scans").apply { mkdirs() }
            val file = File(dir, "capture_${UUID.randomUUID()}.jpg")
            pendingCaptureFile = file
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            takePictureLauncher.launch(uri)
        }.onFailure {
            pendingCaptureFile?.delete()
            pendingCaptureFile = null
            toast.error(context.getString(R.string.lan_camera_unavailable))
        }
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted && context.canUseCamera()) {
            cameraDenied = false
            launchCameraCapture()
        } else {
            cameraDenied = true
        }
    }

    val galleryLauncher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            processSource(uri = uri, rawFile = null)
        }
    }

    Dialog(
        onDismissRequest = { if (!processing) onClose() },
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
            // Top bar
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                VaultIconButton(
                    icon = R.drawable.ic_vault_arrow_back,
                    contentDescription = stringResource(R.string.ui_back),
                    onClick = { if (!processing) onClose() },
                    tint = colors.textPrimary,
                    backgroundColor = colors.surface,
                    size = 44.dp,
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.tools_scanner_title),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = stringResource(R.string.tools_scanner_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                // Settings group: Mode + Copy to Ctrl+V
                VaultGroupedList {
                    VaultGroupedRow(contentPadding = PaddingValues(16.dp)) {
                        Text(
                            text = stringResource(R.string.tools_scanner_mode_label),
                            style = MaterialTheme.typography.titleSmall,
                            color = colors.textPrimary,
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.canvas)
                                .border(1.dp, colors.border, RoundedCornerShape(10.dp))
                                .padding(3.dp),
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            listOf(
                                "DOCUMENT" to R.string.tools_scanner_mode_document,
                                "PHOTO" to R.string.tools_scanner_mode_photo,
                            ).forEach { (value, labelRes) ->
                                val active = mode == value
                                val bg by animateColorAsState(
                                    targetValue = if (active) colors.accentSubtle else Color.Transparent,
                                    animationSpec = tween(150, easing = VaultEaseOut),
                                    label = "scan_mode_bg_$value",
                                )
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 40.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(bg)
                                        .clickable(role = Role.RadioButton) {
                                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                                            mode = value
                                        }
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(
                                        text = stringResource(labelRes),
                                        style = MaterialTheme.typography.labelLarge.copy(
                                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                        ),
                                        color = if (active) colors.accentText else colors.textSecondary,
                                        maxLines = 1,
                                    )
                                }
                            }
                        }
                    }

                    VaultGroupedDivider(startIndent = 16.dp)

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 56.dp)
                            .toggleable(
                                value = copyToClipboard,
                                role = Role.Switch,
                                onValueChange = { copyToClipboard = it },
                            )
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.tools_scanner_copy_toggle),
                                style = MaterialTheme.typography.titleSmall,
                                color = colors.textPrimary,
                            )
                            Text(
                                text = stringResource(R.string.tools_scanner_copy_hint),
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textSecondary,
                            )
                        }
                        VaultSwitch(checked = copyToClipboard, onCheckedChange = null)
                    }
                }

                if (cameraDenied) {
                    VaultCard(
                        contentPadding = PaddingValues(16.dp),
                        borderColor = colors.warningBorder,
                    ) {
                        Text(
                            text = stringResource(R.string.ui_qr_permission_title),
                            style = MaterialTheme.typography.titleSmall,
                            color = colors.textPrimary,
                        )
                        Text(
                            text = stringResource(R.string.lan_camera_denied),
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                        VaultBreadcrumbPath(
                            prefix = stringResource(R.string.ui_path_prefix_android),
                            segments = listOf(
                                stringResource(R.string.permission_path_settings),
                                stringResource(R.string.permission_path_apps),
                                stringResource(R.string.app_name),
                                stringResource(R.string.permission_path_permissions),
                                stringResource(R.string.permission_path_camera),
                            ),
                        )
                        VaultButton(
                            text = stringResource(R.string.ui_qr_open_settings),
                            onClick = {
                                val intent = Intent(
                                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.fromParts("package", context.packageName, null),
                                )
                                runCatching { context.startActivity(intent) }
                            },
                            variant = VaultButtonVariant.Secondary,
                            compact = true,
                        )
                    }
                }

                if (processing) {
                    VaultCard(contentPadding = PaddingValues(18.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(22.dp),
                                color = colors.accent,
                                strokeWidth = 2.5.dp,
                            )
                            Text(
                                text = stringResource(R.string.tools_scanner_processing),
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.textPrimary,
                            )
                        }
                    }
                }
            }

            // Bottom Primary & Secondary Capture Actions
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                VaultButton(
                    text = stringResource(R.string.tools_scanner_take_photo),
                    onClick = {
                        if (context.canUseCamera()) {
                            launchCameraCapture()
                        } else {
                            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                        }
                    },
                    variant = VaultButtonVariant.Primary,
                    icon = R.drawable.ic_vault_camera,
                    enabled = connected && !processing,
                    modifier = Modifier.fillMaxWidth(),
                )
                VaultButton(
                    text = stringResource(R.string.tools_scanner_pick_gallery),
                    onClick = {
                        runCatching { galleryLauncher.launch("image/*") }.onFailure {
                            toast.error(context.getString(R.string.tools_scanner_error))
                        }
                    },
                    variant = VaultButtonVariant.Secondary,
                    icon = R.drawable.ic_vault_image,
                    enabled = connected && !processing,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

private fun decodeDownscaledFile(file: File, maxEdge: Int): Bitmap? {
    if (Build.VERSION.SDK_INT >= 28) {
        val source = ImageDecoder.createSource(file)
        return ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val w = info.size.width
            val h = info.size.height
            val longest = max(w, h)
            if (longest > maxEdge) {
                val scale = maxEdge.toFloat() / longest.toFloat()
                decoder.setTargetSize((w * scale).roundToInt().coerceAtLeast(1), (h * scale).roundToInt().coerceAtLeast(1))
            }
        }
    }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, bounds)
    val sample = computeInSampleSize(bounds.outWidth, bounds.outHeight, maxEdge)
    val decoded = BitmapFactory.decodeFile(
        file.absolutePath,
        BitmapFactory.Options().apply { inSampleSize = sample },
    ) ?: return null
    return scaleDownIfNeeded(decoded, maxEdge)
}

private fun decodeDownscaledUri(context: Context, uri: Uri, maxEdge: Int): Bitmap? {
    if (Build.VERSION.SDK_INT >= 28) {
        val source = ImageDecoder.createSource(context.contentResolver, uri)
        return ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val w = info.size.width
            val h = info.size.height
            val longest = max(w, h)
            if (longest > maxEdge) {
                val scale = maxEdge.toFloat() / longest.toFloat()
                decoder.setTargetSize((w * scale).roundToInt().coerceAtLeast(1), (h * scale).roundToInt().coerceAtLeast(1))
            }
        }
    }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    val sample = computeInSampleSize(bounds.outWidth, bounds.outHeight, maxEdge)
    val decoded = context.contentResolver.openInputStream(uri)?.use {
        BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
    } ?: return null
    return scaleDownIfNeeded(decoded, maxEdge)
}

private fun computeInSampleSize(width: Int, height: Int, maxEdge: Int): Int {
    var sample = 1
    var longest = max(width, height)
    while (longest / 2 >= maxEdge) {
        sample *= 2
        longest /= 2
    }
    return sample
}

private fun scaleDownIfNeeded(bitmap: Bitmap, maxEdge: Int): Bitmap {
    val longest = max(bitmap.width, bitmap.height)
    if (longest <= maxEdge) return bitmap
    val scale = maxEdge.toFloat() / longest.toFloat()
    val w = (bitmap.width * scale).roundToInt().coerceAtLeast(1)
    val h = (bitmap.height * scale).roundToInt().coerceAtLeast(1)
    val scaled = Bitmap.createScaledBitmap(bitmap, w, h, true)
    if (scaled !== bitmap) bitmap.recycle()
    return scaled
}

/**
 * Enhances document readability (paper/whiteboards) by gently reducing color cast,
 * increasing contrast, and brightening paper background cleanly via ColorMatrix.
 */
private fun applyDocumentEnhancement(source: Bitmap): Bitmap {
    val result = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(result)
    val sat = ColorMatrix().apply { setSaturation(0.28f) }
    val contrast = 1.38f
    val translate = (-0.5f * contrast + 0.5f) * 255f + 14f
    val contrastMatrix = ColorMatrix(
        floatArrayOf(
            contrast, 0f, 0f, 0f, translate,
            0f, contrast, 0f, 0f, translate,
            0f, 0f, contrast, 0f, translate,
            0f, 0f, 0f, 1f, 0f,
        ),
    )
    sat.postConcat(contrastMatrix)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        colorFilter = ColorMatrixColorFilter(sat)
    }
    canvas.drawBitmap(source, 0f, 0f, paint)
    return result
}
