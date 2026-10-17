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

private val Context.libraryDataStore: DataStore<Preferences> by preferencesDataStore(name = "library")

/**
 * Recents and favorites, stored as JSON lists in DataStore. Entries are keyed by URI string, so the same file
 * opened through two providers (MediaStore vs. the system picker) is tracked as two entries.
 */
class LibraryStore(context: Context) {

    private val store = context.applicationContext.libraryDataStore

    val recents: Flow<List<RecentEntry>> = store.data.map { it.list(RECENTS) }
    val favorites: Flow<List<RecentEntry>> = store.data.map { it.list(FAVORITES) }

    suspend fun recordOpened(entry: RecentEntry) = update(RECENTS) { it.withOpened(entry) }

    suspend fun toggleFavorite(entry: RecentEntry) = update(FAVORITES) { it.toggled(entry) }

    /** Drops a URI everywhere, e.g. after the file was deleted. */
    suspend fun forget(uri: String) = updateBoth { it.without(uri) }

    /** Keeps entries pointing at the same file after a rename. */
    suspend fun rename(uri: String, newName: String) = updateBoth { it.renamed(uri, newName) }

    private suspend fun update(key: Preferences.Key<String>, transform: (List<RecentEntry>) -> List<RecentEntry>) {
        store.edit { prefs -> prefs.apply(key, transform) }
    }

    private suspend fun updateBoth(transform: (List<RecentEntry>) -> List<RecentEntry>) {
        store.edit { prefs ->
            prefs.apply(RECENTS, transform)
            prefs.apply(FAVORITES, transform)
        }
    }

    private fun Preferences.list(key: Preferences.Key<String>) = decodeRecents(this[key] ?: "[]")

    private fun MutablePreferences.apply(key: Preferences.Key<String>, transform: (List<RecentEntry>) -> List<RecentEntry>) {
        this[key] = encodeRecents(transform(list(key)))
    }

    private companion object {
        val RECENTS = stringPreferencesKey("recents")
        val FAVORITES = stringPreferencesKey("favorites")
    }
}
