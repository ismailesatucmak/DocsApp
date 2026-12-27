package dev.docsapp.home

import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.rememberCoroutineScope
import dev.docsapp.home.components.NewPdfDialog
import dev.docsapp.home.components.PdfTool
import dev.docsapp.home.components.PdfToolsSheet
import dev.docsapp.home.components.PdfWorkingDialog
import dev.docsapp.pdf.PdfSource
import kotlinx.coroutines.launch
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CreateNewFolder
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.MergeType
import androidx.compose.ui.graphics.Color
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.FileOpen
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import dev.docsapp.R
import dev.docsapp.document.SUPPORTED_MIME_TYPES
import dev.docsapp.home.components.AddToFolderSheet
import dev.docsapp.home.components.DeleteDialog
import dev.docsapp.home.components.DeleteFolderDialog
import dev.docsapp.home.components.FolderNameDialog
import dev.docsapp.home.components.PickDocumentsSheet
import dev.docsapp.home.components.RenameDialog
import dev.docsapp.home.components.UpdateSheet
import dev.docsapp.library.DocumentItem
import dev.docsapp.library.Folder
import dev.docsapp.library.RecentEntry
import dev.docsapp.library.StorageAccess
import dev.docsapp.ui.isWideWindow
import dev.docsapp.ui.screenInsets
import dev.docsapp.update.UpdateViewModel

