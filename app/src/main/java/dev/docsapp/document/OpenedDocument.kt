package dev.docsapp.document

import android.content.ContentResolver
import android.net.Uri
import java.io.FileNotFoundException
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

/**
 * Reads display metadata for a content:// or file:// URI. Must be called off the main thread.
 * Throws when the document no longer exists or can't be read.
 */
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
    // No metadata: either a bare provider or a file that no longer exists. Opening it tells them apart (throws).
    if (name == null) openInputStream(uri)?.close() ?: throw FileNotFoundException("No content for $uri")
    val displayName = name ?: uri.lastPathSegment?.substringAfterLast('/') ?: "Belge"
    val claimed = resolveExtension(displayName, mimeType)
    // Nothing usable in the name or type: look inside.
    val extension = if (FileFamily.fromExtension(claimed) != FileFamily.Other) claimed else sniffExtension { openInputStream(uri) } ?: claimed
    return OpenedDocument(
        uri = uri,
        displayName = displayName,
        extension = extension,
        mimeType = mimeType,
        sizeBytes = size,
    )
}
