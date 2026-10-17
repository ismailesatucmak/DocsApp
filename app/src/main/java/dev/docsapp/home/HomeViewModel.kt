package dev.docsapp.home

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import dev.docsapp.document.FileFamily
import dev.docsapp.libraryStore
import dev.docsapp.library.DocumentActions
import dev.docsapp.library.DocumentItem
import dev.docsapp.library.DocumentQuery
import dev.docsapp.library.DocumentScanner
import dev.docsapp.library.RecentEntry
import dev.docsapp.library.SortOrder
import dev.docsapp.library.StorageAccess
import dev.docsapp.library.countByFamily
import dev.docsapp.library.query
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class HomeTab { Documents, Recents, Favorites }

data class HomeUiState(
    val hasStorageAccess: Boolean = false,
    val isScanning: Boolean = false,
    val tab: HomeTab = HomeTab.Documents,
    val query: DocumentQuery = DocumentQuery(),
    val documents: List<DocumentItem> = emptyList(),
    val familyCounts: Map<FileFamily, Int> = emptyMap(),
    val totalCount: Int = 0,
    val recents: List<RecentEntry> = emptyList(),
    val favorites: List<RecentEntry> = emptyList(),
) {
    val favoriteUris: Set<String> = favorites.mapTo(HashSet()) { it.uri }
}

private data class LibraryState(
    val hasStorageAccess: Boolean = false,
    val isScanning: Boolean = false,
    val all: List<DocumentItem> = emptyList(),
    val tab: HomeTab = HomeTab.Documents,
    val query: DocumentQuery = DocumentQuery(),
)

class HomeViewModel(application: Application) : AndroidViewModel(application) {

    private val store = application.libraryStore
    private val scanner = DocumentScanner(application.contentResolver)
    private val actions = DocumentActions(application)
    private val library = MutableStateFlow(LibraryState())

    private val _messages = Channel<String>(Channel.BUFFERED)
    /** One-shot snackbar messages. */
    val messages: Flow<String> = _messages.receiveAsFlow()

    val state: StateFlow<HomeUiState> = combine(library, store.recents, store.favorites) { lib, recents, favorites ->
        HomeUiState(
            hasStorageAccess = lib.hasStorageAccess,
            isScanning = lib.isScanning,
            tab = lib.tab,
            query = lib.query,
            documents = lib.all.query(lib.query),
            familyCounts = lib.all.countByFamily(),
            totalCount = lib.all.size,
            recents = recents,
            favorites = favorites,
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS), HomeUiState())

    /** Called on every resume: the user may have just granted access in Settings or changed files elsewhere. */
    fun refresh() {
        val granted = StorageAccess.isGranted(getApplication())
        library.update { it.copy(hasStorageAccess = granted) }
        if (!granted || library.value.isScanning) return
        viewModelScope.launch {
            library.update { it.copy(isScanning = true) }
            val found = withContext(Dispatchers.IO) { scanner.scan() }
            library.update { it.copy(all = found, isScanning = false) }
        }
    }

    fun selectTab(tab: HomeTab) = library.update { it.copy(tab = tab) }
    fun search(text: String) = library.update { it.copy(query = it.query.copy(text = text)) }
    fun filter(family: FileFamily?) = library.update { it.copy(query = it.query.copy(family = family)) }
    fun sort(order: SortOrder) = library.update { it.copy(query = it.query.copy(sort = order)) }

    fun toggleFavorite(entry: RecentEntry) {
        viewModelScope.launch { store.toggleFavorite(entry) }
    }

    fun rename(item: DocumentItem, newName: String) {
        viewModelScope.launch {
            val ok = withContext(Dispatchers.IO) { actions.rename(item, newName) }
            if (ok) {
                store.rename(item.uri, newName)
                updateAll { all -> all.map { if (it.uri == item.uri) it.copy(name = newName) else it } }
            }
            _messages.send(if (ok) "Yeniden adlandırıldı: $newName" else "Dosya yeniden adlandırılamadı")
        }
    }

    fun delete(item: DocumentItem) {
        viewModelScope.launch {
            val ok = withContext(Dispatchers.IO) { actions.delete(item) }
            if (ok) {
                store.forget(item.uri)
                updateAll { all -> all.filterNot { it.uri == item.uri } }
            }
            _messages.send(if (ok) "Silindi: ${item.name}" else "Dosya silinemedi")
        }
    }

    private fun updateAll(transform: (List<DocumentItem>) -> List<DocumentItem>) =
        library.update { it.copy(all = transform(it.all)) }

    private companion object {
        const val STOP_TIMEOUT_MS = 5_000L
    }
}

fun DocumentItem.toEntry(nowMillis: Long = System.currentTimeMillis()) =
    RecentEntry(uri = uri, name = name, sizeBytes = sizeBytes, openedAtMillis = nowMillis)
