package dev.docsapp.library

import dev.docsapp.document.FileFamily
import org.junit.Assert.assertEquals
import org.junit.Test

class DocumentQueryTest {

    private fun doc(name: String, size: Long = 0, modified: Long = 0) = DocumentItem(
        uri = "content://media/external/file/${name.hashCode()}",
        name = name,
        sizeBytes = size,
        modifiedMillis = modified,
        path = "/storage/emulated/0/Download/$name",
    )

    private val docs = listOf(
        doc("Rapor.docx", size = 300, modified = 3),
        doc("bütçe.xlsx", size = 100, modified = 1),
        doc("Sunum.pptx", size = 200, modified = 2),
        doc("Kılavuz.pdf", size = 50, modified = 4),
    )

    @Test
    fun `family filter keeps only matching documents`() {
        val result = docs.query(DocumentQuery(family = FileFamily.Sheet))
        assertEquals(listOf("bütçe.xlsx"), result.map { it.name })
    }

    @Test
    fun `search is case and Turkish-dotless-i insensitive`() {
        val result = docs.query(DocumentQuery(text = "KILAV"))
        assertEquals(listOf("Kılavuz.pdf"), result.map { it.name })
    }

    @Test
    fun `search matches Turkish characters loosely`() {
        assertEquals(listOf("bütçe.xlsx"), docs.query(DocumentQuery(text = "butce")).map { it.name })
    }

    @Test
    fun `default sort is newest first`() {
        assertEquals(
            listOf("Kılavuz.pdf", "Rapor.docx", "Sunum.pptx", "bütçe.xlsx"),
            docs.query(DocumentQuery()).map { it.name },
        )
    }

    @Test
    fun `name sort uses Turkish collation`() {
        val result = docs.query(DocumentQuery(sort = SortOrder.Name)).map { it.name }
        assertEquals(listOf("bütçe.xlsx", "Kılavuz.pdf", "Rapor.docx", "Sunum.pptx"), result)
    }

    @Test
    fun `size sort is largest first`() {
        assertEquals("Rapor.docx", docs.query(DocumentQuery(sort = SortOrder.Size)).first().name)
    }

    @Test
    fun `counts per family include every family key`() {
        val counts = docs.countByFamily()
        assertEquals(1, counts[FileFamily.Word])
        assertEquals(0, counts[FileFamily.Text])
    }
}
