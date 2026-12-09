package com.vaultlan.app.ui.connection

import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.zxing.BinaryBitmap
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

@Composable
internal fun QrCamera(modifier: Modifier, onResult: (String) -> Unit, onFailure: () -> Unit) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current
    val view = remember(context) { PreviewView(context) }
    val report = rememberUpdatedState(onResult)
    val failure = rememberUpdatedState(onFailure)
    AndroidView(factory = { view }, modifier = modifier)
    DisposableEffect(context, lifecycle, view) {
        val executor = Executors.newSingleThreadExecutor()
        val main = ContextCompat.getMainExecutor(context)
        val live = AtomicBoolean(true)
        val found = AtomicBoolean(false)
        val camera = ProcessCameraProvider.getInstance(context)
        val preview = Preview.Builder().build().apply { surfaceProvider = view.surfaceProvider }
        val resolution = ResolutionSelector.Builder().setResolutionStrategy(
            ResolutionStrategy(Size(640, 480), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER),
        ).build()
        val analysis = ImageAnalysis.Builder().setResolutionSelector(resolution)
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
        val reader = QRCodeReader()
        analysis.setAnalyzer(executor) { image ->
            try {
                if (live.get() && !found.get()) {
                    val decoded = reader.decode(BinaryBitmap(HybridBinarizer(luma(image)))).text
                    if (found.compareAndSet(false, true)) main.execute { if (live.get()) report.value(decoded) }
                }
            } catch (_: ReaderException) {
                // Frames without a complete QR are expected.
            } catch (_: RuntimeException) {
                if (found.compareAndSet(false, true)) main.execute { if (live.get()) failure.value() }
            } finally {
                image.close()
            }
        }
        camera.addListener({
            if (live.get()) {
                runCatching { camera.get().bindToLifecycle(lifecycle, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis) }
                    .onFailure { failure.value() }
            }
        }, main)
        onDispose {
            live.set(false)
            analysis.clearAnalyzer()
            if (camera.isDone) runCatching { camera.get().unbind(preview, analysis) }
            executor.shutdown()
        }
    }
}

private fun luma(image: ImageProxy): PlanarYUVLuminanceSource {
    val width = image.width
    val height = image.height
    val plane = image.planes[0]
    val buffer = plane.buffer
    val initial = buffer.position()
    val values = ByteArray(width * height)
    for (row in 0 until height) {
        val rowStart = initial + row * plane.rowStride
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
