package dev.docsapp.editing

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SaveRulesTest {

    @Test
    fun `first copy gets the plain copy suffix`() {
        assertEquals("rapor (kopya).docx", copyName("rapor.docx") { false })
    }

    @Test
    fun `later copies are numbered past existing ones`() {
        val existing = setOf("rapor (kopya).docx", "rapor (kopya 2).docx")
        assertEquals("rapor (kopya 3).docx", copyName("rapor.docx") { it in existing })
    }

    @Test
    fun `copying a copy does not stack suffixes`() {
        assertEquals("rapor (kopya 2).docx", copyName("rapor (kopya).docx") { it == "rapor (kopya).docx" })
    }

    @Test
    fun `names without extension still work`() {
        assertEquals("notlar (kopya)", copyName("notlar") { false })
    }

    @Test
    fun `overwrite is allowed for MediaStore files with all-files access`() {
        assertTrue(canOverwrite(isMediaStore = true, hasAllFilesAccess = true, hasWriteGrant = false))
    }

    @Test
    fun `overwrite is allowed with an explicit write grant`() {
        assertTrue(canOverwrite(isMediaStore = false, hasAllFilesAccess = false, hasWriteGrant = true))
    }

    @Test
    fun `read-only shares cannot be overwritten`() {
        assertFalse(canOverwrite(isMediaStore = false, hasAllFilesAccess = true, hasWriteGrant = false))
        assertFalse(canOverwrite(isMediaStore = true, hasAllFilesAccess = false, hasWriteGrant = false))
    }
}
