package dev.docsapp.viewer

import android.webkit.WebView
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** Find-in-page progress; [active] is 1-based, 0 when there are no matches. */
data class FindResult(val active: Int = 0, val total: Int = 0)

/**
 * Lets Compose controls drive the WebView (zoom, find, editing) without holding the view in composition state.
 * Editing state is reported back by the web editor through [onHostMessage].
 */
class ViewerController {
    internal var webView: WebView? = null
        set(value) {
            field = value
            value?.setFindListener { activeOrdinal, matches, _ ->
                findResult = FindResult(active = if (matches == 0) 0 else activeOrdinal + 1, total = matches)
            }
        }

    var findResult by mutableStateOf(FindResult())
        private set
    var editing by mutableStateOf(false)
        private set
    var dirty by mutableStateOf(false)
        private set

    /** Receives editor output and save failures; set by the screen that owns the save flow. */
    var onDocumentBytes: ((ByteArray) -> Unit)? = null
    var onSaveFailed: ((String) -> Unit)? = null

    fun zoomIn() = zoom(step = 1) { it.zoomIn() }
    fun zoomOut() = zoom(step = -1) { it.zoomOut() }

    /**
     * Sheets and converted documents zoom their own scroller (window.__docsappZoom); everything else uses the
     * WebView's page zoom.
     */
    private fun zoom(step: Int, pageZoom: (WebView) -> Unit) {
        val view = webView ?: return
        view.evaluateJavascript(
            "(function(){var z=window.__docsappZoom;if(!z)return false;z.step($step);return true})()",
        ) { handled -> if (handled != "true") pageZoom(view) }
    }

    /** Searches the rendered DOM text (DOCX, sheets, slides, text). PDF pages are canvases and have no DOM text. */
    fun find(query: String) {
        if (query.isBlank()) clearFind() else webView?.findAllAsync(query)
    }

    fun findNext(forward: Boolean) = webView?.findNext(forward)

    fun clearFind() {
        webView?.clearMatches()
        findResult = FindResult()
    }

    fun requestEditing(on: Boolean) = call("setEditing($on)")

    /** Asks the editor to serialize; the bytes arrive later as [HostMessage.Document]. */
    fun requestSave() = call("requestSave()")

    fun markSaved() {
        call("markSaved()")
        dirty = false
    }

    internal fun onHostMessage(message: HostMessage) {
        when (message) {
            is HostMessage.Editing -> editing = message.editing
            is HostMessage.Dirty -> dirty = message.dirty
            is HostMessage.SaveFailed -> onSaveFailed?.invoke(message.reason)
            is HostMessage.Document -> onDocumentBytes?.invoke(message.bytes)
        }
    }

    private fun call(expression: String) {
        webView?.evaluateJavascript("window.__docsapp && window.__docsapp.$expression", null)
    }
}
