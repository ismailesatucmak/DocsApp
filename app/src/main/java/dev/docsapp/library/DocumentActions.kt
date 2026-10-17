package dev.docsapp.library

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.provider.MediaStore
import android.util.Log
import java.io.File

/** Rename/delete for scanned documents. Must run off the main thread. */
class DocumentActions(private val context: Context) {

    fun rename(item: DocumentItem, newName: String): Boolean {
        val uri = Uri.parse(item.uri)
        val viaProvider = runCatching {
            val values = ContentValues().apply { put(MediaStore.MediaColumns.DISPLAY_NAME, newName) }
            context.contentResolver.update(uri, values, null, null) > 0
        }.onFailure { Log.w(TAG, "MediaStore rename failed for $uri", it) }.getOrDefault(false)
        if (viaProvider) return true

        // Fallback for older providers: rename on disk, then let MediaStore pick up both paths.
        val source = item.path?.let(::File) ?: return false
        val target = File(source.parentFile, newName)
        if (target.exists() || !source.renameTo(target)) return false
        MediaScannerConnection.scanFile(context, arrayOf(source.path, target.path), null, null)
        return true
    }

    fun delete(item: DocumentItem): Boolean {
        val uri = Uri.parse(item.uri)
        val viaProvider = runCatching { context.contentResolver.delete(uri, null, null) > 0 }
            .onFailure { Log.w(TAG, "MediaStore delete failed for $uri", it) }
            .getOrDefault(false)
        if (viaProvider) return true
        val file = item.path?.let(::File) ?: return false
        if (!file.delete()) return false
        MediaScannerConnection.scanFile(context, arrayOf(file.path), null, null)
        return true
    }

    private companion object {
        const val TAG = "DocumentActions"
    }
}
