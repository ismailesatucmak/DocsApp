package dev.docsapp.library

/** What a deletion did, in one line: how many files went, the space they gave back, and how many are left. */
fun deletionSummary(deleted: List<DocumentItem>, failed: Int): String {
    val freed = "${formatSize(deleted.sumOf { it.sizeBytes })} yer açıldı"
    return when {
        deleted.isEmpty() -> if (failed == 1) "Dosya silinemedi" else "$failed dosya silinemedi"
        failed > 0 -> "${deleted.size} dosya silindi, $freed; $failed dosya silinemedi"
        deleted.size == 1 -> "Silindi: ${deleted.single().name} · $freed"
        else -> "${deleted.size} dosya silindi, $freed"
    }
}
