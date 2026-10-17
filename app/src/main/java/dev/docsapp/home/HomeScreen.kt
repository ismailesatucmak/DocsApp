package dev.docsapp.home

import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.FileOpen
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import dev.docsapp.R
import dev.docsapp.document.SUPPORTED_MIME_TYPES
import dev.docsapp.home.components.DeleteDialog
import dev.docsapp.home.components.RenameDialog
import dev.docsapp.library.DocumentItem
import dev.docsapp.library.StorageAccess

@Composable
fun HomeScreen(onOpenDocument: (Uri) -> Unit, viewModel: HomeViewModel = viewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    var renaming by remember { mutableStateOf<DocumentItem?>(null) }
    var deleting by remember { mutableStateOf<DocumentItem?>(null) }
    val focusManager = LocalFocusManager.current
    val closeDialogs = {
        renaming = null
        deleting = null
    }
    // When a dialog window closes, the activity window regains focus and may hand it (and the keyboard) to the
    // search field. Clear it once the dialog is gone, a frame later, after window focus has settled.
    val dialogOpen = renaming != null || deleting != null
    LaunchedEffect(dialogOpen) {
        if (!dialogOpen) {
            withFrameNanos { }
            focusManager.clearFocus(force = true)
        }
    }

    LifecycleResumeEffect(Unit) {
        viewModel.refresh()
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
    val legacyPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        viewModel.refresh()
    }
    val grantAccess = {
        val settings = StorageAccess.settingsIntent(context)
        if (settings != null) context.startActivity(settings) else legacyPermission.launch(StorageAccess.legacyPermissions)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        // The bottom bar consumes navigation insets itself; content only needs the status bar.
        contentWindowInsets = WindowInsets.statusBars,
        snackbarHost = { SnackbarHost(snackbar) },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { picker.launch(SUPPORTED_MIME_TYPES) },
                icon = { Icon(Icons.Rounded.FileOpen, contentDescription = null) },
                text = { Text(stringResource(R.string.action_open_file)) },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
            )
        },
        bottomBar = { HomeNavigationBar(state.tab, viewModel::selectTab) },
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
                    onRename = { renaming = it },
                    onDelete = { deleting = it },
                )
                HomeTab.Recents -> EntriesTab(
                    title = stringResource(R.string.tab_recents),
                    entries = state.recents,
                    favoriteUris = state.favoriteUris,
                    emptyTitle = stringResource(R.string.empty_recents_title),
                    emptyBody = stringResource(R.string.home_recents_empty),
                    onOpen = onOpenDocument,
                    onToggleFavorite = viewModel::toggleFavorite,
                )
                HomeTab.Favorites -> EntriesTab(
                    title = stringResource(R.string.tab_favorites),
                    entries = state.favorites,
                    favoriteUris = state.favoriteUris,
                    emptyTitle = stringResource(R.string.empty_favorites_title),
                    emptyBody = stringResource(R.string.empty_favorites_body),
                    onOpen = onOpenDocument,
                    onToggleFavorite = viewModel::toggleFavorite,
                )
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
    deleting?.let { item ->
        DeleteDialog(
            name = item.name,
            onConfirm = { closeDialogs(); viewModel.delete(item) },
            onDismiss = closeDialogs,
        )
    }
}

@Composable
private fun HomeNavigationBar(current: HomeTab, onSelect: (HomeTab) -> Unit) {
    NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainerLow) {
        TabItem(HomeTab.Documents, current, Icons.Rounded.Description, R.string.tab_documents, onSelect)
        TabItem(HomeTab.Recents, current, Icons.Rounded.History, R.string.tab_recents, onSelect)
        TabItem(HomeTab.Favorites, current, Icons.Rounded.Star, R.string.tab_favorites, onSelect)
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.TabItem(
    tab: HomeTab,
    current: HomeTab,
    icon: ImageVector,
    label: Int,
    onSelect: (HomeTab) -> Unit,
) {
    NavigationBarItem(
        selected = tab == current,
        onClick = { onSelect(tab) },
        icon = { Icon(icon, contentDescription = null) },
        label = { Text(stringResource(label)) },
        colors = NavigationBarItemDefaults.colors(
            selectedIconColor = MaterialTheme.colorScheme.primary,
            selectedTextColor = MaterialTheme.colorScheme.primary,
            indicatorColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f),
        ),
    )
}
