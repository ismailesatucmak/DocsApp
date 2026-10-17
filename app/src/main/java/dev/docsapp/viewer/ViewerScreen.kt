package dev.docsapp.viewer

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.material.icons.rounded.Search
import dev.docsapp.document.FileFamily
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.rounded.ZoomIn
import androidx.compose.material.icons.rounded.ZoomOut
import androidx.compose.material3.Surface
import androidx.compose.material3.VerticalDivider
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
import dev.docsapp.ui.openWithOtherApp
import dev.docsapp.ui.shareDocument

@Composable
fun ViewerScreen(onBack: () -> Unit, viewModel: ViewerViewModel = viewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val document = (state as? ViewerState.Ready)?.document
    val controller = remember { ViewerController() }
    var finding by remember { mutableStateOf(false) }
    BackHandler(enabled = finding) {
        controller.clearFind()
        finding = false
    }

    Scaffold(
        topBar = {
            if (finding) {
                FindBar(controller, onClose = { finding = false })
            } else {
                // PDF pages are canvases without DOM text, so find-in-page cannot see them yet.
                val canFind = document != null && document.family != FileFamily.Pdf
                ViewerTopBar(document = document, onBack = onBack, onFind = if (canFind) ({ finding = true }) else null)
            }
        },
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
                is ViewerState.Ready -> {
                    DocumentWebView(
                        document = current.document,
                        darkTheme = isSystemInDarkTheme(),
                        backgroundColor = MaterialTheme.colorScheme.background,
                        controller = controller,
                        modifier = Modifier.fillMaxSize(),
                    )
                    ZoomControls(
                        onZoomOut = { controller.zoomOut() },
                        onZoomIn = { controller.zoomIn() },
                        // Sits above sheet tabs and the PDF page indicator.
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .navigationBarsPadding()
                            .padding(end = 16.dp, bottom = 76.dp),
                    )
                }
            }
        }
    }
}

/** Pinch-to-zoom works too; these buttons make zoom discoverable and usable one-handed. */
@Composable
private fun ZoomControls(onZoomOut: () -> Unit, onZoomIn: () -> Unit, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 3.dp,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onZoomOut) {
                Icon(Icons.Rounded.ZoomOut, contentDescription = stringResource(R.string.zoom_out))
            }
            VerticalDivider(Modifier.height(24.dp), color = MaterialTheme.colorScheme.outlineVariant)
            IconButton(onClick = onZoomIn) {
                Icon(Icons.Rounded.ZoomIn, contentDescription = stringResource(R.string.zoom_in))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ViewerTopBar(document: OpenedDocument?, onBack: () -> Unit, onFind: (() -> Unit)?) {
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
                if (onFind != null) {
                    IconButton(onClick = onFind) {
                        Icon(Icons.Rounded.Search, contentDescription = stringResource(R.string.find_open))
                    }
                }
                if (document != null) {
                    IconButton(onClick = { context.shareDocument(document.uri, document.mimeType) }) {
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
                                    context.openWithOtherApp(document.uri, document.mimeType)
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
