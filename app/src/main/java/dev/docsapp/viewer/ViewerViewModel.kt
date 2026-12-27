package dev.docsapp.viewer

import android.app.Application
import android.content.ContentResolver
import android.net.Uri
import android.util.Log
import dev.docsapp.library.baseName
import dev.docsapp.pdf.PdfSource
import dev.docsapp.pdf.PdfTools
import dev.docsapp.pdf.pdfFailureMessage
import dev.docsapp.pdf.savePdfToDownloads
import android.provider.MediaStore
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import dev.docsapp.document.OpenedDocument
import dev.docsapp.document.describe
import dev.docsapp.editing.DocumentSaver
import dev.docsapp.editing.EditableFormat
import dev.docsapp.editing.SaveOutcome
import dev.docsapp.library.RecentEntry
import dev.docsapp.libraryStore
import dev.docsapp.readingStore
import dev.docsapp.navigation.ViewerRoute
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface ViewerState {
    data object Loading : ViewerState
    /** [position] is where the document was left last time. */
    data class Ready(val document: OpenedDocument, val position: String? = null) : ViewerState
    data object Failed : ViewerState
}

enum class SaveTarget { Overwrite, Copy }

/** What happens once a save succeeds. */
enum class AfterSave { Stay, StopEditing, Exit }

data class EditState(
    val canEdit: Boolean = false,
    val canOverwrite: Boolean = false,
    val saving: Boolean = false,
)

sealed interface ViewerEvent {
    data class Message(val text: String) : ViewerEvent
    /** Mark the editor clean (after an overwrite). */
    data object Saved : ViewerEvent
    /** A copy was written; show it instead of the original. */
    data class OpenCopy(val uri: Uri) : ViewerEvent
    data object StopEditing : ViewerEvent
    /** A save started from the "unsaved changes" dialog finished; leave the viewer. */
    data object Exit : ViewerEvent
}