@Composable
fun HomeScreen(
    onOpenDocument: (Uri) -> Unit,
    viewModel: HomeViewModel = viewModel(),
    updates: UpdateViewModel = viewModel(),
) {
    val update by updates.state.collectAsStateWithLifecycle()
    var showingSettings by remember { mutableStateOf(false) }
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    var renaming by remember { mutableStateOf<DocumentItem?>(null) }
    var deleting by remember { mutableStateOf<List<DocumentItem>>(emptyList()) }
    var folderDialog by remember { mutableStateOf<FolderDialog?>(null) }
    val focusManager = LocalFocusManager.current
    val closeDialogs = {
        renaming = null
        deleting = emptyList()
        folderDialog = null
    }
    // When a dialog window closes, the activity window regains focus and may hand it (and the keyboard) to the
    // search field. Clear it once the dialog is gone, a frame later, after window focus has settled.
    val dialogOpen = renaming != null || deleting.isNotEmpty() || folderDialog != null
    LaunchedEffect(dialogOpen) {
        if (!dialogOpen) {
            withFrameNanos { }
            focusManager.clearFocus(force = true)
        }
    }

    LifecycleResumeEffect(Unit) {
        viewModel.refresh()
        updates.checkIfDue()
        onPauseOrDispose { }
    }
    LaunchedEffect(Unit) { viewModel.messages.collect { snackbar.showSnackbar(it) } }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        // Keep access so the file can be reopened from recents later — with write access when the provider grants
        // it (needed to save edits back), otherwise read-only (edits can still be saved as a copy).
        val resolver = context.contentResolver
        val readWrite = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        runCatching { resolver.takePersistableUriPermission(uri, readWrite) }
            .recoverCatching { resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
            .onFailure { Log.w("HomeScreen", "Persistable permission not granted for $uri", it) }
        onOpenDocument(uri)
    }
    var choosingTool by remember { mutableStateOf(false) }
    var newPdf by remember { mutableStateOf<Pair<PdfTool, List<PdfSource>>?>(null) }
    val scope = rememberCoroutineScope()
    val startPdf = { tool: PdfTool, uris: List<Uri> ->
        scope.launch {
            when {
                uris.isEmpty() -> Unit
                tool == PdfTool.Merge && uris.size < 2 -> snackbar.showSnackbar(context.getString(R.string.pdf_merge_needs_two))
                else -> newPdf = tool to viewModel.describeSources(uris)
            }
        }
        Unit
    }
    val pdfPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { startPdf(PdfTool.Merge, it) }
    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia()) { startPdf(PdfTool.FromImages, it) }
    LaunchedEffect(Unit) { viewModel.openRequests.collect { onOpenDocument(it) } }
    val legacyPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        viewModel.refresh()
    }
    val grantAccess = {
        val settings = StorageAccess.settingsIntent(context)
        if (settings != null) context.startActivity(settings) else legacyPermission.launch(StorageAccess.legacyPermissions)
    }

    val wide = isWideWindow()
    Row(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        if (wide) HomeNavigationRail(state.tab, viewModel::selectTab)
        Scaffold(
            modifier = Modifier.weight(1f),
            containerColor = MaterialTheme.colorScheme.background,
            // The navigation bar or rail covers its own edge of the screen.
            contentWindowInsets = screenInsets.only(if (wide) WindowInsetsSides.Vertical + WindowInsetsSides.End else WindowInsetsSides.Top + WindowInsetsSides.Horizontal),
            snackbarHost = { SnackbarHost(snackbar) },
            topBar = {
                if (state.selecting) {
                    SelectionBar(
                        count = state.selection.size,
                        onClear = viewModel::clearSelection,
                        onAddToFolder = { folderDialog = FolderDialog.AddTo(state.selectedEntries(), fromSelection = true) },
                        onDelete = { deleting = state.selectedDocuments() },
                        // In the order they were picked.
                        onMerge = if (state.canMergeSelection()) ({ startPdf(PdfTool.Merge, state.selection.map(Uri::parse)) }) else null,
                    )
                }
            },
            floatingActionButton = {
                val openFolder = state.openFolder
                when {
                    state.selecting -> Unit
                    state.tab == HomeTab.Folders && openFolder != null ->
                        HomeFab(Icons.Rounded.Add, R.string.folder_add_files) { folderDialog = FolderDialog.Pick(openFolder) }
                    state.tab == HomeTab.Folders ->
                        HomeFab(Icons.Rounded.CreateNewFolder, R.string.folder_new) { folderDialog = FolderDialog.Create(emptyList()) }
                    else -> HomeFab(Icons.Rounded.FileOpen, R.string.action_open_file) { picker.launch(SUPPORTED_MIME_TYPES) }
                }
            },
            bottomBar = { if (!wide) HomeNavigationBar(state.tab, viewModel::selectTab) },
        ) { padding ->
            // Back on a secondary tab returns to "Belgeler" instead of closing the app.
            BackHandler(enabled = state.tab != HomeTab.Documents) { viewModel.selectTab(HomeTab.Documents) }
            Box(Modifier.fillMaxSize().padding(padding)) {
                when (state.tab) {
                    HomeTab.Documents -> DocumentsTab(
                        state = state,
                        viewModel = viewModel,
                        onOpen = onOpenDocument,
                        onGrantAccess = grantAccess,
                        onPdfTools = { choosingTool = true },
                        updateVersion = update.available?.version,
                        onSettings = { showingSettings = true },
                        onRename = { renaming = it },
                        onDelete = { deleting = listOf(it) },
                        onAddToFolder = { folderDialog = FolderDialog.AddTo(listOf(it.toEntry())) },
                    )
                    HomeTab.Recents -> EntriesTab(
                        title = stringResource(R.string.tab_recents),
                        entries = state.recents,
                        favoriteUris = state.favoriteUris,
                        emptyTitle = stringResource(R.string.empty_recents_title),
                        emptyBody = stringResource(R.string.home_recents_empty),
                        onOpen = onOpenDocument,
                        onToggleFavorite = viewModel::toggleFavorite,
                        onAddToFolder = { folderDialog = FolderDialog.AddTo(listOf(it)) },
                    )
                    HomeTab.Favorites -> EntriesTab(
                        title = stringResource(R.string.tab_favorites),
                        entries = state.favorites,
                        favoriteUris = state.favoriteUris,
                        emptyTitle = stringResource(R.string.empty_favorites_title),
                        emptyBody = stringResource(R.string.empty_favorites_body),
                        onOpen = onOpenDocument,
                        onToggleFavorite = viewModel::toggleFavorite,
                        onAddToFolder = { folderDialog = FolderDialog.AddTo(listOf(it)) },
                    )
                    HomeTab.Folders -> FoldersTab(
                        state = state,
                        onOpenFolder = { viewModel.openFolder(it.id) },
                        onCloseFolder = viewModel::closeFolder,
                        onOpenDocument = onOpenDocument,
                        onToggleFavorite = viewModel::toggleFavorite,
                        onRemove = viewModel::removeFromFolder,
                        onRenameFolder = { folderDialog = FolderDialog.Rename(it) },
                        onDeleteFolder = { folderDialog = FolderDialog.Delete(it) },
                    )
                }
            }
        }
    }

    renaming?.let { item ->
        RenameDialog(
            currentName = item.name,
            onConfirm = { newName -> closeDialogs(); viewModel.rename(item, newName) },
            onDismiss = closeDialogs,
        )
    }
    if (deleting.isNotEmpty()) {
        DeleteDialog(
            items = deleting,
            onConfirm = { val items = deleting; closeDialogs(); viewModel.deleteAll(items) },
            onDismiss = closeDialogs,
        )
    }
    if (choosingTool) {
        PdfToolsSheet(
            onPick = { tool ->
                choosingTool = false
                if (tool == PdfTool.Merge) {
                    pdfPicker.launch(arrayOf("application/pdf"))
                } else {
                    imagePicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                }
            },
            onDismiss = { choosingTool = false },
        )
    }
    if (showingSettings) {
        UpdateSheet(
            state = update,
            onCheck = updates::checkNow,
            onDownload = updates::download,
            onCancel = updates::cancelDownload,
            onInstall = updates::install,
            onAutoCheck = updates::setAutoCheck,
            onDismiss = { showingSettings = false },
        )
    }
    newPdf?.let { (tool, sources) ->
        NewPdfDialog(
            tool = tool,
            sources = sources,
            onConfirm = { name, ordered -> newPdf = null; viewModel.makePdf(tool, name, ordered) },
            onDismiss = { newPdf = null },
        )
    }
    if (state.makingPdf) PdfWorkingDialog()
    FolderDialogHost(folderDialog, state, viewModel, onChange = { folderDialog = it })
}

