package dev.docsapp.viewer

import android.content.ContentResolver
import android.net.Uri
import android.util.Log
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream

/**
 * Serves the opened document to the viewer bundle: the whole file as a stream at `/doc/current`, its size at
 * `/doc/size`, and single pieces at `/doc/range/<start>/<end>`. Nothing crosses the JS bridge.
 */
class DocumentPathHandler(
    private val resolver: ContentResolver,
    private val uri: Uri,
    private val mimeType: String?,
    private val bytes: DocumentBytes,
) : WebViewAssetLoader.PathHandler {

    override fun handle(path: String): WebResourceResponse? {
        return try {
            when (path) {
                CURRENT_PATH -> resolver.openInputStream(uri)?.let { ok(mimeType ?: BINARY, it) } ?: notFound()
                SIZE_PATH -> ok("text/plain", bytes.size.toString().byteInputStream())
                else -> {
                    val (start, end) = parseRangePath(path) ?: return null
                    ok(BINARY, bytes.read(start, end).inputStream())
                }
            }
        } catch (e: IOException) {
            Log.w(TAG, "Document not readable: $uri", e)
            notFound()
        } catch (e: SecurityException) {
            Log.w(TAG, "No permission to read: $uri", e)
            notFound()
        }
    }

    private fun ok(type: String, body: InputStream) =
        WebResourceResponse(type, null, 200, "OK", mapOf("Cache-Control" to "no-store"), body)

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
        private const val SIZE_PATH = "size"
        private const val BINARY = "application/octet-stream"
        private const val TAG = "DocumentPathHandler"
    }
}
