package dev.docsapp.pdf

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File
import java.io.IOException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

private const val PDF_MIME = "application/pdf"
private const val SCAN_TIMEOUT_SECONDS = 5L

/** Puts a finished PDF into Downloads under a free name and returns its URI. Blocks. */
fun Context.savePdfToDownloads(file: File, name: String): Uri =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) saveWithMediaStore(file, name) else saveWithFile(file, name)

private fun Context.saveWithMediaStore(file: File, name: String): Uri {
    // MediaStore numbers the file itself when the name is taken.
    val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        put(MediaStore.MediaColumns.MIME_TYPE, PDF_MIME)
        put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/")
        put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val uri = contentResolver.insert(MediaStore.Files.getContentUri("external"), values) ?: throw IOException("insert refused")
    try {
        contentResolver.openOutputStream(uri, "wt")?.use { out -> file.inputStream().use { it.copyTo(out) } }
            ?: throw IOException("no output stream for $uri")
        contentResolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
    } catch (e: Exception) {
        contentResolver.delete(uri, null, null)
        throw e
    }
    return uri
}

@Suppress("DEPRECATION") // Android 8–9.
private fun Context.saveWithFile(file: File, name: String): Uri {
    val folder = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS).apply { mkdirs() }
    val base = name.removeSuffix(".pdf")
    val target = generateSequence(0) { it + 1 }
        .map { File(folder, if (it == 0) name else "$base ($it).pdf") }
        .first { !it.exists() }
    file.copyTo(target)
    val latch = CountDownLatch(1)
    var scanned: Uri? = null
    MediaScannerConnection.scanFile(this, arrayOf(target.path), null) { _, uri ->
        scanned = uri
        latch.countDown()
    }
    latch.await(SCAN_TIMEOUT_SECONDS, TimeUnit.SECONDS)
    return scanned ?: Uri.fromFile(target)
}
