package dev.docsapp.viewer

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import dev.docsapp.document.OpenedDocument
import dev.docsapp.document.describe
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
    private val _state = MutableStateFlow<ViewerState>(ViewerState.Loading)
    val state: StateFlow<ViewerState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            val resolver = getApplication<Application>().contentResolver
            val document = withContext(Dispatchers.IO) { runCatching { resolver.describe(uri) }.getOrNull() }
            _state.value = document?.let { ViewerState.Ready(it) } ?: ViewerState.Failed
        }
    }
}
