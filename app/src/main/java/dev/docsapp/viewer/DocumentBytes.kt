package dev.docsapp.viewer

import android.content.ContentResolver
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import java.io.Closeable
import java.io.File
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.nio.ByteBuffer
import java.nio.channels.FileChannel

/**
 * Random access to an opened document, so a PDF of any size is read piece by piece instead of being loaded whole.
 * Thread-safe: the WebView asks for several ranges at once.
 */
class DocumentBytes(
    private val resolver: ContentResolver,
    private val uri: Uri,
    private val cacheDir: File,
) : Closeable {

    private var stream: FileInputStream? = null
    private var closed = false

    val size: Long get() = channel().size()

    /** Bytes from [start] up to [end] (exclusive), shorter at the end of the file. */
    fun read(start: Long, end: Long): ByteArray {
        val channel = channel()
        val range = clampRange(start, end, channel.size())
        val buffer = ByteBuffer.allocate(range.length)
        while (buffer.hasRemaining()) {
            // Positional reads don't move a shared cursor, so parallel requests can't disturb each other.
            if (channel.read(buffer, range.start + buffer.position()) < 0) break
        }
        return if (buffer.hasRemaining()) buffer.array().copyOf(buffer.position()) else buffer.array()
    }

    @Synchronized
    private fun channel(): FileChannel {
        if (closed) throw FileNotFoundException("Document closed: $uri")
        val open = stream ?: openSeekable().also { stream = it }
        return open.channel
    }

    /** The document's own descriptor, or a private copy when the provider hands out a pipe. */
    private fun openSeekable(): FileInputStream {
        val descriptor = resolver.openFileDescriptor(uri, "r") ?: throw FileNotFoundException("No content for $uri")
        if (descriptor.isSeekable()) return ParcelFileDescriptor.AutoCloseInputStream(descriptor)
        val copy = File.createTempFile("range-", ".tmp", cacheDir)
        try {
            ParcelFileDescriptor.AutoCloseInputStream(descriptor).use { input -> copy.outputStream().use { input.copyTo(it) } }
            return FileInputStream(copy)
        } finally {
            // The open stream keeps the content readable; the name is no longer needed.
            copy.delete()
        }
    }

    private fun ParcelFileDescriptor.isSeekable(): Boolean = try {
        Os.lseek(fileDescriptor, 0, OsConstants.SEEK_CUR)
        statSize >= 0
    } catch (_: ErrnoException) {
        false
    }

    @Synchronized
    override fun close() {
        closed = true
        stream?.close()
        stream = null
    }
}

/** Upper bound of one answer; the viewer asks for much less. */
private const val MAX_RANGE_BYTES = 32L * 1024 * 1024

internal data class ByteSpan(val start: Long, val length: Int)

internal fun clampRange(start: Long, end: Long, size: Long): ByteSpan {
    val from = start.coerceIn(0, size)
    return ByteSpan(from, (end.coerceIn(from, size) - from).coerceAtMost(MAX_RANGE_BYTES).toInt())
}

private val RANGE_PATH = Regex("""range/(\d{1,15})/(\d{1,15})""")

/** Parses `range/<start>/<end>`. The offsets are in the path because the asset loader only passes the path on. */
internal fun parseRangePath(path: String): Pair<Long, Long>? =
    RANGE_PATH.matchEntire(path)?.destructured?.let { (start, end) -> start.toLong() to end.toLong() }