/** Which folder window is open; [AddTo] and [Create] carry the files to put in the folder. */
sealed interface FolderDialog {
    data class AddTo(val entries: List<RecentEntry>, val fromSelection: Boolean = false) : FolderDialog
    data class Create(val entries: List<RecentEntry>, val fromSelection: Boolean = false) : FolderDialog
    data class Pick(val folder: Folder) : FolderDialog
    data class Rename(val folder: Folder) : FolderDialog
    data class Delete(val folder: Folder) : FolderDialog
}

@Composable
private fun FolderDialogHost(
    dialog: FolderDialog?,
    state: HomeUiState,
    viewModel: HomeViewModel,
    onChange: (FolderDialog?) -> Unit,
) {
    val close = { onChange(null) }
    when (dialog) {
        null -> Unit
        is FolderDialog.AddTo -> AddToFolderSheet(
            folders = state.folders,
            onPick = { folder ->
                close()
                if (dialog.fromSelection) viewModel.clearSelection()
                viewModel.addToFolder(folder, dialog.entries)
            },
            onCreateNew = { onChange(FolderDialog.Create(dialog.entries, dialog.fromSelection)) },
            onDismiss = close,
        )
        is FolderDialog.Create -> FolderNameDialog(
            folders = state.folders,
            onConfirm = { name ->
                close()
                if (dialog.fromSelection) viewModel.clearSelection()
                viewModel.createFolder(name, dialog.entries)
            },
            onDismiss = close,
        )
        is FolderDialog.Pick -> PickDocumentsSheet(
            folder = dialog.folder,
            documents = state.allDocuments,
            onAdd = { picked -> close(); viewModel.addToFolder(dialog.folder, picked.map { it.toEntry() }) },
            onDismiss = close,
        )
        is FolderDialog.Rename -> FolderNameDialog(
            folders = state.folders,
            renaming = dialog.folder,
            onConfirm = { name -> close(); viewModel.renameFolder(dialog.folder, name) },
            onDismiss = close,
        )
        is FolderDialog.Delete -> DeleteFolderDialog(
            name = dialog.folder.name,
            onConfirm = { close(); viewModel.deleteFolder(dialog.folder) },
            onDismiss = close,
        )
    }
}

private fun HomeUiState.selectedDocuments(): List<DocumentItem> = allDocuments.filter { it.uri in selection }

private fun HomeUiState.selectedEntries(): List<RecentEntry> = selectedDocuments().map { it.toEntry() }

