package dev.docsapp.viewer

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import dev.docsapp.document.OpenedDocument

private const val ASSET_HOST = "appassets.androidplatform.net"
private const val VIEWER_ENTRY = "https://$ASSET_HOST/assets/viewer/index.html"
private const val CONSOLE_TAG = "ViewerConsole"

private fun Context.isDebuggable(): Boolean = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0

internal fun viewerUrl(document: OpenedDocument, darkTheme: Boolean, debug: Boolean): String =
    Uri.parse(VIEWER_ENTRY).buildUpon()
        .appendQueryParameter("type", document.extension)
        .appendQueryParameter("name", document.displayName)
        .appendQueryParameter("theme", if (darkTheme) "dark" else "light")
        .apply { if (debug) appendQueryParameter("debug", "1") }
        .build()
        .toString()

/** Find-in-page progress; [active] is 1-based, 0 when there are no matches. */
data class FindResult(val active: Int = 0, val total: Int = 0)

/** Lets Compose controls drive the WebView (zoom, find) without holding the view in composition state. */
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

    fun zoomIn(): Boolean = webView?.zoomIn() ?: false
    fun zoomOut(): Boolean = webView?.zoomOut() ?: false

    /** Searches the rendered DOM text (DOCX, sheets, slides, text). PDF pages are canvases and have no DOM text. */
    fun find(query: String) {
        if (query.isBlank()) clearFind() else webView?.findAllAsync(query)
    }

    fun findNext(forward: Boolean) = webView?.findNext(forward)

    fun clearFind() {
        webView?.clearMatches()
        findResult = FindResult()
    }
}

/** Hosts the bundled offline viewer. Only the app's own asset origin is reachable; no network access. */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun DocumentWebView(
    document: OpenedDocument,
    darkTheme: Boolean,
    backgroundColor: Color,
    controller: ViewerController,
    modifier: Modifier = Modifier,
) {
    AndroidView(
        modifier = modifier,
        factory = { context ->
            val assetLoader = WebViewAssetLoader.Builder()
                .setDomain(ASSET_HOST)
                .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
                .addPathHandler(
                    DocumentPathHandler.PREFIX,
                    DocumentPathHandler(context.contentResolver, document.uri, document.mimeType),
                )
                .build()

            WebView(context).apply {
                // AndroidView defaults to WRAP_CONTENT, which makes WebView size its viewport from the content:
                // html/body resolve to 0px tall and every height:100% scroll container collapses.
                layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                setBackgroundColor(backgroundColor.toArgb())
                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    allowFileAccess = false
                    allowContentAccess = false
                    // Documents are laid out at print size and scaled down to fit the screen; WebView's default
                    // 8px minimum would inflate the scaled text and break the measured line layout.
                    minimumFontSize = 1
                    minimumLogicalFontSize = 1
                    textZoom = 100
                    setSupportZoom(true)
                    builtInZoomControls = true
                    displayZoomControls = false
                }
                if (context.isDebuggable()) {
                    WebView.setWebContentsDebuggingEnabled(true)
                    webChromeClient = object : WebChromeClient() {
                        override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                            Log.d(CONSOLE_TAG, "${message.messageLevel()} ${message.message()} @${message.sourceId()}:${message.lineNumber()}")
                            return true
                        }
                    }
                }
                webViewClient = object : WebViewClientCompat() {
                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                        assetLoader.shouldInterceptRequest(request.url)

                    // Links inside documents must not navigate the viewer away.
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true
                }
                loadUrl(viewerUrl(document, darkTheme, debug = context.isDebuggable()))
                controller.webView = this
            }
        },
        onRelease = { webView ->
            controller.webView = null
            webView.stopLoading()
            webView.destroy()
        },
    )
}
