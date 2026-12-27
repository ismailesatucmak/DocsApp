package dev.docsapp.viewer

import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.util.Log
import dev.docsapp.document.FileFamily
import dev.docsapp.document.OpenedDocument
import java.io.IOException
import kotlin.concurrent.thread

private const val TAG = "DocumentPrinter"

/** PDF files are handed to the print system unchanged; everything else is printed from the laid-out page. */
fun printsFromFile(document: OpenedDocument): Boolean = document.family == FileFamily.Pdf

/** Opens Android's print screen, which also saves as PDF. Needs an activity context. */
fun Context.printPdfFile(document: OpenedDocument) =
    startPrint(document.displayName, landscape = false, PdfFileAdapter(applicationContext, document))

fun Context.printPage(document: OpenedDocument, controller: ViewerController, landscape: Boolean) {
    val webView = controller.webView ?: return
    val name = document.displayName.substringBeforeLast('.')
    // The view's own background shows in the page margins.
    webView.setBackgroundColor(Color.WHITE)
    startPrint(name, landscape, FinishingAdapter(webView.createPrintDocumentAdapter(name), controller::finishPrint))
}

private fun Context.startPrint(name: String, landscape: Boolean, adapter: PrintDocumentAdapter) {
    val a4 = PrintAttributes.MediaSize.ISO_A4
    val attributes = PrintAttributes.Builder().setMediaSize(if (landscape) a4.asLandscape() else a4.asPortrait()).build()
    getSystemService(PrintManager::class.java).print(name, adapter, attributes)
}

/** Passes everything on and tells when the print screen is gone, so the page can return to its normal layout. */
private class FinishingAdapter(
    private val inner: PrintDocumentAdapter,
    private val onFinished: () -> Unit,
) : PrintDocumentAdapter() {
    override fun onStart() = inner.onStart()

    override fun onLayout(old: PrintAttributes?, new: PrintAttributes?, signal: CancellationSignal?, callback: LayoutResultCallback?, extras: Bundle?) =
        inner.onLayout(old, new, signal, callback, extras)

    override fun onWrite(pages: Array<out PageRange>?, target: ParcelFileDescriptor?, signal: CancellationSignal?, callback: WriteResultCallback?) =
        inner.onWrite(pages, target, signal, callback)

    override fun onFinish() {
        inner.onFinish()
        onFinished()
    }
}

private class PdfFileAdapter(private val context: Context, private val document: OpenedDocument) : PrintDocumentAdapter() {
    override fun onLayout(old: PrintAttributes?, new: PrintAttributes?, signal: CancellationSignal?, callback: LayoutResultCallback, extras: Bundle?) {
        if (signal?.isCanceled == true) return callback.onLayoutCancelled()
        val info = PrintDocumentInfo.Builder(document.displayName)
            .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
            .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
            .build()
        callback.onLayoutFinished(info, false)
    }

    override fun onWrite(pages: Array<out PageRange>?, target: ParcelFileDescriptor, signal: CancellationSignal?, callback: WriteResultCallback) {
        // Called on the main thread; a large file takes a while to copy.
        thread(name = "print-copy") {
            try {
                context.contentResolver.openInputStream(document.uri)?.use { input ->
                    ParcelFileDescriptor.AutoCloseOutputStream(target).use { input.copyTo(it) }
                } ?: throw IOException("No content")
                callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
            } catch (e: IOException) {
                Log.w(TAG, "Could not copy the PDF for printing", e)
                callback.onWriteFailed(null)
            } catch (e: SecurityException) {
                Log.w(TAG, "No permission to read the PDF for printing", e)
                callback.onWriteFailed(null)
            }
        }
    }
}
