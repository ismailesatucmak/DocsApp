package dev.docsapp.document

import org.junit.Assert.assertEquals
import org.junit.Test

class DocumentFormatTest {

    @Test
    fun `extension is taken from the display name, lowercased`() {
        assertEquals("docx", resolveExtension("Rapor.Final.DOCX", mimeType = null))
    }

    @Test
    fun `mime type is used when the name has no extension`() {
        assertEquals("pdf", resolveExtension("download", mimeType = "application/pdf"))
    }

    @Test
    fun `office open xml mime types map to their extensions`() {
        assertEquals(
            "xlsx",
            resolveExtension("tablo", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
        )
    }

    @Test
    fun `mime type wins when the dot is part of the name`() {
        assertEquals("pdf", resolveExtension("Rapor v1.2", "application/pdf"))
        assertEquals("zip", resolveExtension("arsiv.zip", "application/zip"))
    }

    @Test
    fun `unknown name and mime yields empty extension`() {
        assertEquals("", resolveExtension("dosya", mimeType = "application/octet-stream"))
    }

    @Test
    fun `families are assigned per extension`() {
        assertEquals(FileFamily.Word, FileFamily.fromExtension("docx"))
        assertEquals(FileFamily.Sheet, FileFamily.fromExtension("csv"))
        assertEquals(FileFamily.Slides, FileFamily.fromExtension("pptx"))
        assertEquals(FileFamily.Pdf, FileFamily.fromExtension("pdf"))
        assertEquals(FileFamily.Text, FileFamily.fromExtension("md"))
        assertEquals(FileFamily.Book, FileFamily.fromExtension("epub"))
        assertEquals(FileFamily.Image, FileFamily.fromExtension("heic"))
        assertEquals(FileFamily.Slides, FileFamily.fromExtension("ppsx"))
        assertEquals(FileFamily.Other, FileFamily.fromExtension("zip"))
    }
}
