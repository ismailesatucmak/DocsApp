package dev.docsapp

import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.content.IntentCompat
import dev.docsapp.navigation.DocsNavHost
import dev.docsapp.ui.theme.DocsTheme
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.receiveAsFlow

class MainActivity : ComponentActivity() {

    // Channel (not StateFlow) so a document opened once is not reopened after recomposition.
    private val incomingDocuments = Channel<Uri>(Channel.BUFFERED)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) handleIntent(intent)
        setContent {
            DocsTheme {
                DocsNavHost(incomingDocuments = incomingDocuments.receiveAsFlow())
            }
        }
    }

    // Rotation, resizing and the dark-mode switch keep this activity: recreating it would reload the open document,
    // lose the reading position and drop unsaved edits. Only the system bar icons need to follow the new theme.
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        enableEdgeToEdge()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        val uri = when (intent?.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
            else -> null
        }
        uri?.let { incomingDocuments.trySend(it) }
    }
}
