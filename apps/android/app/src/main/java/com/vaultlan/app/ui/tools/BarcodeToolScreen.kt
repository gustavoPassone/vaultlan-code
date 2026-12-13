package com.vaultlan.app.ui.tools

import android.Manifest
import android.content.Intent
import android.graphics.ImageFormat
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Size
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size as ComposeSize
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.Observer
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import com.vaultlan.app.R
import com.vaultlan.app.network.ExchangePort
import com.vaultlan.app.network.MessageType
import com.vaultlan.app.tools.normalizeBarcodeFormat
import com.vaultlan.app.ui.components.LocalVaultToast
import com.vaultlan.app.ui.components.VaultBadge
import com.vaultlan.app.ui.components.VaultBadgeTone
import com.vaultlan.app.ui.components.VaultBreadcrumbPath
import com.vaultlan.app.ui.components.VaultButton
import com.vaultlan.app.ui.components.VaultButtonVariant
import com.vaultlan.app.ui.components.VaultCard
import com.vaultlan.app.ui.components.VaultIconButton
import com.vaultlan.app.ui.connection.canUseCamera
import com.vaultlan.app.ui.theme.VaultMonoStyle
import com.vaultlan.app.ui.theme.VaultTheme
import org.json.JSONObject
import java.util.EnumMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

private val SUPPORTED_BARCODE_FORMATS = listOf(
    BarcodeFormat.QR_CODE,
    BarcodeFormat.ITF,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.UPC_A,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.PDF_417,
)

