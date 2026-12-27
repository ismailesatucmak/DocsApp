package dev.docsapp.library

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ReadingStoreTest {

    @Test
    fun `newest position replaces the older one for the same file`() {
        val saved = emptyList<SavedPosition>().withPosition("a", "1:0").withPosition("b", "2:0").withPosition("a", "3:0")
        assertEquals(listOf(SavedPosition("a", "3:0"), SavedPosition("b", "2:0")), saved)
    }

    @Test
    fun `the beginning is not remembered`() {
        assertTrue(listOf(SavedPosition("a", "1:0")).withPosition("a", "").isEmpty())
    }

    @Test
    fun `the oldest positions are dropped`() {
        val saved = (0..MAX_POSITIONS).fold(emptyList<SavedPosition>()) { list, i -> list.withPosition("$i", "1:0") }
        assertEquals(MAX_POSITIONS, saved.size)
        assertEquals("1", saved.last().key)
    }

    @Test
    fun `positions survive encoding and damaged data is ignored`() {
        val saved = listOf(SavedPosition("Çizelge.xlsx|12", "0:44:0"))
        assertEquals(saved, decodePositions(encodePositions(saved)))
        assertTrue(decodePositions("{").isEmpty())
        assertTrue(decodePositions(null).isEmpty())
    }
}
