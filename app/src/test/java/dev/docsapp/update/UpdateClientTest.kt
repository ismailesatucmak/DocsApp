package dev.docsapp.update

import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.security.MessageDigest
import kotlin.concurrent.thread

/** Downloads from a tiny local server that, like GitHub, first redirects to the file. */
class UpdateClientTest {

    @get:Rule
    val folder = TemporaryFolder()

    private val content = ByteArray(200_000) { (it % 251).toByte() }
    private val hash = MessageDigest.getInstance("SHA-256").digest(content).joinToString("") { "%02x".format(it) }
    private lateinit var server: ServerSocket

    @Before
    fun startServer() {
        server = ServerSocket(0, 10, InetAddress.getByName("127.0.0.1"))
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: break
                socket.use {
                    val reader = it.getInputStream().bufferedReader()
                    val path = reader.readLine().orEmpty().split(' ').getOrElse(1) { "" }
                    while (!reader.readLine().isNullOrEmpty()) Unit
                    val out = it.getOutputStream()
                    when (path) {
                        "/release" -> out.write("HTTP/1.1 302 Found\r\nLocation: /file\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                        "/file" -> {
                            out.write("HTTP/1.1 200 OK\r\nContent-Length: ${content.size}\r\nConnection: close\r\n\r\n".toByteArray())
                            out.write(content)
                        }
                        else -> out.write("HTTP/1.1 500 Error\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                    }
                    out.flush()
                }
            }
        }
    }

    @After
    fun stopServer() = server.close()

    private fun release(path: String = "/release", size: Long = content.size.toLong(), sha256: String? = hash) =
        Release("1.0", "", "http://127.0.0.1:${server.localPort}$path", size, sha256)

    @Test
    fun `follows the redirect and saves the exact file`() = runBlocking {
        val target = folder.newFile()
        val progress = mutableListOf<Int>()
        UpdateClient().download(release(), target) { progress += it }
        assertArrayEquals(content, target.readBytes())
        assertEquals(100, progress.last())
        assertEquals(progress.distinct().sorted(), progress)
    }

    @Test
    fun `rejects a file with another hash or size`() {
        listOf(release(sha256 = "00"), release(size = content.size + 1L), release(size = content.size - 1L)).forEach { wrong ->
            assertThrows(DamagedDownloadException::class.java) {
                runBlocking { UpdateClient().download(wrong, folder.newFile()) {} }
            }
        }
    }

    @Test
    fun `reports a server error`() {
        assertThrows(IOException::class.java) { runBlocking { UpdateClient().download(release(path = "/broken"), folder.newFile()) {} } }
    }
}
