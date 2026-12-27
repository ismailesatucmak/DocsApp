package dev.docsapp.viewer

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import dev.docsapp.document.OpenedDocument
import dev.docsapp.ui.openExternalLink
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection.HTTP_FORBIDDEN

private const val ASSET_HOST = "appassets.androidplatform.net"
private const val ASSET_ORIGIN = "https://$ASSET_HOST"
private const val VIEWER_ENTRY = "$ASSET_ORIGIN/assets/viewer/index.html"
private const val CONSOLE_TAG = "ViewerConsole"

private fun Context.isDebuggable(): Boolean = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0

/** How the document is first shown. [position] is where it was left, as the page described it. */
data class ViewerStart(val darkTheme: Boolean, val nightPages: Boolean, val position: String?)

internal fun viewerUrl(document: OpenedDocument, start: ViewerStart, debug: Boolean, binaryBridge: Boolean): String =
    Uri.parse(VIEWER_ENTRY).buildUpon()
        .appendQueryParameter("type", document.extension)
        .appendQueryParameter("name", document.displayName)
        .appendQueryParameter("theme", if (start.darkTheme) "dark" else "light")
        .apply { if (start.nightPages) appendQueryParameter("night", "1") }
        .apply { if (!start.position.isNullOrEmpty()) appendQueryParameter("pos", start.position) }
        .apply { if (debug) appendQueryParameter("debug", "1") }
        .apply { if (binaryBridge) appendQueryParameter("binary", "1") }
        .build()
        .toString()

/** The app may use the network for updates, a document never may: whatever isn't in the app gets this answer. */
private fun blockedResponse() =
    WebResourceResponse("text/plain", "utf-8", HTTP_FORBIDDEN, "Blocked", emptyMap(), ByteArrayInputStream(ByteArray(0)))

/** Hosts the bundled offline viewer. Only the app's own asset origin is reachable; no network access. */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun DocumentWebView(
    document: OpenedDocument,
    start: ViewerStart,
    backgroundColor: Color,
    controller: ViewerController,
    modifier: Modifier = Modifier,
) {
    val appContext = LocalContext.current.applicationContext
    val bytes = remember(document.uri) { DocumentBytes(appContext.contentResolver, document.uri, appContext.cacheDir) }
    AndroidView(
        modifier = modifier,
        factory = { context ->
            val assetLoader = WebViewAssetLoader.Builder()
                .setDomain(ASSET_HOST)
                .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
                .addPathHandler(
                    DocumentPathHandler.PREFIX,
                    DocumentPathHandler(context.contentResolver, document.uri, document.mimeType, bytes),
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
                    // The viewer zooms the document inside its own scroller. Page zoom on top of that would need a
                    // second finger to move around, because one finger only reaches the inner scroller.
                    setSupportZoom(false)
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
                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse =
                        assetLoader.shouldInterceptRequest(request.url) ?: blockedResponse()

                    // Without this Android kills the whole app when a huge document exhausts the renderer's memory.
                    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                        Log.e(CONSOLE_TAG, "Renderer gone, crashed=${detail.didCrash()}")
                        controller.onRendererGone()
                        return true
                    }

                    // Links inside documents must not navigate the viewer away; a tapped web link opens elsewhere.
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                        if (request.hasGesture()) view.context.openExternalLink(request.url)
                        return true
                    }
                }
                // The bridge must exist before the page loads so the viewer sees `docsappBridge` on start.
                val bridge = installHostBridge(this, ASSET_ORIGIN, controller::onHostMessage)
                controller.webView = this
                loadUrl(viewerUrl(document, start, debug = context.isDebuggable(), binaryBridge = bridge.binary))
            }
        },
        update = {
            controller.screenBackground = backgroundColor.toArgb()
            controller.applyTheme(start.darkTheme)
            controller.applyNight(start.nightPages)
        },
        onRelease = { webView ->
            controller.webView = null
            webView.stopLoading()
            webView.destroy()
            bytes.close()
        },
    )
}
