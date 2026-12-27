package dev.docsapp.home

import android.app.Application
import android.net.Uri
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import dev.docsapp.document.FileFamily
import dev.docsapp.document.describe
import dev.docsapp.home.components.PdfTool
import dev.docsapp.pdf.PdfSource
import dev.docsapp.pdf.PdfTools
import dev.docsapp.pdf.pdfFailureMessage
import dev.docsapp.pdf.savePdfToDownloads
import dev.docsapp.libraryStore
import dev.docsapp.library.DocumentActions
import dev.docsapp.library.DocumentItem
import dev.docsapp.library.DocumentQuery
import dev.docsapp.library.DocumentScanner
import dev.docsapp.library.deletionSummary
import dev.docsapp.library.Folder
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

enum class HomeTab { Documents, Recents, Favorites, Folders }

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
    val folders: List<Folder> = emptyList(),
    /** The folder shown in the "Klasörler" tab, or null for the folder list. */
    val openFolder: Folder? = null,
    /** URIs picked in the "Belgeler" list (long press); non-empty means selection mode. */
    val selection: Set<String> = emptySet(),
    /** All scanned documents, unfiltered: the "add files" picker searches them itself. */
    val allDocuments: List<DocumentItem> = emptyList(),
    /** A new PDF is being made. */
    val makingPdf: Boolean = false,
) {
    val favoriteUris: Set<String> = favorites.mapTo(HashSet()) { it.uri }
    val selecting: Boolean get() = selection.isNotEmpty()
}

private data class LibraryState(
    val hasStorageAccess: Boolean = false,
    val isScanning: Boolean = false,
    val all: List<DocumentItem> = emptyList(),
    val tab: HomeTab = HomeTab.Documents,
    val query: DocumentQuery = DocumentQuery(),
    val openFolderId: String? = null,
    val selection: Set<String> = emptySet(),
    val makingPdf: Boolean = false,
)

class HomeViewModel(application: Application) : AndroidViewModel(application) {

    private val store = application.libraryStore
    private val scanner = DocumentScanner(application.contentResolver)
    private val actions = DocumentActions(application)
    private val library = MutableStateFlow(LibraryState())

    private val _messages = Channel<String>(Channel.BUFFERED)
    /** One-shot snackbar messages. */
    val messages: Flow<String> = _messages.receiveAsFlow()

    private val _openRequests = Channel<Uri>(Channel.BUFFERED)
    /** Files to show right away: PDFs that were just made. */
    val openRequests: Flow<Uri> = _openRequests.receiveAsFlow()

    val state: StateFlow<HomeUiState> = combine(library, store.recents, store.favorites, store.folders) {
            lib, recents, favorites, folders ->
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
            folders = folders,
            openFolder = folders.firstOrNull { it.id == lib.openFolderId },
            selection = lib.selection,
            allDocuments = lib.all,
            makingPdf = lib.makingPdf,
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

    fun selectTab(tab: HomeTab) = library.update { it.copy(tab = tab, selection = emptySet()) }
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

    /** Deletes the files from the phone. The ones that couldn't be deleted stay selected. */
    fun deleteAll(items: List<DocumentItem>) {
        viewModelScope.launch {
            val deleted = withContext(Dispatchers.IO) { items.filter(actions::delete) }
            val gone = deleted.mapTo(HashSet()) { it.uri }
            gone.forEach { store.forget(it) }
            library.update { lib -> lib.copy(all = lib.all.filterNot { it.uri in gone }, selection = lib.selection - gone) }
            _messages.send(deletionSummary(deleted, failed = items.size - deleted.size))
        }
    }

    // Selection in the "Belgeler" list.
    fun toggleSelection(uri: String) = library.update {
        it.copy(selection = if (uri in it.selection) it.selection - uri else it.selection + uri)
    }

    fun clearSelection() = library.update { it.copy(selection = emptySet()) }

    // Folders.
    fun openFolder(id: String) = library.update { it.copy(tab = HomeTab.Folders, openFolderId = id) }
    fun closeFolder() = library.update { it.copy(openFolderId = null) }

    fun createFolder(name: String, initial: List<RecentEntry> = emptyList(), open: Boolean = true) {
        viewModelScope.launch {
            val id = store.createFolder(name)
            if (initial.isNotEmpty()) store.addToFolder(id, initial)
            if (open) openFolder(id)
            _messages.send("Klasör oluşturuldu: ${name.trim()}")
        }
    }

    fun addToFolder(folder: Folder, entries: List<RecentEntry>) {
        if (entries.isEmpty()) return
        viewModelScope.launch {
            val known = folder.entries.mapTo(HashSet()) { it.uri }
            val added = entries.count { it.uri !in known }
            store.addToFolder(folder.id, entries)
            _messages.send(
                if (added == 0) "Seçilenler zaten \"${folder.name}\" klasöründe" else "$added dosya \"${folder.name}\" klasörüne eklendi",
            )
        }
    }

    fun removeFromFolder(folder: Folder, entry: RecentEntry) {
        viewModelScope.launch { store.removeFromFolder(folder.id, entry.uri) }
    }

    fun renameFolder(folder: Folder, name: String) {
        viewModelScope.launch { store.renameFolder(folder.id, name) }
    }

    fun deleteFolder(folder: Folder) {
        viewModelScope.launch {
            store.deleteFolder(folder.id)
            closeFolder()
            _messages.send("Klasör silindi: ${folder.name} (dosyalar telefonda duruyor)")
        }
    }

    // PDF tools.
    /** Names for files that come from the system picker. */
    suspend fun describeSources(uris: List<Uri>): List<PdfSource> = withContext(Dispatchers.IO) {
        val resolver = getApplication<Application>().contentResolver
        uris.map { uri -> PdfSource(uri, runCatching { resolver.describe(uri).displayName }.getOrDefault("Dosya")) }
    }

    fun makePdf(tool: PdfTool, name: String, sources: List<PdfSource>) {
        if (library.value.makingPdf) return
        library.update { it.copy(makingPdf = true, selection = emptySet()) }
        viewModelScope.launch {
            val app = getApplication<Application>()
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val tools = PdfTools(app)
                    val file = if (tool == PdfTool.Merge) tools.merge(sources) else tools.fromImages(sources)
                    try {
                        app.savePdfToDownloads(file, name)
                    } finally {
                        file.delete()
                    }
                }
            }
            library.update { it.copy(makingPdf = false) }
            result
                .onSuccess { _openRequests.send(it) }
                .onFailure {
                    Log.e("HomeViewModel", "PDF not made", it)
                    _messages.send(pdfFailureMessage(it) ?: "PDF oluşturulamadı")
                }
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
