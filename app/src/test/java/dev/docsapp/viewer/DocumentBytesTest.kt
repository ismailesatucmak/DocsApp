package dev.docsapp.viewer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DocumentBytesTest {
    @Test
    fun `reads start and end from the path`() {
        assertEquals(0L to 65536L, parseRangePath("range/0/65536"))
        assertEquals(3_000_000_000L to 3_000_065_536L, parseRangePath("range/3000000000/3000065536"))
    }

    @Test
    fun `rejects anything that is not a plain range`() {
        listOf("current", "range/1", "range/-1/5", "range/a/b", "range/1/2/3", "range/1/2?x").forEach { assertNull(parseRangePath(it)) }
    }

    @Test
    fun `cuts a range at the end of the file`() {
        assertEquals(ByteSpan(90, 10), clampRange(90, 200, size = 100))
        assertEquals(ByteSpan(100, 0), clampRange(150, 200, size = 100))
        assertEquals(ByteSpan(50, 0), clampRange(50, 10, size = 100))
    }

    @Test
    fun `never allocates more than the limit for one answer`() {
        assertEquals(32 * 1024 * 1024, clampRange(0, 4_000_000_000, size = 5_000_000_000).length)
    }
}
