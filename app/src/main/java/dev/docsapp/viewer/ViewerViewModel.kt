package dev.docsapp.viewer

import android.app.Application
import android.content.ContentResolver
import android.net.Uri
import android.provider.MediaStore
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import dev.docsapp.document.OpenedDocument
import dev.docsapp.document.describe
import dev.docsapp.library.RecentEntry
import dev.docsapp.libraryStore
import dev.docsapp.navigation.ViewerRoute
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface ViewerState {
    data object Loading : ViewerState
    data class Ready(val document: OpenedDocument) : ViewerState
    data object Failed : ViewerState
}

class ViewerViewModel(
    application: Application,
    savedStateHandle: SavedStateHandle,
) : AndroidViewModel(application) {

    private val uri: Uri = Uri.parse(savedStateHandle.toRoute<ViewerRoute>().uri)
    private val store = application.libraryStore
    private val _state = MutableStateFlow<ViewerState>(ViewerState.Loading)
    val state: StateFlow<ViewerState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            val resolver = getApplication<Application>().contentResolver
            val document = withContext(Dispatchers.IO) { runCatching { resolver.describe(uri) }.getOrNull() }
            if (document == null) {
                _state.value = ViewerState.Failed
                // A recent/favorite that can no longer be read would fail forever; drop it.
                store.forget(uri.toString())
                return@launch
            }
            _state.value = ViewerState.Ready(document)
            if (resolver.canReopenLater(uri)) {
                store.recordOpened(RecentEntry(uri.toString(), document.displayName, document.sizeBytes, System.currentTimeMillis()))
            }
        }
    }
}

/**
 * "Open with" grants are temporary: such URIs stop working once the sending app's grant expires.
 * Only MediaStore URIs (readable with all-files access) and persisted picker grants are worth remembering.
 */
private fun ContentResolver.canReopenLater(uri: Uri): Boolean =
    uri.authority == MediaStore.AUTHORITY ||
        persistedUriPermissions.any { it.uri == uri && it.isReadPermission }
