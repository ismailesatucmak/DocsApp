package dev.docsapp.viewer

import android.content.ContentResolver
import android.net.Uri
import android.util.Log
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.FileNotFoundException

/**
 * Streams the opened document to the viewer bundle at `/doc/current`.
 * Bytes flow straight from the ContentResolver; nothing is copied into memory or across the JS bridge.
 */
class DocumentPathHandler(
    private val resolver: ContentResolver,
    private val uri: Uri,
    private val mimeType: String?,
) : WebViewAssetLoader.PathHandler {

    override fun handle(path: String): WebResourceResponse? {
        if (path != CURRENT_PATH) return null
        return try {
            val stream = resolver.openInputStream(uri) ?: return notFound()
            WebResourceResponse(
                mimeType ?: "application/octet-stream",
                null,
                200,
                "OK",
                mapOf("Cache-Control" to "no-store"),
                stream,
            )
        } catch (e: FileNotFoundException) {
            Log.w(TAG, "Document not found: $uri", e)
            notFound()
        } catch (e: SecurityException) {
            Log.w(TAG, "No permission to read: $uri", e)
            notFound()
        }
    }

    private fun notFound() = WebResourceResponse(
        "text/plain",
        "utf-8",
        404,
        "Not Found",
        emptyMap(),
        ByteArrayInputStream(ByteArray(0)),
    )

    companion object {
        const val PREFIX = "/doc/"
        private const val CURRENT_PATH = "current"
        private const val TAG = "DocumentPathHandler"
    }
}
