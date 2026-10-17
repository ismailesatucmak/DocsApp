package dev.docsapp.document

import android.content.ContentResolver
import android.net.Uri
import android.provider.OpenableColumns

data class OpenedDocument(
    val uri: Uri,
    val displayName: String,
    val extension: String,
    val mimeType: String?,
    val sizeBytes: Long?,
) {
    val family: FileFamily get() = FileFamily.fromExtension(extension)
}

/** Reads display metadata for a content:// or file:// URI. Must be called off the main thread. */
fun ContentResolver.describe(uri: Uri): OpenedDocument {
    val mimeType = runCatching { getType(uri) }.getOrNull()
    var name: String? = null
    var size: Long? = null
    if (uri.scheme == ContentResolver.SCHEME_CONTENT) {
        runCatching {
            query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (nameIndex >= 0 && !cursor.isNull(nameIndex)) name = cursor.getString(nameIndex)
                    if (sizeIndex >= 0 && !cursor.isNull(sizeIndex)) size = cursor.getLong(sizeIndex)
                }
            }
        }
    }
    val displayName = name ?: uri.lastPathSegment?.substringAfterLast('/') ?: "Belge"
    return OpenedDocument(
        uri = uri,
        displayName = displayName,
        extension = resolveExtension(displayName, mimeType),
        mimeType = mimeType,
        sizeBytes = size,
    )
}
