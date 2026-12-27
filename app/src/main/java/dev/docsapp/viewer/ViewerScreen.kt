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
import androidx.compose.material.icons.automirrored.rounded.Toc
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCut
import androidx.compose.material.icons.rounded.DarkMode
import dev.docsapp.home.components.PdfWorkingDialog
import androidx.compose.material.icons.rounded.Pin
import androidx.compose.material.icons.rounded.Print
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarResult
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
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

/** Legacy .ppt slides are painted images without any text to search. */
private val IMAGE_ONLY_EXTENSIONS = setOf("ppt", "pps", "pot")

/** Families shown as paper-white pages; tables and text already follow the dark theme. */
private val PAGE_FAMILIES = setOf(FileFamily.Pdf, FileFamily.Word)
private val WEB_PAGE_EXTENSIONS = setOf("html", "htm", "xhtml")

private val OpenedDocument.isPaperWhite: Boolean get() = family in PAGE_FAMILIES || extension in WEB_PAGE_EXTENSIONS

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
    var askingPage by remember { mutableStateOf(false) }
    var extracting by remember { mutableStateOf(false) }
    val makingPdf by viewModel.makingPdf.collectAsStateWithLifecycle()
    var showingOutline by remember { mutableStateOf(false) }
    val night by viewModel.nightPages.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var unsavedPrompt by remember { mutableStateOf<AfterSave?>(null) }

    val save = { target: SaveTarget, after: AfterSave ->
        if (viewModel.beginSave(target, after)) controller.requestSave()
    }
    LaunchedEffect(controller) {
        controller.onDocumentBytes = viewModel::onDocumentBytes
        controller.onSaveFailed = viewModel::onSaveFailed
        controller.onCrashed = { crashed = true }
        controller.onPosition = viewModel::onPosition
        controller.onAskPage = { askingPage = true }
        controller.onResumed = {
            scope.launch {
                val choice = snackbar.showSnackbar(
                    message = context.getString(R.string.resumed_message),
                    actionLabel = context.getString(R.string.resumed_restart),
                    duration = SnackbarDuration.Short,
                )
                if (choice == SnackbarResult.ActionPerformed) controller.goToStart()
            }
        }
    }
    LaunchedEffect(document) {
        controller.onPrintReady = { landscape ->
            snackbar.currentSnackbarData?.dismiss()
            if (landscape == null || document == null) {
                scope.launch { snackbar.showSnackbar(context.getString(R.string.print_failed)) }
            } else {
                context.printPage(document, controller, landscape)
            }
        }
    }
    LaunchedEffect(controller.dirty) { onUnsavedEdits(controller.dirty) }
    DisposableEffect(Unit) { onDispose { onUnsavedEdits(false) } }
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
                    val canFind = document != null && document.family != FileFamily.Other && !controller.locked &&
                        document.family != FileFamily.Image && document.extension !in IMAGE_ONLY_EXTENSIONS
                    ViewerTopBar(
                        document = document,
                        onBack = onBack,
                        onFind = if (canFind) ({ finding = true }) else null,
                        onEdit = if (edit.canEdit && !controller.viewOnly) ({ controller.requestEditing(true) }) else null,
                        menu = ViewerMenu(
                            onOutline = if (controller.features.outline.isEmpty()) null else ({ showingOutline = true }),
                            onGoToPage = if (controller.features.pages < 2) null else ({ askingPage = true }),
                            onExtract = if (document?.family == FileFamily.Pdf && controller.features.pages > 1) ({ extracting = true }) else null,
                            night = night,
                            onNight = if (document?.isPaperWhite == true) viewModel::toggleNightPages else null,
                            onPrint = when {
                                document == null || controller.locked -> null
                                printsFromFile(document) -> ({ context.printPdfFile(document) })
                                controller.features.print -> ({
                                    scope.launch { snackbar.showSnackbar(context.getString(R.string.print_preparing), duration = SnackbarDuration.Indefinite) }
                                    controller.preparePrint()
                                })
                                else -> null
                            },
                        ),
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
                        start = ViewerStart(isSystemInDarkTheme(), night, current.position),
                        backgroundColor = MaterialTheme.colorScheme.background,
                        controller = controller,
                        modifier = Modifier.fillMaxSize(),
                    )
                    // While editing, the formatting toolbar owns the bottom edge; pinch zoom still works.
                    if (!controller.editing && !controller.locked && current.document.family != FileFamily.Other) {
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

    if (askingPage) {
        GoToPageDialog(
            pages = controller.features.pages,
            onGo = { askingPage = false; controller.goToPage(it) },
            onDismiss = { askingPage = false },
        )
    }
    if (extracting) {
        ExtractPagesDialog(
            pages = controller.features.pages,
            onExtract = { label, pages -> extracting = false; viewModel.extractPages(label, pages) },
            onDismiss = { extracting = false },
        )
    }
    if (makingPdf) PdfWorkingDialog()
    if (showingOutline) {
        OutlineSheet(
            entries = controller.features.outline,
            onOpen = { showingOutline = false; controller.openOutline(it) },
            onDismiss = { showingOutline = false },
        )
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

/** Entries of the ⋮ menu; the ones that are null don't apply to the open document. */
private class ViewerMenu(
    val onOutline: (() -> Unit)?,
    val onGoToPage: (() -> Unit)?,
    val onExtract: (() -> Unit)?,
    val night: Boolean,
    val onNight: (() -> Unit)?,
    val onPrint: (() -> Unit)?,
)

@Composable
private fun MenuEntry(text: Int, icon: ImageVector, checked: Boolean = false, onClick: () -> Unit) {
    DropdownMenuItem(
        text = { Text(stringResource(text)) },
        leadingIcon = { Icon(icon, contentDescription = null) },
        trailingIcon = if (checked) ({ Icon(Icons.Rounded.Check, contentDescription = null) }) else null,
        modifier = Modifier.semantics { if (checked) selected = true },
        onClick = onClick,
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ViewerTopBar(
    document: OpenedDocument?,
    onBack: () -> Unit,
    onFind: (() -> Unit)?,
    onEdit: (() -> Unit)?,
    menu: ViewerMenu,
) {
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
                            val closing = { action: () -> Unit -> { menuOpen = false; action() } }
                            menu.onOutline?.let { MenuEntry(R.string.menu_outline, Icons.AutoMirrored.Rounded.Toc, onClick = closing(it)) }
                            menu.onGoToPage?.let { MenuEntry(R.string.menu_go_to_page, Icons.Rounded.Pin, onClick = closing(it)) }
                            menu.onExtract?.let { MenuEntry(R.string.menu_extract_pages, Icons.Rounded.ContentCut, onClick = closing(it)) }
                            menu.onNight?.let { MenuEntry(R.string.menu_night, Icons.Rounded.DarkMode, checked = menu.night, onClick = closing(it)) }
                            menu.onPrint?.let { MenuEntry(R.string.menu_print, Icons.Rounded.Print, onClick = closing(it)) }
                            MenuEntry(
                                R.string.action_open_with,
                                Icons.AutoMirrored.Rounded.OpenInNew,
                                onClick = closing { context.openWithOtherApp(document.uri, document.mimeType) },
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
