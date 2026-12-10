package com.vaultlan.app.ui.connection

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.ImageFormat
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Observer
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.zxing.BinaryBitmap
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

@Composable
internal fun QrCamera(modifier: Modifier, onResult: (String) -> Unit, onFailure: () -> Unit) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current
    val report = rememberUpdatedState(onResult)
    val failure = rememberUpdatedState(onFailure)
    val view = remember(context) {
        if (context.canUseCamera()) runCatching {
            PreviewView(context).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE }
        }.getOrNull() else null
    }
    if (view == null) {
        LaunchedEffect(context) { failure.value() }
        return
    }
    AndroidView(factory = { view }, modifier = modifier)
    DisposableEffect(context, lifecycle, view) {
        val main = ContextCompat.getMainExecutor(context)
        val executor = Executors.newSingleThreadExecutor()
        val live = AtomicBoolean(true)
        val finished = AtomicBoolean(false)
        fun reportFailure() {
            main.execute { if (live.get() && finished.compareAndSet(false, true)) failure.value() }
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
                        val selector = when {
                            provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) -> CameraSelector.DEFAULT_BACK_CAMERA
                            else -> CameraSelector.DEFAULT_FRONT_CAMERA
                        }
                        val preview = Preview.Builder().build().also { it.surfaceProvider = view.surfaceProvider }
                        val resolution = ResolutionSelector.Builder().setResolutionStrategy(
                            ResolutionStrategy(Size(640, 480), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER),
                        ).build()
                        val analysis = ImageAnalysis.Builder().setResolutionSelector(resolution)
                            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                            .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888).build()
                        releaseCamera = { analysis.clearAnalyzer(); provider.unbind(preview, analysis) }
                        val reader = QRCodeReader()
                        analysis.setAnalyzer(executor) { image ->
                            try {
                                if (live.get() && !finished.get()) {
                                    val decoded = reader.decode(BinaryBitmap(HybridBinarizer(luma(image)))).text
                                    if (finished.compareAndSet(false, true)) {
                                        main.execute { if (live.get()) report.value(decoded) }
                                    }
                                }
                            } catch (_: Exception) {
                                // Unreadable and incomplete frames are expected while aiming the camera.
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

private fun luma(image: ImageProxy): PlanarYUVLuminanceSource {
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

internal fun android.content.Context.canUseCamera(): Boolean =
    ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