class ViewerViewModel(
    application: Application,
    savedStateHandle: SavedStateHandle,
) : AndroidViewModel(application) {

    private val uri: Uri = Uri.parse(savedStateHandle.toRoute<ViewerRoute>().uri)
    private val store = application.libraryStore
    private val reading = application.readingStore
    val nightPages: StateFlow<Boolean> = reading.nightPages
        .stateIn(viewModelScope, SharingStarted.Eagerly, initialValue = false)
    private val saver = DocumentSaver(application)
    private val _state = MutableStateFlow<ViewerState>(ViewerState.Loading)
    val state: StateFlow<ViewerState> = _state.asStateFlow()
    private val _edit = MutableStateFlow(EditState())
    val edit: StateFlow<EditState> = _edit.asStateFlow()
    private val _events = Channel<ViewerEvent>(Channel.BUFFERED)
    val events: Flow<ViewerEvent> = _events.receiveAsFlow()

    private val _makingPdf = MutableStateFlow(false)
    val makingPdf: StateFlow<Boolean> = _makingPdf.asStateFlow()

    private var pendingTarget: SaveTarget? = null
    private var afterSave = AfterSave.Stay

    init {
        viewModelScope.launch {
            val resolver = getApplication<Application>().contentResolver
            val document = withContext(Dispatchers.IO) { runCatching { resolver.describe(uri) }.getOrNull() }
            if (document == null) {
                _state.value = ViewerState.Failed
                // Only the automatic history drops it: favorites and folders are the user's own lists, and the file
                // may come back (SD card, renewed permission).
                store.forgetRecent(uri.toString())
                return@launch
            }
            // Wait for the stored settings, so the first page isn't drawn in the wrong colours.
            reading.nightPages.first()
            _state.value = ViewerState.Ready(document, reading.positionOf(document.readingKey))
            _edit.value = EditState(
                canEdit = EditableFormat.fromExtension(document.extension) != null,
                canOverwrite = withContext(Dispatchers.IO) { saver.canOverwrite(uri) },
            )
            if (resolver.canReopenLater(uri)) {
                store.recordOpened(RecentEntry(uri.toString(), document.displayName, document.sizeBytes, System.currentTimeMillis()))
            }
        }
    }

    fun onPosition(position: String) {
        val ready = state.value as? ViewerState.Ready ?: return
        _state.value = ready.copy(position = position)
        viewModelScope.launch { reading.savePosition(ready.document.readingKey, position) }
    }

    fun toggleNightPages() {
        viewModelScope.launch { reading.setNightPages(!nightPages.value) }
    }

    /** Saves [pages] of the open PDF as a new file and shows it. [label] is what the user typed, for the file name. */
    fun extractPages(label: String, pages: List<Int>) {
        val document = (state.value as? ViewerState.Ready)?.document ?: return
        if (_makingPdf.value) return
        _makingPdf.value = true
        viewModelScope.launch {
            val app = getApplication<Application>()
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val file = PdfTools(app).extract(PdfSource(document.uri, document.displayName), pages)
                    try {
                        val name = "${baseName(document.displayName).take(MAX_BASE_NAME)} (sayfa ${label.take(MAX_LABEL)}).pdf"
                        app.savePdfToDownloads(file, name)
                    } finally {
                        file.delete()
                    }
                }
            }
            _makingPdf.value = false
            result
                .onSuccess { _events.send(ViewerEvent.OpenCopy(it)) }
                .onFailure {
                    Log.e("ViewerViewModel", "Pages not extracted", it)
                    _events.send(ViewerEvent.Message(pdfFailureMessage(it) ?: "Sayfalar ayrılamadı"))
                }
        }
    }

    /** Records where the next editor output should go; the screen then asks the editor for its bytes. */
    fun beginSave(target: SaveTarget, after: AfterSave = AfterSave.Stay): Boolean {
        if (_edit.value.saving) return false
        if (target == SaveTarget.Overwrite && !_edit.value.canOverwrite) return false
        pendingTarget = target
        afterSave = after
        _edit.update { it.copy(saving = true) }
        return true
    }

    fun onDocumentBytes(bytes: ByteArray) {
        val target = pendingTarget ?: return
        val document = (state.value as? ViewerState.Ready)?.document ?: return
        pendingTarget = null
        viewModelScope.launch {
            val outcome = withContext(Dispatchers.IO) {
                when (target) {
                    SaveTarget.Overwrite -> saver.overwrite(document, bytes)
                    SaveTarget.Copy -> saver.saveCopy(document, bytes)
                }
            }
            _edit.update { it.copy(saving = false) }
            when (outcome) {
                is SaveOutcome.Failed -> _events.send(ViewerEvent.Message(failureText(target, outcome.reason)))
                is SaveOutcome.Saved -> onSaved(target, outcome)
            }
        }
    }

    fun onSaveFailed(reason: String) {
        val target = pendingTarget ?: return
        pendingTarget = null
        _edit.update { it.copy(saving = false) }
        viewModelScope.launch { _events.send(ViewerEvent.Message(failureText(target, reason))) }
    }

    private suspend fun onSaved(target: SaveTarget, outcome: SaveOutcome.Saved) {
        when (target) {
            SaveTarget.Overwrite -> {
                _events.send(ViewerEvent.Saved)
                if (afterSave == AfterSave.StopEditing) _events.send(ViewerEvent.StopEditing)
                _events.send(ViewerEvent.Message("Kaydedildi"))
            }
            SaveTarget.Copy -> {
                _events.send(ViewerEvent.Message("Kopya kaydedildi: ${outcome.name}"))
                // The open document stays unsaved; continue on the copy, which opens clean in view mode.
                if (afterSave != AfterSave.Exit) _events.send(ViewerEvent.OpenCopy(outcome.uri))
            }
        }
        if (afterSave == AfterSave.Exit) _events.send(ViewerEvent.Exit)
    }

    private fun failureText(target: SaveTarget, reason: String): String = when {
        reason == "composition-active" -> "Yazım bitmeden kaydedilemedi, tekrar deneyin"
        reason == "permission" -> "Bu dosyaya yazma izni yok; kopya olarak kaydedin"
        target == SaveTarget.Overwrite -> "Kaydedilemedi; dosyanın orijinali korundu"
        else -> "Kopya kaydedilemedi"
    }
}

private const val MAX_BASE_NAME = 150
private const val MAX_LABEL = 40

/** By name and size, not URI: a file opened from a chat gets a new URI every time. */
private val OpenedDocument.readingKey: String get() = "$displayName|$sizeBytes"

/**
 * "Open with" grants are temporary: such URIs stop working once the sending app's grant expires.
 * Only MediaStore URIs (readable with all-files access) and persisted picker grants are worth remembering.
 */
private fun ContentResolver.canReopenLater(uri: Uri): Boolean =
    uri.authority == MediaStore.AUTHORITY ||
        persistedUriPermissions.any { it.uri == uri && it.isReadPermission }
