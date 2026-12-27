package dev.docsapp.document

enum class FileFamily {
    Word, Sheet, Slides, Pdf, Text, Other;

    companion object {
        private val BY_EXTENSION: Map<String, FileFamily> = buildMap {
            listOf("doc", "docx", "odt", "rtf").forEach { put(it, Word) }
            listOf("xls", "xlsx", "ods", "csv").forEach { put(it, Sheet) }
            listOf("ppt", "pptx", "odp").forEach { put(it, Slides) }
            put("pdf", Pdf)
            listOf("txt", "md", "json", "xml", "log").forEach { put(it, Text) }
        }

        fun fromExtension(extension: String): FileFamily = BY_EXTENSION[extension.lowercase()] ?: Other
    }
}

/** MIME types that Android providers commonly report, mapped to the extension the viewer expects. */
private val MIME_TO_EXTENSION: Map<String, String> = mapOf(
    "application/pdf" to "pdf",
    "application/msword" to "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document" to "docx",
    "application/vnd.ms-excel" to "xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" to "xlsx",
    "application/vnd.ms-powerpoint" to "ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation" to "pptx",
    "application/vnd.oasis.opendocument.text" to "odt",
    "application/vnd.oasis.opendocument.spreadsheet" to "ods",
    "application/vnd.oasis.opendocument.presentation" to "odp",
    "text/csv" to "csv",
    "text/comma-separated-values" to "csv",
    "text/plain" to "txt",
    "text/markdown" to "md",
    "application/json" to "json",
    "text/xml" to "xml",
    "application/xml" to "xml",
    "application/rtf" to "rtf",
)

val SUPPORTED_MIME_TYPES: Array<String> = MIME_TO_EXTENSION.keys.toTypedArray()

private const val MAX_EXTENSION_LENGTH = 5

fun resolveExtension(displayName: String, mimeType: String?): String {
    val fromName = displayName.substringAfterLast('.', missingDelimiterValue = "").lowercase()
    if (FileFamily.fromExtension(fromName) != FileFamily.Other) return fromName
    // "Rapor v1.2" shared as a PDF: the dot is part of the name, the MIME type knows better.
    val fromMime = mimeType?.let { MIME_TO_EXTENSION[it.lowercase()] }
    return fromMime ?: fromName.takeIf { it.length <= MAX_EXTENSION_LENGTH }.orEmpty()
}
