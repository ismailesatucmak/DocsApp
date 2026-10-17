package dev.docsapp.library

import org.junit.Assert.assertEquals
import org.junit.Test

class RecentsTest {

    private fun entry(uri: String, openedAt: Long) =
        RecentEntry(uri = uri, name = "$uri.docx", sizeBytes = 1, openedAtMillis = openedAt)

    @Test
    fun `opening a document puts it first`() {
        val result = listOf(entry("a", 1)).withOpened(entry("b", 2))
        assertEquals(listOf("b", "a"), result.map { it.uri })
    }

    @Test
    fun `reopening moves the existing entry to the top without duplicating`() {
        val result = listOf(entry("a", 2), entry("b", 1)).withOpened(entry("b", 3))
        assertEquals(listOf("b", "a"), result.map { it.uri })
        assertEquals(3, result.first().openedAtMillis)
    }

    @Test
    fun `list is capped`() {
        val many = (1..MAX_RECENTS).map { entry("u$it", it.toLong()) }.reversed()
        val result = many.withOpened(entry("new", 999))
        assertEquals(MAX_RECENTS, result.size)
        assertEquals("new", result.first().uri)
    }

    @Test
    fun `rename updates only the matching entry`() {
        val result = listOf(entry("a", 2), entry("b", 1)).renamed("b", "yeni.docx")
        assertEquals(listOf("a.docx", "yeni.docx"), result.map { it.name })
    }

    @Test
    fun `without removes the entry`() {
        assertEquals(listOf("a"), listOf(entry("a", 2), entry("b", 1)).without("b").map { it.uri })
    }

    @Test
    fun `toggling adds a new favorite first and removes an existing one`() {
        val added = listOf(entry("a", 1)).toggled(entry("b", 2))
        assertEquals(listOf("b", "a"), added.map { it.uri })
        assertEquals(listOf("a"), added.toggled(entry("b", 3)).map { it.uri })
    }

    @Test
    fun `recents survive a JSON round trip`() {
        val original = listOf(entry("a", 5), entry("b", 4))
        assertEquals(original, decodeRecents(encodeRecents(original)))
    }

    @Test
    fun `corrupt JSON decodes to an empty list`() {
        assertEquals(emptyList<RecentEntry>(), decodeRecents("{not json"))
    }
}
