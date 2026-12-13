package com.vaultlan.app.transfer

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.os.StatFs
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.io.RandomAccessFile
import java.util.Locale
import java.util.UUID

internal data class PublishedFile(
    val displayName: String,
    val uri: Uri?,
    val mimeType: String?,
)

internal class TransferStorage(private val context: Context) {
    private val resolver = context.contentResolver
    private val stage = File(context.cacheDir, "vaultlan-transfers").apply { mkdirs() }
    private val downloads = "Download/VaultLAN/"

    fun outbound(id: UUID): File = File(stage, "$id.part")
    fun free(): Long {
        val directory = if (Build.VERSION.SDK_INT >= 29) {
            context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: stage
        } else {
            (legacyPublicDirectory() ?: privateDirectory()).also { it.mkdirs() }
        }
        return StatFs(directory.absolutePath).availableBytes
    }

    @Suppress("DEPRECATION")
    private fun legacyPublicDirectory(): File? {
        if (!canPublishDownloads(context) || Environment.getExternalStorageState() != Environment.MEDIA_MOUNTED) return null
        return File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "VaultLAN")
    }

    private fun privateDirectory() = File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.filesDir, "VaultLAN")

    fun source(uri: Uri): Pair<String, InputStream> {
        require(uri.scheme == "content")
        val label = runCatching {
            resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
                if (it.moveToFirst()) it.getString(0) else null
            }
        }.getOrNull()
        return TransferRules.name(label.orEmpty()) to checkNotNull(resolver.openInputStream(uri))
    }

    fun part(id: UUID): Part {
        if (Build.VERSION.SDK_INT >= 29) {
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, "$id.part")
                put(MediaStore.MediaColumns.RELATIVE_PATH, downloads)
                put(MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            return MediaPart(checkNotNull(resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)))
        }
        val publicDirectory = legacyPublicDirectory()
        val destination = publicDirectory ?: privateDirectory()
        val staging = File(destination, ".vaultlan-partials")
        check(staging.mkdirs() || staging.isDirectory)
        val file = File(staging, "$id.part")
        check(file.createNewFile())
        return LocalPart(file, destination, publicDirectory != null)
    }

    interface Part {
        fun write(offset: Long, bytes: ByteArray)
        fun read(): InputStream
        fun remove()
        fun publish(name: String): PublishedFile
    }

    private inner class MediaPart(private val uri: Uri) : Part {
        override fun write(offset: Long, bytes: ByteArray) {
            val fd = checkNotNull(resolver.openFileDescriptor(uri, "rw"))
            ParcelFileDescriptor.AutoCloseOutputStream(fd).use { output ->
                output.channel.position(offset)
                output.write(bytes)
            }
        }

        override fun read(): InputStream = checkNotNull(resolver.openInputStream(uri))
        override fun remove() { resolver.delete(uri, null, null) }

        override fun publish(name: String): PublishedFile {
            val collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
            val current = mutableSetOf<String>()
            resolver.query(collection, arrayOf(MediaStore.MediaColumns.DISPLAY_NAME),
                "${MediaStore.MediaColumns.RELATIVE_PATH} = ?", arrayOf(downloads), null)?.use {
                while (it.moveToNext()) it.getString(0)?.let(current::add)
            }
            val available = (0..999).asSequence().map { TransferRules.collision(name, it) }.first { it !in current }
            val extension = available.substringAfterLast('.', "").lowercase(Locale.ROOT)
            val mimeType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, available)
                mimeType?.let { put(MediaStore.MediaColumns.MIME_TYPE, it) }
                put(MediaStore.MediaColumns.IS_PENDING, 0)
            }
            check(resolver.update(uri, values, null, null) == 1)
            return PublishedFile(available, uri, mimeType)
        }
    }

    private inner class LocalPart(
        private val file: File,
        private val directory: File,
        private val scan: Boolean,
    ) : Part {
        override fun write(offset: Long, bytes: ByteArray) {
            RandomAccessFile(file, "rw").use { it.seek(offset); it.write(bytes) }
        }
        override fun read(): InputStream = FileInputStream(file)
        override fun remove() { file.delete() }
        override fun publish(name: String): PublishedFile {
            val target = (0..999).asSequence().map { File(directory, TransferRules.collision(name, it)) }.first { it.createNewFile() }
            if (!file.renameTo(target)) { target.delete(); error("Could not publish staged file") }
            if (scan) runCatching { MediaScannerConnection.scanFile(context, arrayOf(target.absolutePath), null, null) }
            val extension = target.name.substringAfterLast('.', "").lowercase(Locale.ROOT)
            val mimeType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
            val shareUri = runCatching {
                FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", target)
            }.getOrNull()
            return PublishedFile(target.name, shareUri, mimeType)
        }
    }

    companion object {
        fun canPublishDownloads(context: Context): Boolean = Build.VERSION.SDK_INT >= 29 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
    }
}
