package dev.docsapp.editing

import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EditableFormatTest {

    private fun zip(vararg names: String): ByteArray {
        val out = ByteArrayOutputStream()
        ZipOutputStream(out).use { zip ->
            names.forEach {
                zip.putNextEntry(ZipEntry(it))
                zip.write("<x/>".toByteArray())
                zip.closeEntry()
            }
        }
        return out.toByteArray()
    }

    @Test
    fun `only docx and xlsx are editable`() {
        assertEquals(EditableFormat.Docx, EditableFormat.fromExtension("docx"))
        assertEquals(EditableFormat.Xlsx, EditableFormat.fromExtension("XLSX"))
        assertNull(EditableFormat.fromExtension("xls"))
        assertNull(EditableFormat.fromExtension("pdf"))
    }

    @Test
    fun `a package is valid only with its main part`() {
        assertTrue(EditableFormat.Xlsx.isValidPackage(zip("[Content_Types].xml", "xl/workbook.xml")))
        assertFalse(EditableFormat.Xlsx.isValidPackage(zip("[Content_Types].xml", "word/document.xml")))
        assertTrue(EditableFormat.Docx.isValidPackage(zip("word/document.xml")))
    }

    @Test
    fun `non-zip bytes are rejected`() {
        assertFalse(EditableFormat.Docx.isValidPackage("not a zip".toByteArray()))
        assertFalse(EditableFormat.Docx.isValidPackage(ByteArray(0)))
    }
}