@Composable
internal fun BarcodeToolScreen(
    connected: Boolean,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val toast = LocalVaultToast.current
    val colors = VaultTheme.colors

    var hasPermission by remember { mutableStateOf(context.canUseCamera()) }
    var cameraFailed by rememberSaveable { mutableStateOf(false) }
    var lastScannedValue by remember { mutableStateOf<String?>(null) }
    var lastScannedFormat by remember { mutableStateOf<String?>(null) }

    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasPermission = granted && context.canUseCamera()
        cameraFailed = false
    }

    LaunchedEffect(Unit) {
        if (!hasPermission) {
            runCatching { permissionLauncher.launch(Manifest.permission.CAMERA) }
        }
    }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        val granted = context.canUseCamera()
        if (granted && !hasPermission) cameraFailed = false
        hasPermission = granted
    }

    val infinite = rememberInfiniteTransition(label = "barcode_brackets")
    val bracketAlpha by infinite.animateFloat(
        initialValue = 0.72f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1000, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "barcode_brackets_alpha",
    )

    Dialog(
        onDismissRequest = onClose,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
        ),
    ) {
        if (hasPermission && !cameraFailed) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black),
            ) {
                BarcodeCamera(
                    modifier = Modifier.fillMaxSize(),
                    onDetected = { rawValue, rawFormat ->
                        val format = normalizeBarcodeFormat(rawFormat)
                        val feedback = if (Build.VERSION.SDK_INT >= 30) {
                            HapticFeedbackConstants.CONFIRM
                        } else {
                            HapticFeedbackConstants.LONG_PRESS
                        }
                        view.performHapticFeedback(feedback)
                        lastScannedValue = rawValue
                        lastScannedFormat = format
                        if (connected) {
                            val sent = ExchangePort.send(
                                MessageType.BARCODE_SCAN_RESULT,
                                JSONObject().put("value", rawValue).put("format", format),
                            )
                            if (sent) {
                                toast.success(context.getString(R.string.tools_barcode_sent))
                            } else {
                                toast.error(context.getString(R.string.exchange_connect_first))
                            }
                        } else {
                            toast.warning(context.getString(R.string.exchange_connect_first))
                        }
                    },
                    onFailure = { cameraFailed = true },
                )

                // Wide rectangular viewfinder tailored for 1D ITF boletos & 2D QR codes
                Canvas(
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen),
                ) {
                    val boxW = minOf(size.width * 0.86f, 340.dp.toPx())
                    val boxH = minOf(size.height * 0.30f, 210.dp.toPx())
                    val left = (size.width - boxW) / 2f
                    val top = (size.height - boxH) / 2f - 24.dp.toPx()
                    val corner = 16.dp.toPx()

                    drawRect(color = Color.Black.copy(alpha = 0.60f))
                    drawRoundRect(
                        color = Color.Transparent,
                        topLeft = Offset(left, top),
                        size = ComposeSize(boxW, boxH),
                        cornerRadius = CornerRadius(corner, corner),
                        blendMode = BlendMode.Clear,
                    )

                    val stroke = 3.5.dp.toPx()
                    val arm = 28.dp.toPx()
                    val accent = Color(0xFFF97316).copy(alpha = bracketAlpha)
                    val right = left + boxW
                    val bottom = top + boxH

                    drawLine(accent, Offset(left, top + arm), Offset(left, top), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(left, top), Offset(left + arm, top), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(right - arm, top), Offset(right, top), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(right, top), Offset(right, top + arm), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(left, bottom - arm), Offset(left, bottom), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(left, bottom), Offset(left + arm, bottom), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(right - arm, bottom), Offset(right, bottom), stroke, StrokeCap.Round)
                    drawLine(accent, Offset(right, bottom), Offset(right, bottom - arm), stroke, StrokeCap.Round)

                    // Center laser alignment hairline for 1D barcodes (ITF/EAN/CODE128)
                    val midY = top + boxH / 2f
                    drawLine(
                        color = Color(0xFFF97316).copy(alpha = 0.55f),
                        start = Offset(left + 16.dp.toPx(), midY),
                        end = Offset(right - 16.dp.toPx(), midY),
                        strokeWidth = 1.5.dp.toPx(),
                        cap = StrokeCap.Round,
                    )
                }

                // Top Bar
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .align(Alignment.TopCenter)
                        .statusBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = stringResource(R.string.tools_barcode_title),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 19.sp),
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    VaultIconButton(
                        icon = R.drawable.ic_vault_close,
                        contentDescription = stringResource(R.string.ui_close),
                        onClick = onClose,
                        tint = Color.White,
                        backgroundColor = Color.Black.copy(alpha = 0.55f),
                        size = 44.dp,
                    )
                }

                // Bottom Status & Last Scanned Value
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(horizontal = 20.dp, vertical = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        text = stringResource(R.string.tools_barcode_hint),
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.88f),
                        textAlign = TextAlign.Center,
                    )
                    if (lastScannedValue != null) {
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp),
                            color = colors.surface.copy(alpha = 0.94f),
                            border = BorderStroke(1.dp, colors.accentBorder),
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = stringResource(R.string.tools_barcode_last),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = colors.textSecondary,
                                    )
                                    lastScannedFormat?.let { fmt ->
                                        VaultBadge(
                                            text = fmt.replace("_", " "),
                                            tone = VaultBadgeTone.Accent,
                                        )
                                    }
                                }
                                Text(
                                    text = lastScannedValue.orEmpty(),
                                    style = VaultMonoStyle.copy(fontSize = 13.sp),
                                    color = colors.textPrimary,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }
            }
        } else {
            // Permission Denied / Camera Unavailable Fallback with exact Android breadcrumb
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
                    Text(
                        text = stringResource(R.string.tools_barcode_title),
                        style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                        color = colors.textPrimary,
                    )
                }

                VaultCard(
                    elevated = true,
                    contentPadding = PaddingValues(18.dp),
                    borderColor = colors.warningBorder,
                ) {
                    Text(
                        text = stringResource(
                            if (cameraFailed) R.string.lan_camera_unavailable else R.string.ui_qr_permission_title,
                        ),
                        style = MaterialTheme.typography.titleMedium,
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
                        variant = VaultButtonVariant.Primary,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
private fun BarcodeCamera(
    modifier: Modifier,
    onDetected: (value: String, format: String) -> Unit,
    onFailure: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current
    val report = rememberUpdatedState(onDetected)
    val failure = rememberUpdatedState(onFailure)

    val previewView = remember(context) {
        if (context.canUseCamera()) runCatching {
            PreviewView(context).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE }
        }.getOrNull() else null
    }
    if (previewView == null) {
        LaunchedEffect(context) { failure.value() }
        return
    }

    AndroidView(factory = { previewView }, modifier = modifier)

    DisposableEffect(context, lifecycle, previewView) {
        val main = ContextCompat.getMainExecutor(context)
        val executor = Executors.newSingleThreadExecutor()
        val live = AtomicBoolean(true)
        val failed = AtomicBoolean(false)
        var lastValue: String? = null
        var lastDetectedAt = 0L

        fun reportFailure() {
            main.execute { if (live.get() && failed.compareAndSet(false, true)) failure.value() }
        }

        var releaseCamera: () -> Unit = {}
        if (context.canUseCamera()) {
            try {
                val future = ProcessCameraProvider.getInstance(context.applicationContext)
                future.addListener({
                    if (!live.get()) return@addListener
                    try {
                        check(context.canUseCamera())
                        val provider = future.get()
                        val selector = if (provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) {
                            CameraSelector.DEFAULT_BACK_CAMERA
                        } else {
                            CameraSelector.DEFAULT_FRONT_CAMERA
                        }
                        val preview = Preview.Builder().build().also { it.surfaceProvider = previewView.surfaceProvider }
                        val resolution = ResolutionSelector.Builder().setResolutionStrategy(
                            ResolutionStrategy(Size(1280, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER),
                        ).build()
                        val analysis = ImageAnalysis.Builder()
                            .setResolutionSelector(resolution)
                            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                            .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888)
                            .build()

                        val hints = EnumMap<DecodeHintType, Any>(DecodeHintType::class.java).apply {
                            put(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_BARCODE_FORMATS)
                            put(DecodeHintType.TRY_HARDER, true)
                        }
                        val reader = MultiFormatReader().apply { setHints(hints) }

                        releaseCamera = { analysis.clearAnalyzer(); provider.unbind(preview, analysis) }
                        analysis.setAnalyzer(executor) { image ->
                            try {
                                if (live.get()) {
                                    val source = extractLuma(image)
                                    val decoded = runCatching {
                                        reader.decodeWithState(BinaryBitmap(HybridBinarizer(source)))
                                    }.getOrNull() ?: runCatching {
                                        reader.decodeWithState(BinaryBitmap(GlobalHistogramBinarizer(source)))
                                    }.getOrNull()
                                    reader.reset()

                                    if (decoded != null) {
                                        val value = decoded.text.trim()
                                        val now = SystemClock.elapsedRealtime()
                                        if (value.isNotEmpty() && (value != lastValue || now - lastDetectedAt >= 1_500L)) {
                                            lastValue = value
                                            lastDetectedAt = now
                                            val fmt = decoded.barcodeFormat.name
                                            main.execute {
                                                if (live.get()) report.value(value, fmt)
                                            }
                                        }
                                    }
                                }
                            } catch (_: Exception) {
                                // Unreadable frames are expected while focusing.
                            } finally {
                                image.close()
                            }
                        }

                        val cameraState = provider.bindToLifecycle(lifecycle, selector, preview, analysis).cameraInfo.cameraState
                        val observer = Observer<CameraState> { if (it.error != null) reportFailure() }
                        val unbind = releaseCamera
                        releaseCamera = { cameraState.removeObserver(observer); unbind() }
                        cameraState.observe(lifecycle, observer)
                    } catch (_: Exception) {
                        reportFailure()
                    }
                }, main)
            } catch (_: Exception) {
                reportFailure()
            }
        } else {
            reportFailure()
        }

        onDispose {
            live.set(false)
            runCatching(releaseCamera)
            executor.shutdown()
        }
    }
}

private fun extractLuma(image: ImageProxy): PlanarYUVLuminanceSource {
    require(image.format == ImageFormat.YUV_420_888)
    val crop = image.cropRect
    val width = crop.width()
    val height = crop.height()
    val plane = image.planes.first()
    val buffer = plane.buffer.duplicate()
    val first = buffer.position().toLong() + crop.top.toLong() * plane.rowStride + crop.left.toLong() * plane.pixelStride
    val last = first + (height - 1L) * plane.rowStride + (width - 1L) * plane.pixelStride
    require(width > 0 && height > 0 && plane.rowStride > 0 && plane.pixelStride > 0 && last in first until buffer.limit().toLong())
    val values = ByteArray(Math.multiplyExact(width, height))
    for (row in 0 until height) {
        val rowStart = (first + row.toLong() * plane.rowStride).toInt()
        if (plane.pixelStride == 1) {
            buffer.position(rowStart)
            buffer.get(values, row * width, width)
        } else {
            for (column in 0 until width) {
                values[row * width + column] = buffer.get(rowStart + column * plane.pixelStride)
            }
        }
    }
    return PlanarYUVLuminanceSource(values, width, height, 0, 0, width, height, false)
}
