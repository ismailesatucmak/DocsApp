package dev.docsapp.pdf

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.multipdf.PDFMergerUtility
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import com.tom_roush.pdfbox.pdmodel.graphics.image.JPEGFactory
import com.tom_roush.pdfbox.pdmodel.interactive.annotation.PDAnnotationLink
import java.io.File
import java.io.IOException
import kotlin.math.max
import kotlin.math.min

/** A step the user can understand and act on; [message] is shown as it is. */
class PdfToolException(message: String, cause: Throwable? = null) : IOException(message, cause)

/** What to tell the user when making a PDF failed; null when there is nothing specific to say. */
fun pdfFailureMessage(error: Throwable): String? = generateSequence(error) { it.cause }.firstNotNullOfOrNull {
    when {
        it is PdfToolException -> it.message
        it is OutOfMemoryError -> "Telefonun belleği bu dosyalara yetmedi"
        it.message?.contains("ENOSPC") == true -> "Telefonda yeterli boş alan yok"
        else -> null
    }
}

/** One input file and the name to use for it in messages. */
data class PdfSource(val uri: Uri, val name: String)

/**
 * Makes new PDFs from existing files; the originals are only read. Everything goes through temporary files, so size is
 * limited by free storage, not memory. All methods block; call them off the main thread and delete the returned file.
 */
class PdfTools(private val context: Context) {

    init {
        PDFBoxResourceLoader.init(context)
    }

    fun merge(sources: List<PdfSource>): File = newOutput { output ->
        PDDocument(onDisk()).use { result ->
            val merger = PDFMergerUtility()
            // One input at a time: a copy of every file at once could fill the phone.
            sources.forEach { source ->
                withInput(source) { file -> open(file, source.name).use { merger.appendDocument(result, it) } }
            }
            result.save(output)
        }
    }

    /** Copies [pages] (from 1) in the given order. */
    fun extract(source: PdfSource, pages: List<Int>): File = withInput(source) { file ->
        open(file, source.name).use { original ->
            newOutput { output ->
                PDDocument(onDisk()).use { result ->
                    pages.forEach { number ->
                        val page = result.importPage(original.getPage(number - 1))
                        dropInnerLinks(page)
                    }
                    result.save(output)
                }
            }
        }
    }

    fun fromImages(images: List<PdfSource>): File = newOutput { output ->
        PDDocument(onDisk()).use { result ->
            images.forEach { image -> addImagePage(result, image) }
            result.save(output)
        }
    }

    /** Links between pages still point into the original and would drag all of its pages into the new file. */
    private fun dropInnerLinks(page: PDPage) {
        page.annotations = page.annotations.filterNot { it is PDAnnotationLink && !it.isWebLink() }.onEach { it.page = page }
    }

    private fun PDAnnotationLink.isWebLink(): Boolean =
        runCatching { action?.subType == "URI" }.getOrDefault(false)

    private fun addImagePage(document: PDDocument, source: PdfSource) {
        val bitmap = readBitmap(source)
        try {
            val landscape = bitmap.width > bitmap.height
            val sheet = if (landscape) PDRectangle(PDRectangle.A4.height, PDRectangle.A4.width) else PDRectangle.A4
            val page = PDPage(sheet).also(document::addPage)
            val picture = JPEGFactory.createFromImage(document, bitmap, JPEG_QUALITY)
            val scale = min((sheet.width - 2 * MARGIN) / bitmap.width, (sheet.height - 2 * MARGIN) / bitmap.height)
            val width = bitmap.width * scale
            val height = bitmap.height * scale
            PDPageContentStream(document, page).use {
                it.drawImage(picture, (sheet.width - width) / 2, (sheet.height - height) / 2, width, height)
            }
        } finally {
            bitmap.recycle()
        }
    }

    /** Upright and at most [MAX_IMAGE_SIDE] pixels long: enough for print, small enough for memory. */
    private fun readBitmap(source: PdfSource): Bitmap {
        val unreadable = { PdfToolException("\"${source.name}\" resim olarak okunamadı") }
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(source.uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        val longest = max(bounds.outWidth, bounds.outHeight)
        if (longest <= 0) throw unreadable()
        val options = BitmapFactory.Options().apply {
            inSampleSize = generateSequence(1) { it * 2 }.first { longest / (it * 2) < MAX_IMAGE_SIDE }
        }
        val decoded = resolver.openInputStream(source.uri)?.use { BitmapFactory.decodeStream(it, null, options) } ?: throw unreadable()
        val turned = turnUpright(decoded, source.uri)
        if (!turned.hasAlpha()) return turned
        // JPEG has no transparency; without a white sheet underneath it would turn black.
        val opaque = Bitmap.createBitmap(turned.width, turned.height, Bitmap.Config.ARGB_8888)
        android.graphics.Canvas(opaque).apply {
            drawColor(android.graphics.Color.WHITE)
            drawBitmap(turned, 0f, 0f, null)
        }
        turned.recycle()
        return opaque
    }

    private fun turnUpright(bitmap: Bitmap, uri: Uri): Bitmap {
        val orientation = runCatching {
            context.contentResolver.openInputStream(uri)?.use {
                ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            }
        }.getOrNull()
        val degrees = when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90f
            ExifInterface.ORIENTATION_ROTATE_180 -> 180f
            ExifInterface.ORIENTATION_ROTATE_270 -> 270f
            else -> return bitmap
        }
        val turned = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, Matrix().apply { postRotate(degrees) }, true)
        if (turned != bitmap) bitmap.recycle()
        return turned
    }

    private fun onDisk() = MemoryUsageSetting.setupTempFileOnly().setTempDir(context.cacheDir)

    private fun open(file: File, name: String): PDDocument = try {
        PDDocument.load(file, onDisk())
    } catch (e: InvalidPasswordException) {
        throw PdfToolException("\"$name\" parola korumalı; önce parolasını kaldırman gerekir", e)
    } catch (e: IOException) {
        if (e.message?.contains("ENOSPC") == true) throw e
        throw PdfToolException("\"$name\" okunamadı; dosya bozuk olabilir", e)
    }

    /** PDFBox needs a real file; the input may come from any app. */
    private fun <T> withInput(source: PdfSource, block: (File) -> T): T {
        val file = File.createTempFile("pdf-in-", ".pdf", context.cacheDir)
        try {
            context.contentResolver.openInputStream(source.uri)?.use { input -> file.outputStream().use { input.copyTo(it) } }
                ?: throw PdfToolException("\"${source.name}\" okunamadı")
            return block(file)
        } finally {
            file.delete()
        }
    }

    private fun newOutput(write: (File) -> Unit): File {
        val output = File.createTempFile("pdf-out-", ".pdf", context.cacheDir)
        try {
            write(output)
            return output
        } catch (e: Throwable) {
            output.delete()
            throw e
        }
    }

    private companion object {
        const val MAX_IMAGE_SIDE = 3000
        const val JPEG_QUALITY = 0.9f
        /** 10 mm in points. */
        const val MARGIN = 28f
    }
}
