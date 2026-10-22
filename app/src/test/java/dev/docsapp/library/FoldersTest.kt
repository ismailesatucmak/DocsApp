package dev.docsapp.library

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FoldersTest {

    private fun entry(uri: String, name: String = "$uri.pdf") = RecentEntry(uri, name, sizeBytes = 10, openedAtMillis = 0)

    private val lessons = Folder(id = "f1", name = "Veri Bilimi", createdAtMillis = 100, entries = listOf(entry("a")))

    @Test
    fun `a new folder goes first and starts empty`() {
        val folders = listOf(lessons).created(id = "f2", name = "  Fizik ", nowMillis = 200)
        assertEquals(listOf("f2", "f1"), folders.map { it.id })
        assertEquals("Fizik", folders.first().name)
        assertTrue(folders.first().entries.isEmpty())
    }

    @Test
    fun `adding files skips ones already in the folder and keeps the existing order`() {
        val folders = listOf(lessons).withEntries("f1", listOf(entry("b"), entry("a"), entry("c")), nowMillis = 300)
        assertEquals(listOf("a", "b", "c"), folders.single().entries.map { it.uri })
        assertEquals(300, folders.single().updatedAtMillis)
    }

    @Test
    fun `adding to an unknown folder changes nothing`() {
        assertEquals(listOf(lessons), listOf(lessons).withEntries("nope", listOf(entry("b")), nowMillis = 300))
    }

    @Test
    fun `removing a file from one folder leaves other folders alone`() {
        val other = lessons.copy(id = "f2")
        val folders = listOf(lessons, other).withoutEntry("f1", "a")
        assertTrue(folders[0].entries.isEmpty())
        assertEquals(1, folders[1].entries.size)
    }

    @Test
    fun `a deleted file disappears from every folder`() {
        val folders = listOf(lessons, lessons.copy(id = "f2")).withoutUri("a")
        assertTrue(folders.all { it.entries.isEmpty() })
    }

    @Test
    fun `a renamed file keeps its place in folders`() {
        val folders = listOf(lessons).renamedEntry("a", "yeni.pdf")
        assertEquals("yeni.pdf", folders.single().entries.single().name)
    }

    @Test
    fun `folders can be renamed and deleted`() {
        val renamed = listOf(lessons).renamedFolder("f1", " Veri Bilimi 2 ")
        assertEquals("Veri Bilimi 2", renamed.single().name)
        assertTrue(renamed.deletedFolder("f1").isEmpty())
    }

    @Test
    fun `folder names must be present, short enough and unique ignoring case`() {
        val existing = listOf(lessons)
        assertEquals(FolderNameError.Empty, validateFolderName("   ", existing))
        assertEquals(FolderNameError.Duplicate, validateFolderName("veri bilimi", existing))
        assertEquals(FolderNameError.TooLong, validateFolderName("x".repeat(61), existing))
        assertNull(validateFolderName("Fizik", existing))
        // Renaming a folder to its own name (or a case change of it) is fine.
        assertNull(validateFolderName("VERİ BİLİMİ".lowercase(), existing, renamingId = "f1"))
    }

    @Test
    fun `folders survive a JSON round trip and bad data reads as empty`() {
        val folders = listOf(lessons)
        assertEquals(folders, decodeFolders(encodeFolders(folders)))
        assertTrue(decodeFolders("not json").isEmpty())
    }
}
