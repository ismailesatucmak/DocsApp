package dev.docsapp.viewer

import android.util.Base64
import android.util.Log
import android.webkit.WebView
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

private const val BRIDGE_NAME = "docsappBridge"
private const val TAG = "HostBridge"

/** Messages the web viewer sends to the host. Mirrors web/src/editing/bridge.ts. */
sealed interface HostMessage {
    data class Editing(val editing: Boolean) : HostMessage
    data class Dirty(val dirty: Boolean) : HostMessage
    data object ViewOnly : HostMessage
    data class SaveFailed(val reason: String) : HostMessage
    /** The edited document (.docx or .xlsx) produced in response to a save request. */
    class Document(val bytes: ByteArray) : HostMessage
}

data class BridgeSupport(val available: Boolean, val binary: Boolean)

/**
 * Registers `window.docsappBridge` for the asset origin only. Documents travel as ArrayBuffer when the WebView
 * supports it, otherwise as base64 inside JSON.
 */
fun installHostBridge(webView: WebView, origin: String, onMessage: (HostMessage) -> Unit): BridgeSupport {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
        Log.w(TAG, "WebMessageListener unsupported; editing is unavailable")
        return BridgeSupport(available = false, binary = false)
    }
    val binary = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)
    WebViewCompat.addWebMessageListener(webView, BRIDGE_NAME, setOf(origin)) { _, message, _, isMainFrame, _ ->
        if (!isMainFrame) return@addWebMessageListener
        parse(message, binary)?.let(onMessage)
    }
    return BridgeSupport(available = true, binary = binary)
}

private fun parse(message: WebMessageCompat, binary: Boolean): HostMessage? = runCatching {
    if (binary && message.type == WebMessageCompat.TYPE_ARRAY_BUFFER) {
        return@runCatching HostMessage.Document(message.arrayBuffer)
    }
    val json = Json.parseToJsonElement(message.data ?: return@runCatching null).jsonObject
    when (json.string("type")) {
        "editing" -> HostMessage.Editing(json.bool("editing"))
        "dirty" -> HostMessage.Dirty(json.bool("dirty"))
        "viewOnly" -> HostMessage.ViewOnly
        "saveFailed" -> HostMessage.SaveFailed(json.string("reason") ?: "unknown")
        "bytes" -> json.string("base64")?.let { HostMessage.Document(Base64.decode(it, Base64.DEFAULT)) }
        else -> null
    }
}.onFailure { Log.w(TAG, "Unreadable bridge message", it) }.getOrNull()

private fun JsonObject.string(key: String): String? = this[key]?.jsonPrimitive?.contentOrNull
private fun JsonObject.bool(key: String): Boolean = this[key]?.jsonPrimitive?.booleanOrNull ?: false
