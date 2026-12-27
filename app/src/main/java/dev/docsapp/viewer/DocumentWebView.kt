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

private const val ASSET_HOST = "appassets.androidplatform.net"
private const val ASSET_ORIGIN = "https://$ASSET_HOST"
private const val VIEWER_ENTRY = "$ASSET_ORIGIN/assets/viewer/index.html"
private const val CONSOLE_TAG = "ViewerConsole"

private fun Context.isDebuggable(): Boolean = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0

internal fun viewerUrl(document: OpenedDocument, darkTheme: Boolean, debug: Boolean, binaryBridge: Boolean): String =
    Uri.parse(VIEWER_ENTRY).buildUpon()
        .appendQueryParameter("type", document.extension)
        .appendQueryParameter("name", document.displayName)
        .appendQueryParameter("theme", if (darkTheme) "dark" else "light")
        .apply { if (debug) appendQueryParameter("debug", "1") }
        .apply { if (binaryBridge) appendQueryParameter("binary", "1") }
        .build()
        .toString()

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
                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                        assetLoader.shouldInterceptRequest(request.url)

                    // Without this Android kills the whole app when a huge document exhausts the renderer's memory.
                    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                        Log.e(CONSOLE_TAG, "Renderer gone, crashed=${detail.didCrash()}")
                        controller.onRendererGone()
                        return true
                    }

                    // Links inside documents must not navigate the viewer away.
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true
                }
                // The bridge must exist before the page loads so the viewer sees `docsappBridge` on start.
                val bridge = installHostBridge(this, ASSET_ORIGIN, controller::onHostMessage)
                controller.webView = this
                loadUrl(viewerUrl(document, darkTheme, debug = context.isDebuggable(), binaryBridge = bridge.binary))
            }
        },
        update = { webView ->
            webView.setBackgroundColor(backgroundColor.toArgb())
            controller.applyTheme(darkTheme)
        },
        onRelease = { webView ->
            controller.webView = null
            webView.stopLoading()
            webView.destroy()
            bytes.close()
        },
    )
}
