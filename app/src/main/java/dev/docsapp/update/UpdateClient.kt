package dev.docsapp.update

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

private const val REPOSITORY = "ismailesatucmak/DocsApp"
private const val LATEST_URL = "https://api.github.com/repos/$REPOSITORY/releases/latest"
private const val DOWNLOAD_PREFIX = "https://github.com/$REPOSITORY/releases/download/"
private const val TIMEOUT_MS = 20_000
private const val BUFFER_BYTES = 64 * 1024
private const val MAX_ANSWER_CHARS = 1_000_000

/** The downloaded file is not the one the release describes. */
class DamagedDownloadException(message: String) : IOException(message)

/** The only code in the app that uses the network. It sends nothing but the request itself. */
class UpdateClient {

    /** The newest published release, or null when there is none to install. */
    suspend fun latest(): Release? = withContext(Dispatchers.IO) {
        val connection = open(LATEST_URL).apply { setRequestProperty("Accept", "application/vnd.github+json") }
        try {
            when (val status = connection.responseCode) {
                HttpURLConnection.HTTP_OK -> parseRelease(connection.readText(), DOWNLOAD_PREFIX)
                // The repository has no release yet.
                HttpURLConnection.HTTP_NOT_FOUND -> null
                else -> throw IOException("GitHub answered $status")
            }
        } finally {
            connection.disconnect()
        }
    }

    /** Writes the APK to [target]; [onProgress] gets whole percents. */
    suspend fun download(release: Release, target: File, onProgress: (Int) -> Unit) = withContext(Dispatchers.IO) {
        val connection = open(release.apkUrl)
        try {
            if (connection.responseCode != HttpURLConnection.HTTP_OK) throw IOException("Download answered ${connection.responseCode}")
            val digest = MessageDigest.getInstance("SHA-256")
            var received = 0L
            var shown = -1
            connection.inputStream.use { input ->
                target.outputStream().use { output ->
                    val buffer = ByteArray(BUFFER_BYTES)
                    while (true) {
                        val count = input.read(buffer)
                        ensureActive()
                        if (count < 0) break
                        received += count
                        if (received > release.sizeBytes) throw DamagedDownloadException("More than ${release.sizeBytes} bytes")
                        output.write(buffer, 0, count)
                        digest.update(buffer, 0, count)
                        val percent = (received * 100 / release.sizeBytes).toInt()
                        if (percent != shown) onProgress(percent.also { shown = it })
                    }
                }
            }
            if (received != release.sizeBytes) throw DamagedDownloadException("$received of ${release.sizeBytes} bytes")
            val actual = digest.digest().joinToString("") { "%02x".format(it) }
            if (release.sha256 != null && actual != release.sha256) throw DamagedDownloadException("SHA-256 differs")
        } finally {
            connection.disconnect()
        }
    }

    private fun open(url: String): HttpURLConnection = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = TIMEOUT_MS
        readTimeout = TIMEOUT_MS
        useCaches = false
        setRequestProperty("User-Agent", "DocsApp")
    }

    private fun HttpURLConnection.readText(): String = inputStream.bufferedReader().use { reader ->
        val text = StringBuilder()
        val buffer = CharArray(BUFFER_BYTES)
        while (true) {
            val count = reader.read(buffer)
            if (count < 0) break
            text.append(buffer, 0, count)
            if (text.length > MAX_ANSWER_CHARS) throw IOException("Answer too long")
        }
        text.toString()
    }
}
