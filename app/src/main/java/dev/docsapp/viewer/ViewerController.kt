package dev.docsapp.viewer

import android.view.inputmethod.InputMethodManager
import android.webkit.WebView
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.serialization.json.JsonPrimitive

/** The field exists a moment after the page asks. */
private const val KEYBOARD_DELAY_MS = 300L

/** Search progress; [active] is 1-based, 0 when there are no matches. [capped]: there are more than [total]. */
data class FindResult(val active: Int = 0, val total: Int = 0, val busy: Boolean = false, val capped: Boolean = false)

data class OutlineEntry(val title: String, val level: Int)

/** What the open document offers beyond viewing; reported by the page once it is shown. */
data class DocumentFeatures(
    /** The page searches by itself. Otherwise the WebView's own search sees everything there is. */
    val find: Boolean = false,
    val print: Boolean = false,
    val pages: Int = 0,
    val outline: List<OutlineEntry> = emptyList(),
)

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
    var features by mutableStateOf(DocumentFeatures())
        private set
    /** The page shows a password form; there is no document to act on yet. */
    var locked by mutableStateOf(false)
        private set
    var editing by mutableStateOf(false)
        private set
    /** The page can't edit this file, although its format is editable. */
    var viewOnly by mutableStateOf(false)
        private set
    var dirty by mutableStateOf(false)
        private set

    /** Receives editor output and save failures; set by the screen that owns the save flow. */
    var onDocumentBytes: ((ByteArray) -> Unit)? = null
    var onSaveFailed: ((String) -> Unit)? = null
    var onCrashed: (() -> Unit)? = null
    var onPosition: ((String) -> Unit)? = null
    var onResumed: (() -> Unit)? = null
    var onAskPage: (() -> Unit)? = null
    /** The page is laid out for printing (landscape or not), or null when that failed. */
    var onPrintReady: ((Boolean?) -> Unit)? = null

    /** The WebView's renderer died, usually out of memory; its page and any edits are gone. */
    internal fun onRendererGone() {
        editing = false
        dirty = false
        features = DocumentFeatures()
        locked = false
        onSaveFailed?.invoke("renderer-gone")
        onCrashed?.invoke()
    }

    fun zoomIn() = zoom(step = 1)
    fun zoomOut() = zoom(step = -1)

    /** Every renderer zooms its own scroller and registers window.__docsappZoom (web/src/zoom). */
    private fun zoom(step: Int) {
        webView?.evaluateJavascript("window.__docsappZoom && window.__docsappZoom.step($step)", null)
    }

    /** Switches the open document's colours when the system theme changes; nothing is reloaded. */
    internal fun applyTheme(dark: Boolean) {
        val theme = if (dark) "dark" else "light"
        webView?.evaluateJavascript("document.documentElement.dataset.theme = '$theme'", null)
    }

    /** Shows document pages light on dark. */
    internal fun applyNight(night: Boolean) {
        val change = if (night) "dataset.night = '1'" else "removeAttribute('data-night')"
        webView?.evaluateJavascript("document.documentElement.$change", null)
    }

    /** The page's own search also covers rows, pages and slides that aren't drawn yet. */
    fun find(query: String) {
        when {
            query.isBlank() -> clearFind()
            features.find -> reader("find(${JsonPrimitive(query)})")
            else -> webView?.findAllAsync(query)
        }
    }

    fun findNext(forward: Boolean) {
        if (features.find) reader("findStep(${if (forward) 1 else -1})") else webView?.findNext(forward)
    }

    fun clearFind() {
        if (features.find) reader("clearFind()") else webView?.clearMatches()
        findResult = FindResult()
    }

    fun goToPage(page: Int) = reader("goToPage($page)")
    fun goToStart() = reader("goToStart()")
    fun openOutline(index: Int) = reader("openOutline($index)")

    /** Asks the page to lay out everything for paper; [onPrintReady] follows. */
    fun preparePrint() = reader("preparePrint()")
    fun finishPrint() {
        webView?.setBackgroundColor(screenBackground)
        reader("finishPrint()")
    }

    /** Colour behind the page on screen; printing replaces it for a while. */
    internal var screenBackground: Int = 0
        set(value) {
            field = value
            webView?.setBackgroundColor(value)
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
            HostMessage.ViewOnly -> viewOnly = true
            is HostMessage.Features -> {
                features = message.features
                locked = false
            }
            HostMessage.AskPassword -> {
                locked = true
                showKeyboard()
            }
            is HostMessage.Find -> findResult = message.result
            is HostMessage.Position -> onPosition?.invoke(message.value)
            HostMessage.Resumed -> onResumed?.invoke()
            HostMessage.AskPage -> onAskPage?.invoke()
            is HostMessage.PrintReady -> onPrintReady?.invoke(message.landscape)
            HostMessage.PrintFailed -> onPrintReady?.invoke(null)
            is HostMessage.SaveFailed -> onSaveFailed?.invoke(message.reason)
            is HostMessage.Document -> onDocumentBytes?.invoke(message.bytes)
        }
    }

    /** The form focuses its field, but the keyboard only opens for the view that has Android's focus. */
    private fun showKeyboard() {
        val view = webView ?: return
        view.requestFocus()
        view.postDelayed({
            view.context.getSystemService(InputMethodManager::class.java).showSoftInput(view, InputMethodManager.SHOW_IMPLICIT)
        }, KEYBOARD_DELAY_MS)
    }

    private fun reader(expression: String) {
        webView?.evaluateJavascript("window.__docsappReader && window.__docsappReader.$expression", null)
    }

    private fun call(expression: String) {
        webView?.evaluateJavascript("window.__docsapp && window.__docsapp.$expression", null)
    }
}
