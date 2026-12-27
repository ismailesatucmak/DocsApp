package dev.docsapp.viewer

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.util.Log
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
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
                PICTURE_PATH -> pictureAsJpeg()?.let { ok("image/jpeg", it.inputStream()) } ?: notFound()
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

    /** iPhone photos (HEIC) can't be shown by WebView, but Android itself reads them. */
    private fun pictureAsJpeg(): ByteArray? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return null
        val bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val longest = maxOf(info.size.width, info.size.height)
            if (longest > MAX_PICTURE_SIDE) decoder.setTargetSampleSize((longest + MAX_PICTURE_SIDE - 1) / MAX_PICTURE_SIDE)
        }
        return ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, it) }.toByteArray()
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
        private const val PICTURE_PATH = "picture"
        private const val MAX_PICTURE_SIDE = 6000
        private const val JPEG_QUALITY = 92
        private const val BINARY = "application/octet-stream"
        private const val TAG = "DocumentPathHandler"
    }
}
