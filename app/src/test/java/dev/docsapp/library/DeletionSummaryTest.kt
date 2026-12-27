package dev.docsapp.library

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DeletionSummaryTest {

    private fun item(name: String, size: Long) =
        DocumentItem(uri = "content://$name", name = name, sizeBytes = size, modifiedMillis = 0, path = null)

    @Test
    fun `tells which file went and the space it gave back`() {
        assertEquals("Silindi: a.pdf · ${formatSize(2048)} yer açıldı", deletionSummary(listOf(item("a.pdf", 2048)), failed = 0))
    }

    @Test
    fun `adds up the space of several files`() {
        val summary = deletionSummary(listOf(item("a.pdf", 1024), item("b.pdf", 1024)), failed = 0)
        assertEquals("2 dosya silindi, ${formatSize(2048)} yer açıldı", summary)
    }

    @Test
    fun `never hides files that could not be deleted`() {
        assertEquals("Dosya silinemedi", deletionSummary(emptyList(), failed = 1))
        assertTrue(deletionSummary(listOf(item("a.pdf", 1)), failed = 2).endsWith("2 dosya silinemedi"))
    }
}
