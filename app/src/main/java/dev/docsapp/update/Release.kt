package dev.docsapp.update

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

const val CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000L
const val MAX_APK_BYTES = 300L * 1024 * 1024
private const val MAX_NOTES_LENGTH = 1500
private const val SHA256_PREFIX = "sha256:"

/** A published version that can be installed. */
@Serializable
data class Release(
    val version: String,
    val notes: String,
    val apkUrl: String,
    val sizeBytes: Long,
    /** Lower-case hex, or null when GitHub did not report one. */
    val sha256: String? = null,
)

@Serializable
private data class GitHubRelease(
    @SerialName("tag_name") val tag: String,
    val body: String? = null,
    val assets: List<GitHubAsset> = emptyList(),
)

@Serializable
private data class GitHubAsset(
    val name: String,
    val size: Long,
    @SerialName("browser_download_url") val url: String,
    val digest: String? = null,
)

private val json = Json { ignoreUnknownKeys = true }

/** Reads GitHub's "latest release" answer. Null when it carries no usable APK, e.g. while the file is still uploading. */
fun parseRelease(raw: String, downloadPrefix: String): Release? {
    val release = json.decodeFromString<GitHubRelease>(raw)
    val version = release.tag.removePrefix("v")
    if (versionParts(version) == null) return null
    val apk = release.assets.firstOrNull { it.name.endsWith(".apk", ignoreCase = true) } ?: return null
    if (!apk.url.startsWith(downloadPrefix) || apk.size !in 1..MAX_APK_BYTES) return null
    return Release(
        version = version,
        notes = plainNotes(release.body.orEmpty()),
        apkUrl = apk.url,
        sizeBytes = apk.size,
        sha256 = apk.digest?.lowercase()?.takeIf { it.startsWith(SHA256_PREFIX) }?.removePrefix(SHA256_PREFIX),
    )
}

fun encodeRelease(release: Release): String = json.encodeToString(Release.serializer(), release)

fun decodeRelease(raw: String?): Release? =
    raw?.let { runCatching { json.decodeFromString(Release.serializer(), it) }.getOrNull() }

/** Compares by number, so 0.10.0 is newer than 0.9.0. Unreadable versions are never newer. */
fun isNewer(candidate: String, installed: String): Boolean {
    val new = versionParts(candidate) ?: return false
    val old = versionParts(installed) ?: return false
    for (i in 0 until maxOf(new.size, old.size)) {
        val difference = new.getOrElse(i) { 0 }.compareTo(old.getOrElse(i) { 0 })
        if (difference != 0) return difference > 0
    }
    return false
}

private fun versionParts(version: String): List<Int>? {
    val parts = version.split('.').map { it.toIntOrNull()?.takeIf { n -> n >= 0 } ?: return null }
    return parts.takeIf { it.isNotEmpty() }
}

/** A clock set back since the last check also counts as due; otherwise checks could stop for years. */
fun isCheckDue(lastCheckMillis: Long, nowMillis: Long): Boolean =
    lastCheckMillis > nowMillis || nowMillis - lastCheckMillis >= CHECK_INTERVAL_MS

/** Release notes are Markdown; the update window shows them as plain text. */
fun plainNotes(markdown: String): String = markdown
    .replace("\r", "")
    .lines()
    .joinToString("\n") { line ->
        line.replace(Regex("^#+\\s*"), "")
            .replace(Regex("^\\s*[-*]\\s+"), "• ")
            .replace("**", "")
            .replace("`", "")
            .trimEnd()
    }
    .replace(Regex("\n{3,}"), "\n\n")
    .trim()
    .let { if (it.length > MAX_NOTES_LENGTH) it.take(MAX_NOTES_LENGTH).trimEnd() + "…" else it }
