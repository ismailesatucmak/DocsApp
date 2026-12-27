package dev.docsapp.library

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

const val MAX_POSITIONS = 300

private val Context.readingDataStore: DataStore<Preferences> by preferencesDataStore(name = "reading")

/** Where each document was left, and how pages are shown. */
class ReadingStore(context: Context) {

    private val store = context.applicationContext.readingDataStore

    val nightPages: Flow<Boolean> = store.data.map { it[NIGHT] ?: false }

    suspend fun setNightPages(on: Boolean) {
        store.edit { it[NIGHT] = on }
    }

    suspend fun positionOf(key: String): String? =
        decodePositions(store.data.first()[POSITIONS]).find { it.key == key }?.position

    suspend fun savePosition(key: String, position: String) {
        store.edit { it[POSITIONS] = encodePositions(decodePositions(it[POSITIONS]).withPosition(key, position)) }
    }

    private companion object {
        val NIGHT = booleanPreferencesKey("night_pages")
        val POSITIONS = stringPreferencesKey("positions")
    }
}

@Serializable
data class SavedPosition(val key: String, val position: String)

/** Newest first, capped at [MAX_POSITIONS]; an empty position (the beginning) is not kept. */
fun List<SavedPosition>.withPosition(key: String, position: String): List<SavedPosition> {
    val others = filterNot { it.key == key }
    return if (position.isEmpty()) others else (listOf(SavedPosition(key, position)) + others).take(MAX_POSITIONS)
}

private val json = Json { ignoreUnknownKeys = true }
private val serializer = ListSerializer(SavedPosition.serializer())

fun encodePositions(positions: List<SavedPosition>): String = json.encodeToString(serializer, positions)

fun decodePositions(raw: String?): List<SavedPosition> =
    raw?.let { runCatching { json.decodeFromString(serializer, it) }.getOrNull() }.orEmpty()
