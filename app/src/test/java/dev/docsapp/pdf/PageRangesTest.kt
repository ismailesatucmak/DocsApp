package dev.docsapp.pdf

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PageRangesTest {

    @Test
    fun `reads single pages and ranges in the written order`() {
        assertEquals(listOf(1, 2, 3, 5), parsePageRanges("1-3, 5", 10))
        assertEquals(listOf(4, 3, 2), parsePageRanges("4 – 2", 10))
    }

    @Test
    fun `keeps a repeated page once`() {
        assertEquals(listOf(2, 1, 3), parsePageRanges("2;1-3", 3))
    }

    @Test
    fun `rejects pages the document does not have and other text`() {
        assertNull(parsePageRanges("0", 5))
        assertNull(parsePageRanges("4-6", 5))
        assertNull(parsePageRanges("bir", 5))
        assertNull(parsePageRanges(" , ", 5))
        assertNull(parsePageRanges("99999999999", 5))
    }
}
