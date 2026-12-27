package dev.docsapp.viewer

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.imePadding
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import androidx.compose.foundation.BorderStroke
import androidx.compose.material.icons.rounded.Search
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
import dev.docsapp.document.FileFamily
import dev.docsapp.ui.isCompactHeight
import dev.docsapp.ui.screenInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.material3.Button
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.unit.Dp
import dev.docsapp.document.OpenedDocument
import dev.docsapp.ui.components.FileTypeBadge
import dev.docsapp.ui.components.MessageState
import dev.docsapp.ui.openWithOtherApp
import dev.docsapp.ui.shareDocument

private val IMAGE_ONLY_EXTENSIONS = setOf("pdf", "ppt")

@Composable
fun ViewerScreen(
    onBack: () -> Unit,
    onOpenCopy: (Uri) -> Unit,
    onUnsavedEdits: (Boolean) -> Unit,
    viewModel: ViewerViewModel = viewModel(),
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val edit by viewModel.edit.collectAsStateWithLifecycle()
    val document = (state as? ViewerState.Ready)?.document
    val controller = remember { ViewerController() }
    val snackbar = remember { SnackbarHostState() }
    var finding by remember { mutableStateOf(false) }
    var crashed by remember { mutableStateOf(false) }
    var unsavedPrompt by remember { mutableStateOf<AfterSave?>(null) }

    val save = { target: SaveTarget, after: AfterSave ->
        if (viewModel.beginSave(target, after)) controller.requestSave()
    }
    LaunchedEffect(controller) {
        controller.onDocumentBytes = viewModel::onDocumentBytes
        controller.onSaveFailed = viewModel::onSaveFailed
        controller.onCrashed = { crashed = true }
    }
    LaunchedEffect(controller.dirty) { onUnsavedEdits(controller.dirty) }
    DisposableEffect(Unit) { onDispose { onUnsavedEdits(false) } }
    val scope = rememberCoroutineScope()
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                // showSnackbar suspends until dismissed; it must not hold back the events queued after it.
                is ViewerEvent.Message -> scope.launch { snackbar.showSnackbar(event.text) }
                ViewerEvent.Saved -> controller.markSaved()
                ViewerEvent.StopEditing -> controller.requestEditing(false)
                is ViewerEvent.OpenCopy -> onOpenCopy(event.uri)
                ViewerEvent.Exit -> onBack()
            }
        }
    }

    BackHandler(enabled = finding) {
        controller.clearFind()
        finding = false
    }
    // Leaving with unsaved edits asks first; without edits, back just ends editing.
    BackHandler(enabled = controller.editing && !finding) {
        if (controller.dirty) unsavedPrompt = AfterSave.Exit else controller.requestEditing(false)
    }

    Scaffold(
        topBar = {
            when {
                finding -> FindBar(controller, onClose = { finding = false })
                controller.editing && document != null -> EditTopBar(
                    name = document.displayName,
                    dirty = controller.dirty,
                    edit = edit,
                    onDone = { if (controller.dirty) unsavedPrompt = AfterSave.StopEditing else controller.requestEditing(false) },
                    onSave = { save(SaveTarget.Overwrite, AfterSave.Stay) },
                    onSaveCopy = { save(SaveTarget.Copy, AfterSave.Stay) },
                )
                else -> {
                    // PDF pages and legacy .ppt slides are painted images without DOM text; find-in-page cannot see them.
                    val canFind = document != null && document.family != FileFamily.Other &&
                        document.extension !in IMAGE_ONLY_EXTENSIONS
                    ViewerTopBar(
                        document = document,
                        onBack = onBack,
                        onFind = if (canFind) ({ finding = true }) else null,
                        onEdit = if (edit.canEdit && !controller.viewOnly) ({ controller.requestEditing(true) }) else null,
                    )
                }
            }
        },
        snackbarHost = { SnackbarHost(snackbar) },
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = screenInsets,
    ) { padding ->
        // imePadding keeps the editor's formatting toolbar and caret above the soft keyboard.
        Box(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding()) {
            when (val current = state) {
                ViewerState.Loading -> LinearProgressIndicator(Modifier.align(Alignment.TopCenter))
                ViewerState.Failed -> MessageState(
                    title = stringResource(R.string.viewer_error_title),
                    message = stringResource(R.string.viewer_error_message),
                    isError = true,
                )
                is ViewerState.Ready -> if (crashed) {
                    MessageState(
                        title = stringResource(R.string.viewer_crashed_title),
                        message = stringResource(R.string.viewer_crashed_message),
                        isError = true,
                        action = { Button(onClick = { crashed = false }) { Text(stringResource(R.string.viewer_reopen)) } },
                    )
                } else {
                    DocumentWebView(
                        document = current.document,
                        darkTheme = isSystemInDarkTheme(),
                        backgroundColor = MaterialTheme.colorScheme.background,
                        controller = controller,
                        modifier = Modifier.fillMaxSize(),
                    )
                    // While editing, the formatting toolbar owns the bottom edge; pinch zoom still works.
                    if (!controller.editing && current.document.family != FileFamily.Other) {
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

    unsavedPrompt?.let { after ->
        val close = { unsavedPrompt = null }
        UnsavedChangesDialog(
            canOverwrite = edit.canOverwrite,
            onSave = { close(); save(SaveTarget.Overwrite, after) },
            onSaveCopy = { close(); save(SaveTarget.Copy, after) },
            onDiscard = { close(); onBack() },
            onDismiss = close,
        )
    }
}

/** The usual 64dp bar takes a sixth of a phone screen held sideways. */
@Composable
internal fun viewerBarHeight(): Dp = if (isCompactHeight()) 48.dp else 64.dp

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
private fun ViewerTopBar(document: OpenedDocument?, onBack: () -> Unit, onFind: (() -> Unit)?, onEdit: (() -> Unit)?) {
    val context = LocalContext.current
    var menuOpen by remember { mutableStateOf(false) }

    Column {
        TopAppBar(
            expandedHeight = viewerBarHeight(),
            windowInsets = screenInsets.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal),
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
                if (onEdit != null) {
                    IconButton(onClick = onEdit) {
                        Icon(Icons.Rounded.Edit, contentDescription = stringResource(R.string.edit_start))
                    }
                }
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
