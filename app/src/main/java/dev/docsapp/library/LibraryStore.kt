package dev.docsapp.library

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import java.util.UUID

private val Context.libraryDataStore: DataStore<Preferences> by preferencesDataStore(name = "library")

/**
 * Recents, favorites and folders, stored as JSON lists in DataStore. Entries are keyed by URI string, so the same file
 * opened through two providers (MediaStore vs. the system picker) is tracked as two entries.
 */
class LibraryStore(context: Context) {

    private val store = context.applicationContext.libraryDataStore

    val recents: Flow<List<RecentEntry>> = store.data.map { it.list(RECENTS) }
    val favorites: Flow<List<RecentEntry>> = store.data.map { it.list(FAVORITES) }
    val folders: Flow<List<Folder>> = store.data.map { decodeFolders(it[FOLDERS] ?: "[]") }

    suspend fun recordOpened(entry: RecentEntry) = update(RECENTS) { it.withOpened(entry) }

    suspend fun toggleFavorite(entry: RecentEntry) = update(FAVORITES) { it.toggled(entry) }

    suspend fun forgetRecent(uri: String) = update(RECENTS) { it.without(uri) }

    /** Drops a URI everywhere, e.g. after the file was deleted. */
    suspend fun forget(uri: String) = updateAll({ it.without(uri) }, { it.withoutUri(uri) })

    /** Keeps entries pointing at the same file after a rename. */
    suspend fun rename(uri: String, newName: String) =
        updateAll({ it.renamed(uri, newName) }, { it.renamedEntry(uri, newName) })

    /** Creates a folder and returns its id. */
    suspend fun createFolder(name: String, nowMillis: Long = System.currentTimeMillis()): String {
        val id = UUID.randomUUID().toString()
        updateFolders { it.created(id, name, nowMillis) }
        return id
    }

    suspend fun renameFolder(id: String, name: String) = updateFolders { it.renamedFolder(id, name) }

    suspend fun deleteFolder(id: String) = updateFolders { it.deletedFolder(id) }

    suspend fun addToFolder(id: String, entries: List<RecentEntry>, nowMillis: Long = System.currentTimeMillis()) =
        updateFolders { it.withEntries(id, entries, nowMillis) }

    suspend fun removeFromFolder(id: String, uri: String) = updateFolders { it.withoutEntry(id, uri) }

    private suspend fun update(key: Preferences.Key<String>, transform: (List<RecentEntry>) -> List<RecentEntry>) {
        store.edit { prefs -> prefs.apply(key, transform) }
    }

    private suspend fun updateFolders(transform: (List<Folder>) -> List<Folder>) {
        store.edit { prefs -> prefs[FOLDERS] = encodeFolders(transform(decodeFolders(prefs[FOLDERS] ?: "[]"))) }
    }

    private suspend fun updateAll(
        entries: (List<RecentEntry>) -> List<RecentEntry>,
        folders: (List<Folder>) -> List<Folder>,
    ) {
        store.edit { prefs ->
            prefs.apply(RECENTS, entries)
            prefs.apply(FAVORITES, entries)
            prefs[FOLDERS] = encodeFolders(folders(decodeFolders(prefs[FOLDERS] ?: "[]")))
        }
    }

    private fun Preferences.list(key: Preferences.Key<String>) = decodeRecents(this[key] ?: "[]")

    private fun MutablePreferences.apply(key: Preferences.Key<String>, transform: (List<RecentEntry>) -> List<RecentEntry>) {
        this[key] = encodeRecents(transform(list(key)))
    }

    private companion object {
        val RECENTS = stringPreferencesKey("recents")
        val FAVORITES = stringPreferencesKey("favorites")
        val FOLDERS = stringPreferencesKey("folders")
    }
}
