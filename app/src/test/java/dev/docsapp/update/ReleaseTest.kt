package dev.docsapp.update

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val PREFIX = "https://github.com/owner/app/releases/download/"

class ReleaseTest {

    private fun answer(tag: String = "v0.15.0", name: String = "App.apk", url: String = "${PREFIX}v0.15.0/App.apk", size: Long = 100) =
        """{"tag_name":"$tag","body":"## Yeni\r\n- **Hızlı** arama","draft":false,"assets":[
            {"name":"notes.txt","size":5,"browser_download_url":"${PREFIX}v0.15.0/notes.txt","digest":null},
            {"name":"$name","size":$size,"browser_download_url":"$url","digest":"sha256:ABCDEF"}]}"""

    @Test
    fun `reads version, notes and the apk from GitHub's answer`() {
        val release = parseRelease(answer(), PREFIX)
        assertEquals(Release("0.15.0", "Yeni\n• Hızlı arama", "${PREFIX}v0.15.0/App.apk", 100, "abcdef"), release)
    }

    @Test
    fun `ignores a release without an apk`() = assertNull(parseRelease(answer(name = "App.zip"), PREFIX))

    @Test
    fun `ignores an apk hosted outside the repository`() =
        assertNull(parseRelease(answer(url = "https://example.com/App.apk"), PREFIX))

    @Test
    fun `ignores unreadable versions and impossible sizes`() {
        assertNull(parseRelease(answer(tag = "nightly"), PREFIX))
        assertNull(parseRelease(answer(size = 0), PREFIX))
        assertNull(parseRelease(answer(size = MAX_APK_BYTES + 1), PREFIX))
    }

    @Test
    fun `compares versions by number`() {
        assertTrue(isNewer("0.10.0", "0.9.0"))
        assertTrue(isNewer("1.0", "0.15.3"))
        assertTrue(isNewer("0.15.0.1", "0.15.0"))
        assertFalse(isNewer("0.15.0", "0.15.0"))
        assertFalse(isNewer("0.15", "0.15.0"))
        assertFalse(isNewer("0.14.9", "0.15.0"))
        assertFalse(isNewer("beta", "0.15.0"))
    }

    @Test
    fun `is due once a day and after the clock was set back`() {
        assertTrue(isCheckDue(0, CHECK_INTERVAL_MS))
        assertFalse(isCheckDue(1000, 1000 + CHECK_INTERVAL_MS - 1))
        assertTrue(isCheckDue(5000, 4000))
    }

    @Test
    fun `stored release survives a round trip and damage reads as none`() {
        val release = Release("0.15.0", "notes", "${PREFIX}a.apk", 1)
        assertEquals(release, decodeRelease(encodeRelease(release)))
        assertNull(decodeRelease("{broken"))
        assertNull(decodeRelease(null))
    }

    @Test
    fun `cuts very long notes`() = assertEquals(1501, plainNotes("a".repeat(5000)).length)
}
