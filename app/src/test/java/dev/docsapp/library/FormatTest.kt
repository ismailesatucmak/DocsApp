package dev.docsapp.library

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

class FormatTest {

    private val zone = ZoneId.of("Europe/Istanbul")
    private fun millis(y: Int, mo: Int, d: Int, h: Int = 12, mi: Int = 0) =
        LocalDateTime.of(y, mo, d, h, mi).atZone(zone).toInstant().toEpochMilli()

    @Test
    fun `sizes use Turkish decimal comma and binary units`() {
        assertEquals("512 B", formatSize(512))
        assertEquals("1,5 KB", formatSize(1536))
        assertEquals("2,3 MB", formatSize(2_400_000))
    }

    @Test
    fun `dates use Turkish short month names`() {
        assertEquals("17 Eki 2026", formatDate(millis(2026, 10, 17), zone))
    }

    @Test
    fun `relative time covers minutes, hours, yesterday and older`() {
        val now = millis(2026, 10, 17, 15, 0)
        assertEquals("Az önce", formatRelative(now - 20_000, now, zone))
        assertEquals("12 dk önce", formatRelative(now - 12 * 60_000, now, zone))
        assertEquals("3 saat önce", formatRelative(millis(2026, 10, 17, 12, 0), now, zone))
        assertEquals("Dün", formatRelative(millis(2026, 10, 16, 23, 0), now, zone))
        assertEquals("12 Eki 2026", formatRelative(millis(2026, 10, 12), now, zone))
    }
}
