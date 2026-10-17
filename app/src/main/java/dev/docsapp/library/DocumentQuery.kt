package dev.docsapp.library

import dev.docsapp.document.FileFamily
import dev.docsapp.document.resolveExtension
import java.text.Collator
import java.util.Locale

private val TURKISH = Locale.forLanguageTag("tr")

/** A document found on the device. [uri] is a content:// URI string. */
data class DocumentItem(
    val uri: String,
    val name: String,
    val sizeBytes: Long,
    val modifiedMillis: Long,
    val path: String?,
) {
    val extension: String = resolveExtension(name, mimeType = null)
    val family: FileFamily = FileFamily.fromExtension(extension)

    /** Folded once per item so typing in search does not re-fold the whole library on every keystroke. */
    internal val searchKey: String = foldForSearch(name)
}

enum class SortOrder { Recent, Name, Size }

data class DocumentQuery(
    val text: String = "",
    val family: FileFamily? = null,
    val sort: SortOrder = SortOrder.Recent,
)

private val FOLD = mapOf('ı' to 'i', 'ş' to 's', 'ğ' to 'g', 'ü' to 'u', 'ö' to 'o', 'ç' to 'c')

/** Lowercases with Turkish rules, then folds Turkish letters so "butce" finds "Bütçe" and "KILAV" finds "Kılavuz". */
internal fun foldForSearch(text: String): String =
    text.lowercase(TURKISH).map { FOLD[it] ?: it }.joinToString("")

fun List<DocumentItem>.query(query: DocumentQuery): List<DocumentItem> {
    val needle = foldForSearch(query.text.trim())
    val filtered = filter { item ->
        (query.family == null || item.family == query.family) &&
            (needle.isEmpty() || item.searchKey.contains(needle))
    }
    return when (query.sort) {
        SortOrder.Recent -> filtered.sortedByDescending { it.modifiedMillis }
        SortOrder.Size -> filtered.sortedByDescending { it.sizeBytes }
        SortOrder.Name -> {
            val collator = Collator.getInstance(TURKISH).apply { strength = Collator.SECONDARY }
            filtered.sortedWith { a, b -> collator.compare(a.name, b.name) }
        }
    }
}

fun List<DocumentItem>.countByFamily(): Map<FileFamily, Int> {
    val counts = groupingBy { it.family }.eachCount()
    return FileFamily.entries.associateWith { counts[it] ?: 0 }
}
