package dev.docsapp.editing

import android.content.ContentResolver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Log
import dev.docsapp.document.OpenedDocument
import dev.docsapp.library.StorageAccess
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

sealed interface SaveOutcome {
    data class Saved(val uri: Uri, val name: String) : SaveOutcome
    data class Failed(val reason: String) : SaveOutcome
}

private const val DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
private const val SCAN_TIMEOUT_SECONDS = 5L
private val ZIP_MAGIC = byteArrayOf(0x50, 0x4b, 0x03, 0x04)

/** Writes edited documents back. All methods block; call them off the main thread. */
class DocumentSaver(private val context: Context) {

    private val resolver: ContentResolver = context.contentResolver

    fun canOverwrite(uri: Uri): Boolean {
        val writeGrant = context.checkCallingOrSelfUriPermission(uri, Intent.FLAG_GRANT_WRITE_URI_PERMISSION) ==
            PackageManager.PERMISSION_GRANTED
        return canOverwrite(
            isMediaStore = uri.authority == MediaStore.AUTHORITY,
            hasAllFilesAccess = StorageAccess.isGranted(context),
            hasWriteGrant = writeGrant,
        )
    }

    /**
     * Replaces the file's content. The original bytes are kept in the cache until the new content has been
     * written and read back with the expected size; on any failure the original is restored.
     */
    fun overwrite(document: OpenedDocument, bytes: ByteArray): SaveOutcome {
        if (!bytes.startsWith(ZIP_MAGIC)) return SaveOutcome.Failed("invalid-output")
        val backup = File.createTempFile("backup-", ".docx", context.cacheDir)
        try {
            resolver.openInputStream(document.uri)?.use { input -> backup.outputStream().use { input.copyTo(it) } }
                ?: return SaveOutcome.Failed("read-original")
            try {
                writeAll(document.uri, bytes)
                if (sizeOf(document.uri) != bytes.size.toLong()) throw IOException("size mismatch after write")
            } catch (e: Exception) {
                Log.e(TAG, "Overwrite failed, restoring original: ${document.uri}", e)
                runCatching { writeAll(document.uri, backup.readBytes()) }
                    .onFailure { Log.e(TAG, "Restore failed; backup kept at ${backup.path}", it) }
                return SaveOutcome.Failed("write")
            }
            backup.delete()
            return SaveOutcome.Saved(document.uri, document.displayName)
        } catch (e: SecurityException) {
            Log.w(TAG, "No write permission for ${document.uri}", e)
            backup.delete()
            return SaveOutcome.Failed("permission")
        }
    }

    /** Writes a new file next to the original when possible, otherwise into Downloads. */
    fun saveCopy(document: OpenedDocument, bytes: ByteArray): SaveOutcome {
        if (!bytes.startsWith(ZIP_MAGIC)) return SaveOutcome.Failed("invalid-output")
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) copyViaMediaStore(document, bytes) else copyViaFile(document, bytes)
        } catch (e: Exception) {
            Log.e(TAG, "Save copy failed for ${document.uri}", e)
            SaveOutcome.Failed("write")
        }
    }

    private fun copyViaMediaStore(document: OpenedDocument, bytes: ByteArray): SaveOutcome {
        val downloads = "${Environment.DIRECTORY_DOWNLOADS}/"
        val preferred = relativePathOf(document.uri) ?: downloads
        return runCatching { insertAndWrite(preferred, document, bytes) }
            .recoverCatching { if (preferred != downloads) insertAndWrite(downloads, document, bytes) else throw it }
            .getOrThrow()
    }

    private fun insertAndWrite(relativePath: String, document: OpenedDocument, bytes: ByteArray): SaveOutcome {
        val collection = MediaStore.Files.getContentUri("external")
        val name = copyName(document.displayName) { existsInMediaStore(relativePath, it) }
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
            put(MediaStore.MediaColumns.MIME_TYPE, document.mimeType ?: DOCX_MIME)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = resolver.insert(collection, values) ?: throw IOException("insert refused for $relativePath")
        try {
            writeAll(uri, bytes)
            resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) {
            resolver.delete(uri, null, null)
            throw e
        }
        // Without all-files access other apps' files are invisible to the exists-check, and MediaStore then
        // de-duplicates on its own ("… (1).docx"). Report the name it actually stored.
        val stored = queryString(uri, MediaStore.MediaColumns.DISPLAY_NAME) ?: name
        return SaveOutcome.Saved(uri, stored)
    }

    @Suppress("DEPRECATION") // Legacy storage path for Android 8–9.
    private fun copyViaFile(document: OpenedDocument, bytes: ByteArray): SaveOutcome {
        val dir = pathOf(document.uri)?.let { File(it).parentFile }?.takeIf { it.canWrite() }
            ?: Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
        val name = copyName(document.displayName) { File(dir, it).exists() }
        val file = File(dir, name).apply { writeBytes(bytes) }
        val latch = CountDownLatch(1)
        var scanned: Uri? = null
        MediaScannerConnection.scanFile(context, arrayOf(file.path), null) { _, uri ->
            scanned = uri
            latch.countDown()
        }
        latch.await(SCAN_TIMEOUT_SECONDS, TimeUnit.SECONDS)
        return SaveOutcome.Saved(scanned ?: Uri.fromFile(file), name)
    }

    private fun writeAll(uri: Uri, bytes: ByteArray) {
        // "wt" truncates; plain "w" can leave trailing bytes of a longer original on some providers.
        resolver.openOutputStream(uri, "wt")?.use { it.write(bytes) } ?: throw IOException("no output stream for $uri")
    }

    private fun sizeOf(uri: Uri): Long = resolver.openInputStream(uri)?.use(InputStream::countBytes) ?: -1

    private fun relativePathOf(uri: Uri): String? = queryString(uri, MediaStore.MediaColumns.RELATIVE_PATH)

    @Suppress("DEPRECATION")
    private fun pathOf(uri: Uri): String? = queryString(uri, MediaStore.MediaColumns.DATA)

    private fun queryString(uri: Uri, column: String): String? {
        if (uri.authority != MediaStore.AUTHORITY) return null
        return runCatching {
            resolver.query(uri, arrayOf(column), null, null, null)?.use { c ->
                if (c.moveToFirst() && !c.isNull(0)) c.getString(0) else null
            }
        }.getOrNull()
    }

    private fun existsInMediaStore(relativePath: String, name: String): Boolean =
        resolver.query(
            MediaStore.Files.getContentUri("external"),
            arrayOf(MediaStore.MediaColumns._ID),
            "${MediaStore.MediaColumns.RELATIVE_PATH} = ? AND ${MediaStore.MediaColumns.DISPLAY_NAME} = ?",
            arrayOf(relativePath, name),
            null,
        )?.use { it.count > 0 } ?: false

    private companion object {
        const val TAG = "DocumentSaver"
    }
}

private fun ByteArray.startsWith(prefix: ByteArray): Boolean =
    size >= prefix.size && prefix.indices.all { this[it] == prefix[it] }

private fun InputStream.countBytes(): Long {
    val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
    var total = 0L
    while (true) {
        val read = read(buffer)
        if (read < 0) return total
        total += read
    }
}
