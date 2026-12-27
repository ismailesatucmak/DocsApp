package dev.docsapp.library

import android.content.ContentResolver
import android.content.ContentUris
import android.provider.MediaStore
import android.util.Log

/** Extensions listed on the home screen. Pictures and source code open too, but would bury the documents. */
private val LISTED_EXTENSIONS = listOf(
    "doc", "docx", "odt", "rtf", "xls", "xlsx", "ods", "csv", "ppt", "pptx", "odp", "pdf", "txt", "md", "json",
    "docm", "dotx", "xlsm", "xlsb", "xltx", "tsv", "pptm", "pps", "ppsx", "potx", "epub", "html", "htm",
)

/**
 * Lists documents through MediaStore's file index — far faster than walking storage.
 * Non-media files are only visible with "All files access" (or READ_EXTERNAL_STORAGE before Android 11).
 */
class DocumentScanner(private val resolver: ContentResolver) {

    fun scan(): List<DocumentItem> {
        val filesUri = MediaStore.Files.getContentUri("external")
        @Suppress("DEPRECATION") // DATA is still readable with all-files access and gives a stable path.
        val projection = arrayOf(
            MediaStore.Files.FileColumns._ID,
            MediaStore.Files.FileColumns.DISPLAY_NAME,
            MediaStore.Files.FileColumns.SIZE,
            MediaStore.Files.FileColumns.DATE_MODIFIED,
            MediaStore.Files.FileColumns.DATA,
        )
        val selection = LISTED_EXTENSIONS.joinToString(" OR ") { "LOWER(${MediaStore.Files.FileColumns.DISPLAY_NAME}) LIKE ?" }
        val args = LISTED_EXTENSIONS.map { "%.$it" }.toTypedArray()

        val items = mutableListOf<DocumentItem>()
        try {
            resolver.query(filesUri, projection, selection, args, null)?.use { cursor ->
                val id = cursor.getColumnIndexOrThrow(projection[0])
                val name = cursor.getColumnIndexOrThrow(projection[1])
                val size = cursor.getColumnIndexOrThrow(projection[2])
                val modified = cursor.getColumnIndexOrThrow(projection[3])
                val data = cursor.getColumnIndexOrThrow(projection[4])
                while (cursor.moveToNext()) {
                    val path = cursor.getString(data)
                    if (path != null && HIDDEN_PATH.containsMatchIn(path)) continue
                    items += DocumentItem(
                        uri = ContentUris.withAppendedId(filesUri, cursor.getLong(id)).toString(),
                        name = cursor.getString(name) ?: continue,
                        sizeBytes = cursor.getLong(size),
                        modifiedMillis = cursor.getLong(modified) * MILLIS_PER_SECOND,
                        path = path,
                    )
                }
            }
        } catch (e: SecurityException) {
            Log.w(TAG, "Document scan not permitted", e)
        }
        return items
    }

    private companion object {
        const val TAG = "DocumentScanner"
        const val MILLIS_PER_SECOND = 1000L
        // App-private and dot-folders are noise for a document list.
        val HIDDEN_PATH = Regex("/Android/(data|obb)/|/\\.")
    }
}
