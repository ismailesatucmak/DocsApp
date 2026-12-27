package dev.docsapp.pdf

private val RANGE = Regex("(\\d+)(?:\\s*[-–]\\s*(\\d+))?")

/**
 * Pages written like "1-3, 5, 9-7": in the written order, each page once, "9-7" backwards.
 * Null when the text isn't a list of pages of a document with [pageCount] pages.
 */
fun parsePageRanges(text: String, pageCount: Int): List<Int>? {
    val parts = text.split(',', ';').map { it.trim() }.filter { it.isNotEmpty() }
    if (parts.isEmpty()) return null
    val pages = LinkedHashSet<Int>()
    for (part in parts) {
        val match = RANGE.matchEntire(part) ?: return null
        val from = match.groupValues[1].toIntOrNull() ?: return null
        val to = match.groupValues[2].ifEmpty { match.groupValues[1] }.toIntOrNull() ?: return null
        if (from !in 1..pageCount || to !in 1..pageCount) return null
        pages += if (from <= to) (from..to) else (from downTo to)
    }
    return pages.toList()
}
