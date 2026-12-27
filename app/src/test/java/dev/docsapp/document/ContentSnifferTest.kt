package dev.docsapp.document

import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ContentSnifferTest {

    private fun sniff(bytes: ByteArray) = sniffExtension { bytes.inputStream() }

    private fun zip(vararg entries: Pair<String, String>): ByteArray {
        val out = ByteArrayOutputStream()
        ZipOutputStream(out).use { zip ->
            entries.forEach { (name, text) ->
                zip.putNextEntry(ZipEntry(name))
                zip.write(text.toByteArray())
            }
        }
        return out.toByteArray()
    }

    @Test
    fun `recognises formats by their first bytes`() {
        assertEquals("pdf", sniff("%PDF-1.7\n".toByteArray()))
        assertEquals("rtf", sniff("{\\rtf1".toByteArray()))
        assertEquals("jpg", sniff(byteArrayOf(-1, -40, -1, -32, 0)))
        assertEquals("png", sniff(byteArrayOf(-119, 80, 78, 71, 13, 10)))
    }

    @Test
    fun `tells zip packages apart by their entries`() {
        assertEquals("docx", sniff(zip("[Content_Types].xml" to "", "word/document.xml" to "")))
        assertEquals("xlsx", sniff(zip("[Content_Types].xml" to "", "xl/workbook.xml" to "")))
        assertEquals("epub", sniff(zip("mimetype" to "application/epub+zip")))
        assertNull(sniff(zip("foto.jpg" to "")))
    }

    @Test
    fun `text is text, binary data is not`() {
        assertEquals("txt", sniff("Merhaba dünya\r\n\tşğü".toByteArray()))
        assertNull(sniff(byteArrayOf(0, 1, 2, 3)))
        assertNull(sniff(ByteArray(0)))
    }
}