private fun HomeUiState.canMergeSelection(): Boolean =
    selection.size > 1 && allDocuments.filter { it.uri in selection }.all { it.extension == "pdf" }

@Composable
private fun HomeFab(icon: ImageVector, label: Int, onClick: () -> Unit) {
    ExtendedFloatingActionButton(
        onClick = onClick,
        icon = { Icon(icon, contentDescription = null) },
        text = { Text(stringResource(label)) },
        containerColor = MaterialTheme.colorScheme.primary,
        contentColor = MaterialTheme.colorScheme.onPrimary,
    )
}

/** Replaces the screen title while files are selected in "Belgeler". */
@Composable
private fun SelectionBar(count: Int, onClear: () -> Unit, onAddToFolder: () -> Unit, onDelete: () -> Unit, onMerge: (() -> Unit)?) {
    Surface(color = MaterialTheme.colorScheme.surfaceContainerLow, modifier = Modifier.statusBarsPadding()) {
        Row(
            modifier = Modifier.fillMaxWidth().height(64.dp).padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onClear) {
                Icon(Icons.Rounded.Close, contentDescription = stringResource(R.string.selection_clear))
            }
            Text(
                stringResource(R.string.selection_count, count),
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.weight(1f).padding(start = 8.dp),
            )
            if (onMerge != null) SelectionAction(Icons.Rounded.MergeType, R.string.pdf_merge, onMerge)
            SelectionAction(Icons.Rounded.CreateNewFolder, R.string.action_add_to_folder, onAddToFolder)
            SelectionAction(Icons.Rounded.DeleteOutline, R.string.action_delete, onDelete, MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun SelectionAction(icon: ImageVector, label: Int, onClick: () -> Unit, tint: Color = MaterialTheme.colorScheme.primary) {
    IconButton(onClick = onClick) { Icon(icon, contentDescription = stringResource(label), tint = tint) }
}

private data class TabSpec(val tab: HomeTab, val icon: ImageVector, val label: Int)

private val TABS = listOf(
    TabSpec(HomeTab.Documents, Icons.Rounded.Description, R.string.tab_documents),
    TabSpec(HomeTab.Recents, Icons.Rounded.History, R.string.tab_recents),
    TabSpec(HomeTab.Favorites, Icons.Rounded.Star, R.string.tab_favorites),
    TabSpec(HomeTab.Folders, Icons.Rounded.Folder, R.string.tab_folders),
)
private const val INDICATOR_ALPHA = 0.14f

@Composable
private fun HomeNavigationBar(current: HomeTab, onSelect: (HomeTab) -> Unit) {
    NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainerLow) {
        TABS.forEach { (tab, icon, label) ->
            NavigationBarItem(
                selected = tab == current,
                onClick = { onSelect(tab) },
                icon = { Icon(icon, contentDescription = null) },
                label = { Text(stringResource(label)) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = MaterialTheme.colorScheme.primary,
                    selectedTextColor = MaterialTheme.colorScheme.primary,
                    indicatorColor = MaterialTheme.colorScheme.primary.copy(alpha = INDICATOR_ALPHA),
                ),
            )
        }
    }
}

/** The same tabs at the side, where a landscape screen has room to spare. */
@Composable
private fun HomeNavigationRail(current: HomeTab, onSelect: (HomeTab) -> Unit) {
    NavigationRail(
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        windowInsets = screenInsets.only(WindowInsetsSides.Vertical + WindowInsetsSides.Start),
    ) {
        Spacer(Modifier.weight(1f))
        TABS.forEach { (tab, icon, label) ->
            NavigationRailItem(
                selected = tab == current,
                onClick = { onSelect(tab) },
                icon = { Icon(icon, contentDescription = null) },
                label = { Text(stringResource(label)) },
                colors = NavigationRailItemDefaults.colors(
                    selectedIconColor = MaterialTheme.colorScheme.primary,
                    selectedTextColor = MaterialTheme.colorScheme.primary,
                    indicatorColor = MaterialTheme.colorScheme.primary.copy(alpha = INDICATOR_ALPHA),
                ),
            )
        }
        Spacer(Modifier.weight(1f))
    }
}
