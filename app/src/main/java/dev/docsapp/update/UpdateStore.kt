package dev.docsapp.update

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.updateDataStore: DataStore<Preferences> by preferencesDataStore(name = "update")

/** The automatic-check switch, and what the last check found so the notice survives a restart. */
class UpdateStore(context: Context) {

    private val store = context.applicationContext.updateDataStore

    val autoCheck: Flow<Boolean> = store.data.map { it[AUTO] ?: true }
    val lastFound: Flow<Release?> = store.data.map { decodeRelease(it[FOUND]) }

    suspend fun setAutoCheck(on: Boolean) {
        store.edit { it[AUTO] = on }
    }

    suspend fun lastCheckMillis(): Long = store.data.first()[LAST_CHECK] ?: 0L

    suspend fun saveCheck(atMillis: Long, found: Release?) {
        store.edit {
            it[LAST_CHECK] = atMillis
            if (found == null) it.remove(FOUND) else it[FOUND] = encodeRelease(found)
        }
    }

    private companion object {
        val AUTO = booleanPreferencesKey("auto_check")
        val LAST_CHECK = longPreferencesKey("last_check")
        val FOUND = stringPreferencesKey("found_release")
    }
}
