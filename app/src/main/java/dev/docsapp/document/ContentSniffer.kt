package dev.docsapp.document

import java.io.IOException
import java.io.InputStream
import java.util.zip.ZipInputStream

private const val HEAD_BYTES = 4096
/** Office packages name their main folder within the first few entries. */
private const val MAX_ZIP_ENTRIES = 40

/**
 * Tells the format from the content, for files that arrive without a usable name or type (chat apps, mail
 * attachments). Null when it isn't a format the viewer knows. [open] is called once or twice.
 */
fun sniffExtension(open: () -> InputStream?): String? = try {
    val head = open()?.use { it.readHead(HEAD_BYTES) } ?: ByteArray(0)
    when {
        head.isEmpty() -> null
        head.startsWith("%PDF") -> "pdf"
        head.startsWith("{\\rtf") -> "rtf"
        head.startsWith("PK\u0003\u0004") -> open()?.use(::sniffZip)
        head.startsWith("\u00ff\u00d8\u00ff") -> "jpg"
        head.startsWith("\u0089PNG") -> "png"
        head.startsWith("GIF8") -> "gif"
        head.startsWith("RIFF") && head.textAt(8, 4) == "WEBP" -> "webp"
        head.looksLikeText() -> "txt"
        else -> null
    }
} catch (e: IOException) {
    null
}

private fun sniffZip(input: InputStream): String? = ZipInputStream(input).use { zip ->
    generateSequence { zip.nextEntry }.take(MAX_ZIP_ENTRIES).firstNotNullOfOrNull { entry ->
        when {
            entry.name == "mimetype" -> when (zip.readHead(100).toString(Charsets.US_ASCII).trim()) {
                "application/epub+zip" -> "epub"
                "application/vnd.oasis.opendocument.text" -> "odt"
                "application/vnd.oasis.opendocument.spreadsheet" -> "ods"
                "application/vnd.oasis.opendocument.presentation" -> "odp"
                else -> null
            }
            entry.name.startsWith("word/") -> "docx"
            entry.name.startsWith("xl/") -> "xlsx"
            entry.name.startsWith("ppt/") -> "pptx"
            else -> null
        }
    }
}

private fun InputStream.readHead(limit: Int): ByteArray {
    val buffer = ByteArray(limit)
    var length = 0
    while (length < limit) {
        val read = read(buffer, length, limit - length)
        if (read < 0) break
        length += read
    }
    return buffer.copyOf(length)
}

private fun ByteArray.startsWith(magic: String) = textAt(0, magic.length) == magic

private fun ByteArray.textAt(start: Int, length: Int): String? =
    if (size < start + length) null else String(this, start, length, Charsets.ISO_8859_1)

/** No control characters except the usual white space; UTF-16 text is recognised by its mark. */
private fun ByteArray.looksLikeText(): Boolean =
    startsWith("\u00ff\u00fe") || startsWith("\u00fe\u00ff") ||
        none { it in 0..8 || it in 14..26 || it in 28..31 || it == 11.toByte() }
