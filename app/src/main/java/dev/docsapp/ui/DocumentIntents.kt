package dev.docsapp.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import dev.docsapp.R

private fun Context.mimeOf(uri: Uri, fallback: String): String =
    runCatching { contentResolver.getType(uri) }.getOrNull() ?: fallback

fun Context.shareDocument(uri: Uri, mimeType: String? = null) {
    val send = Intent(Intent.ACTION_SEND)
        .setType(mimeType ?: mimeOf(uri, "application/octet-stream"))
        .putExtra(Intent.EXTRA_STREAM, uri)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    startChooserSafely(Intent.createChooser(send, getString(R.string.action_share)))
}

fun Context.openWithOtherApp(uri: Uri, mimeType: String? = null) {
    val view = Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, mimeType ?: mimeOf(uri, "*/*"))
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    startChooserSafely(Intent.createChooser(view, getString(R.string.action_open_with)))
}

private val LINK_SCHEMES = setOf("http", "https", "mailto", "tel")

/** Opens a link from inside a document. Other schemes could start arbitrary apps, so they are ignored. */
fun Context.openExternalLink(uri: Uri) {
    if (uri.scheme?.lowercase() !in LINK_SCHEMES) return
    startChooserSafely(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

private fun Context.startChooserSafely(intent: Intent) {
    try {
        startActivity(intent)
    } catch (e: ActivityNotFoundException) {
        Toast.makeText(this, R.string.no_app_found, Toast.LENGTH_SHORT).show()
    }
}
