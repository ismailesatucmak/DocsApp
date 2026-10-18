package dev.docsapp.editing

import java.io.ByteArrayInputStream
import java.io.IOException
import java.util.zip.ZipInputStream

/** Formats the viewer can edit and save. The editor output is checked against [mainPart] before writing. */
enum class EditableFormat(val extension: String, val mimeType: String, private val mainPart: String) {
    Docx("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "word/document.xml"),
    Xlsx("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xl/workbook.xml"),
    ;

    /** True when [bytes] is a readable zip that contains this format's main part. */
    fun isValidPackage(bytes: ByteArray): Boolean = try {
        ZipInputStream(ByteArrayInputStream(bytes)).use { zip ->
            generateSequence { zip.nextEntry }.any { it.name == mainPart }
        }
    } catch (e: IOException) {
        false
    }

    companion object {
        fun fromExtension(extension: String): EditableFormat? =
            entries.firstOrNull { it.extension.equals(extension, ignoreCase = true) }
    }
}
