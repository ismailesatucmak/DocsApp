package dev.docsapp.document

/** Keep the lists below in step with formats.ts. */
private const val TEXT_EXTENSIONS = "txt md markdown json xml log html htm xhtml " +
    "ini cfg conf properties yaml yml toml env srt vtt tex sql diff patch " +
    "css js mjs ts tsx jsx java kt py c h cpp hpp cs go rs php rb sh bat ps1 gradle ino"

enum class FileFamily {
    Word, Sheet, Slides, Pdf, Book, Image, Text, Other;

    companion object {
        private val BY_EXTENSION: Map<String, FileFamily> = buildMap {
            listOf("doc", "docx", "odt", "rtf", "docm", "dot", "dotx", "dotm").forEach { put(it, Word) }
            listOf("xls", "xlsx", "ods", "csv", "tsv", "xlsm", "xlsb", "xlt", "xltx", "xltm").forEach { put(it, Sheet) }
            listOf("ppt", "pptx", "odp", "pptm", "pps", "ppsx", "ppsm", "pot", "potx", "potm").forEach { put(it, Slides) }
            put("pdf", Pdf)
            put("epub", Book)
            listOf("jpg", "jpeg", "jfif", "png", "webp", "gif", "bmp", "svg", "ico", "avif", "heic", "heif").forEach { put(it, Image) }
            TEXT_EXTENSIONS.split(' ').forEach { put(it, Text) }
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
    "text/rtf" to "rtf",
    "text/html" to "html",
    "application/xhtml+xml" to "html",
    "text/tab-separated-values" to "tsv",
    "application/epub+zip" to "epub",
    "application/vnd.ms-word.document.macroenabled.12" to "docm",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.template" to "dotx",
    "application/vnd.ms-excel.sheet.macroenabled.12" to "xlsm",
    "application/vnd.ms-excel.sheet.binary.macroenabled.12" to "xlsb",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.template" to "xltx",
    "application/vnd.ms-powerpoint.presentation.macroenabled.12" to "pptm",
    "application/vnd.openxmlformats-officedocument.presentationml.slideshow" to "ppsx",
    "application/vnd.openxmlformats-officedocument.presentationml.template" to "potx",
    "image/jpeg" to "jpg",
    "image/png" to "png",
    "image/webp" to "webp",
    "image/gif" to "gif",
    "image/bmp" to "bmp",
    "image/x-ms-bmp" to "bmp",
    "image/svg+xml" to "svg",
    "image/avif" to "avif",
    "image/heic" to "heic",
    "image/heif" to "heif",
)

/** For the file picker. Many phones report less common types as text or as unknown data. */
val SUPPORTED_MIME_TYPES: Array<String> = (MIME_TO_EXTENSION.keys + MIME_TO_EXTENSION.keys.map { it.replace("macroenabled", "macroEnabled") } + listOf("text/*", "image/*", "application/octet-stream")).distinct().toTypedArray()

private const val MAX_EXTENSION_LENGTH = 8

fun resolveExtension(displayName: String, mimeType: String?): String {
    val fromName = displayName.substringAfterLast('.', missingDelimiterValue = "").lowercase()
    if (FileFamily.fromExtension(fromName) != FileFamily.Other) return fromName
    // "Rapor v1.2" shared as a PDF: the dot is part of the name, the MIME type knows better.
    val fromMime = mimeType?.let { MIME_TO_EXTENSION[it.lowercase()] }
    return fromMime ?: fromName.takeIf { it.length <= MAX_EXTENSION_LENGTH }.orEmpty()
}
