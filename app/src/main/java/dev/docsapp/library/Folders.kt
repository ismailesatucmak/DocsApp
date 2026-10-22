package dev.docsapp.library

import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import java.util.Locale

const val MAX_FOLDER_NAME = 60
private val TURKISH = Locale.forLanguageTag("tr-TR")

/**
 * A user-made collection, e.g. all notes for one course. Files stay where they are on the phone: a folder only
 * remembers them (like favorites), so one file can sit in several folders and nothing is moved or copied.
 */
@Serializable
data class Folder(
    val id: String,
    val name: String,
    val createdAtMillis: Long,
    val entries: List<RecentEntry> = emptyList(),
    val updatedAtMillis: Long = createdAtMillis,
)

enum class FolderNameError { Empty, TooLong, Duplicate }

/** Returns why [name] can't be used, or null when it can. [renamingId] is the folder being renamed, if any. */
fun validateFolderName(name: String, existing: List<Folder>, renamingId: String? = null): FolderNameError? {
    val trimmed = name.trim()
    return when {
        trimmed.isEmpty() -> FolderNameError.Empty
        trimmed.length > MAX_FOLDER_NAME -> FolderNameError.TooLong
        existing.any { it.id != renamingId && it.name.lowercase(TURKISH) == trimmed.lowercase(TURKISH) } ->
            FolderNameError.Duplicate
        else -> null
    }
}

fun List<Folder>.created(id: String, name: String, nowMillis: Long): List<Folder> =
    listOf(Folder(id = id, name = name.trim(), createdAtMillis = nowMillis)) + this

fun List<Folder>.renamedFolder(id: String, name: String): List<Folder> =
    map { if (it.id == id) it.copy(name = name.trim()) else it }

fun List<Folder>.deletedFolder(id: String): List<Folder> = filterNot { it.id == id }

/** Appends [added] to folder [id], skipping files it already holds. */
fun List<Folder>.withEntries(id: String, added: List<RecentEntry>, nowMillis: Long): List<Folder> = map { folder ->
    if (folder.id != id) return@map folder
    val known = folder.entries.mapTo(HashSet()) { it.uri }
    val fresh = added.filter { known.add(it.uri) }
    folder.copy(entries = folder.entries + fresh, updatedAtMillis = nowMillis)
}

fun List<Folder>.withoutEntry(id: String, uri: String): List<Folder> =
    map { if (it.id == id) it.copy(entries = it.entries.without(uri)) else it }

/** Drops a file from every folder, e.g. after it was deleted. */
fun List<Folder>.withoutUri(uri: String): List<Folder> = map { it.copy(entries = it.entries.without(uri)) }

fun List<Folder>.renamedEntry(uri: String, newName: String): List<Folder> =
    map { it.copy(entries = it.entries.renamed(uri, newName)) }

private val json = Json { ignoreUnknownKeys = true }
private val serializer = ListSerializer(Folder.serializer())

fun encodeFolders(folders: List<Folder>): String = json.encodeToString(serializer, folders)

fun decodeFolders(raw: String): List<Folder> =
    runCatching { json.decodeFromString(serializer, raw) }.getOrDefault(emptyList())
