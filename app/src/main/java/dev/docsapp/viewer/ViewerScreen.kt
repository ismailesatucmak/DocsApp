package dev.docsapp.viewer

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.IosShare
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import dev.docsapp.R
import dev.docsapp.document.OpenedDocument
import dev.docsapp.ui.components.FileTypeBadge
import dev.docsapp.ui.components.MessageState

@Composable
fun ViewerScreen(onBack: () -> Unit, viewModel: ViewerViewModel = viewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val document = (state as? ViewerState.Ready)?.document

    Scaffold(
        topBar = { ViewerTopBar(document = document, onBack = onBack) },
        containerColor = MaterialTheme.colorScheme.background,
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val current = state) {
                ViewerState.Loading -> LinearProgressIndicator(Modifier.align(Alignment.TopCenter))
                ViewerState.Failed -> MessageState(
                    title = stringResource(R.string.viewer_error_title),
                    message = stringResource(R.string.viewer_error_message),
                    isError = true,
                )
                is ViewerState.Ready -> DocumentWebView(
                    document = current.document,
                    darkTheme = isSystemInDarkTheme(),
                    backgroundColor = MaterialTheme.colorScheme.background,
                    modifier = Modifier.fillMaxSize(),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ViewerTopBar(document: OpenedDocument?, onBack: () -> Unit) {
    val context = LocalContext.current
    var menuOpen by remember { mutableStateOf(false) }

    Column {
        TopAppBar(
            navigationIcon = {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = stringResource(R.string.action_back))
                }
            },
            title = {
                if (document != null) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        FileTypeBadge(extension = document.extension, size = 32.dp)
                        Text(
                            text = document.displayName,
                            style = MaterialTheme.typography.titleMedium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            },
            actions = {
                if (document != null) {
                    IconButton(onClick = { context.shareDocument(document) }) {
                        Icon(Icons.Rounded.IosShare, contentDescription = stringResource(R.string.action_share))
                    }
                    Box {
                        IconButton(onClick = { menuOpen = true }) {
                            Icon(Icons.Rounded.MoreVert, contentDescription = stringResource(R.string.action_more))
                        }
                        DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                            DropdownMenuItem(
                                text = { Text(stringResource(R.string.action_open_with)) },
                                leadingIcon = { Icon(Icons.AutoMirrored.Rounded.OpenInNew, contentDescription = null) },
                                onClick = {
                                    menuOpen = false
                                    context.openWithOtherApp(document)
                                },
                            )
                        }
                    }
                }
            },
            colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
        )
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    }
}

private fun Context.shareDocument(document: OpenedDocument) {
    val send = Intent(Intent.ACTION_SEND)
        .setType(document.mimeType ?: "application/octet-stream")
        .putExtra(Intent.EXTRA_STREAM, document.uri)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    startChooserSafely(Intent.createChooser(send, getString(R.string.action_share)))
}

private fun Context.openWithOtherApp(document: OpenedDocument) {
    val view = Intent(Intent.ACTION_VIEW)
        .setDataAndType(document.uri, document.mimeType ?: "*/*")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    startChooserSafely(Intent.createChooser(view, getString(R.string.action_open_with)))
}

private fun Context.startChooserSafely(intent: Intent) {
    try {
        startActivity(intent)
    } catch (e: ActivityNotFoundException) {
        Toast.makeText(this, R.string.no_app_found, Toast.LENGTH_SHORT).show()
    }
}
