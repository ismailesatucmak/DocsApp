package dev.docsapp.library

import org.junit.Assert.assertEquals
import org.junit.Test

class FileNameTest {

    @Test
    fun `keeps the original extension`() {
        assertEquals(RenameResult.Valid("Yeni rapor.docx"), validateRename("Yeni rapor", "eski.docx"))
    }

    @Test
    fun `does not double the extension when the user types it`() {
        assertEquals(RenameResult.Valid("Yeni.docx"), validateRename("Yeni.docx", "eski.docx"))
    }

    @Test
    fun `trims surrounding whitespace`() {
        assertEquals(RenameResult.Valid("Bütçe.xlsx"), validateRename("  Bütçe  ", "a.xlsx"))
    }

    @Test
    fun `rejects empty names`() {
        assertEquals(RenameResult.Invalid(RenameError.Empty), validateRename("   ", "a.pdf"))
    }

    @Test
    fun `rejects path separators and reserved characters`() {
        assertEquals(RenameResult.Invalid(RenameError.IllegalCharacters), validateRename("../gizli", "a.pdf"))
        assertEquals(RenameResult.Invalid(RenameError.IllegalCharacters), validateRename("a:b", "a.pdf"))
    }

    @Test
    fun `rejects names that are too long`() {
        assertEquals(RenameResult.Invalid(RenameError.TooLong), validateRename("x".repeat(260), "a.pdf"))
    }

    @Test
    fun `unchanged name is reported`() {
        assertEquals(RenameResult.Invalid(RenameError.Unchanged), validateRename("eski", "eski.docx"))
    }
}
