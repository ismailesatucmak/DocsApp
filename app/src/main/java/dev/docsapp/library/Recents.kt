package dev.docsapp.library

import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

const val MAX_RECENTS = 30

@Serializable
data class RecentEntry(
    val uri: String,
    val name: String,
    val sizeBytes: Long?,
    val openedAtMillis: Long,
)

/** Returns a new list with [entry] first, any older entry for the same URI removed, capped at [MAX_RECENTS]. */
fun List<RecentEntry>.withOpened(entry: RecentEntry): List<RecentEntry> =
    (listOf(entry) + filterNot { it.uri == entry.uri }).take(MAX_RECENTS)

fun List<RecentEntry>.renamed(uri: String, newName: String): List<RecentEntry> =
    map { if (it.uri == uri) it.copy(name = newName) else it }

fun List<RecentEntry>.without(uri: String): List<RecentEntry> = filterNot { it.uri == uri }

/** Adds [entry] first, or removes it when an entry for the same URI already exists. */
fun List<RecentEntry>.toggled(entry: RecentEntry): List<RecentEntry> =
    if (any { it.uri == entry.uri }) without(entry.uri) else listOf(entry) + this

private val json =Json { ignoreUnknownKeys = true }
private val serializer = ListSerializer(RecentEntry.serializer())

fun encodeRecents(entries: List<RecentEntry>): String = json.encodeToString(serializer, entries)

fun decodeRecents(raw: String): List<RecentEntry> =
    runCatching { json.decodeFromString(serializer, raw) }.getOrDefault(emptyList())
