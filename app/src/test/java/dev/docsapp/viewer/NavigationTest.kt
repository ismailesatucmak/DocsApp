package dev.docsapp.viewer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NavigationTest {

    @Test
    fun `accepts only pages of the document`() {
        assertEquals(12, parsePage(" 12 ", pages = 300))
        assertNull(parsePage("0", pages = 300))
        assertNull(parsePage("301", pages = 300))
        assertNull(parsePage("on", pages = 300))
        assertNull(parsePage("99999999999", pages = 300))
    }
}
