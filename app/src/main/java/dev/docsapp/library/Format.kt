package dev.docsapp.library

import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.Locale

private val MONTHS = listOf("Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara")
private val UNITS = listOf("B", "KB", "MB", "GB")
private const val UNIT_STEP = 1024.0
private const val MINUTE_MS = 60_000L
private const val HOUR_MS = 60 * MINUTE_MS

fun formatSize(bytes: Long): String {
    var value = bytes.toDouble()
    var unit = 0
    while (value >= UNIT_STEP && unit < UNITS.lastIndex) {
        value /= UNIT_STEP
        unit++
    }
    if (unit == 0) return "$bytes B"
    return String.format(Locale.forLanguageTag("tr"), "%.1f %s", value, UNITS[unit])
}

fun formatDate(epochMillis: Long, zone: ZoneId = ZoneId.systemDefault()): String {
    val date = Instant.ofEpochMilli(epochMillis).atZone(zone).toLocalDate()
    return "${date.dayOfMonth} ${MONTHS[date.monthValue - 1]} ${date.year}"
}

/** "Az önce", "12 dk önce", "3 saat önce", "Dün", else a short date. */
fun formatRelative(epochMillis: Long, nowMillis: Long, zone: ZoneId = ZoneId.systemDefault()): String {
    val elapsed = nowMillis - epochMillis
    val then = Instant.ofEpochMilli(epochMillis).atZone(zone).toLocalDate()
    val today = Instant.ofEpochMilli(nowMillis).atZone(zone).toLocalDate()
    return when {
        elapsed < MINUTE_MS -> "Az önce"
        elapsed < HOUR_MS -> "${elapsed / MINUTE_MS} dk önce"
        then == today -> "${elapsed / HOUR_MS} saat önce"
        ChronoUnit.DAYS.between(then, today) == 1L -> "Dün"
        else -> formatDate(epochMillis, zone)
    }
}
