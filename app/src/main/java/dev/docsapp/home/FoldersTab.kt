package dev.docsapp.home

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.DriveFileRenameOutline
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.docsapp.R
import dev.docsapp.document.resolveExtension
import dev.docsapp.home.components.DocumentRow
import dev.docsapp.home.components.FolderIcon
import dev.docsapp.home.components.RowActions
import dev.docsapp.library.Folder
import dev.docsapp.library.RecentEntry
import dev.docsapp.library.formatRelative
import dev.docsapp.library.formatSize
import dev.docsapp.ui.components.MessageState
import dev.docsapp.ui.openWithOtherApp
import dev.docsapp.ui.shareDocument

/** "Klasörler": the folder list, or the open folder's files. */
@Composable
fun FoldersTab(
    state: HomeUiState,
    onOpenFolder: (Folder) -> Unit,
    onCloseFolder: () -> Unit,
    onOpenDocument: (Uri) -> Unit,
    onToggleFavorite: (RecentEntry) -> Unit,
    onRemove: (Folder, RecentEntry) -> Unit,
    onRenameFolder: (Folder) -> Unit,
    onDeleteFolder: (Folder) -> Unit,
) {
    val folder = state.openFolder
    if (folder == null) {
        FolderList(state.folders, onOpenFolder)
    } else {
        BackHandler(onBack = onCloseFolder)
        FolderContents(
            folder = folder,
            favoriteUris = state.favoriteUris,
            onBack = onCloseFolder,
            onOpenDocument = onOpenDocument,
            onToggleFavorite = onToggleFavorite,
            onRemove = { onRemove(folder, it) },
            onRename = { onRenameFolder(folder) },
            onDelete = { onDeleteFolder(folder) },
        )
    }
}

@Composable
private fun FolderList(folders: List<Folder>, onOpen: (Folder) -> Unit) {
    val now = remember { System.currentTimeMillis() }
    LazyColumn(contentPadding = PaddingValues(bottom = LIST_BOTTOM_PADDING)) {
        item(key = "title") { ScreenTitle(stringResource(R.string.folders_title)) }
        if (folders.isEmpty()) {
            item(key = "empty") {
                Box(Modifier.height(320.dp)) {
                    MessageState(
                        title = stringResource(R.string.folders_empty_title),
                        message = stringResource(R.string.folders_empty_body),
                    )
                }
            }
        }
        items(folders, key = { it.id }) { folder ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 72.dp)
                    .clickable { onOpen(folder) }
                    .padding(start = 20.dp, end = 12.dp, top = 10.dp, bottom = 10.dp)
                    .animateItem(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                FolderIcon()
                Column(Modifier.weight(1f)) {
                    Text(folder.name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        "${stringResource(R.string.folder_count, folder.entries.size)} · ${formatRelative(folder.updatedAtMillis, now)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                Icon(
                    Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun FolderContents(
    folder: Folder,
    favoriteUris: Set<String>,
    onBack: () -> Unit,
    onOpenDocument: (Uri) -> Unit,
    onToggleFavorite: (RecentEntry) -> Unit,
    onRemove: (RecentEntry) -> Unit,
    onRename: () -> Unit,
    onDelete: () -> Unit,
) {
    val context = LocalContext.current
    val now = remember { System.currentTimeMillis() }
    LazyColumn(contentPadding = PaddingValues(bottom = LIST_BOTTOM_PADDING)) {
        item(key = "header") {
            Spacer(Modifier.height(12.dp))
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = stringResource(R.string.action_back))
                }
                Spacer(Modifier.weight(1f))
                FolderMenu(onRename = onRename, onDelete = onDelete)
            }
            Text(
                stringResource(R.string.tab_folders).uppercase(),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.padding(horizontal = 20.dp),
            )
            Text(
                folder.name,
                style = MaterialTheme.typography.displayMedium,
                modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 4.dp).semantics { heading() },
            )
            Text(
                stringResource(R.string.folder_count, folder.entries.size),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 4.dp, bottom = 16.dp),
            )
        }
        if (folder.entries.isEmpty()) {
            item(key = "empty") {
                Box(Modifier.height(280.dp)) {
                    MessageState(
                        title = stringResource(R.string.folder_empty_title),
                        message = stringResource(R.string.folder_empty_body),
                    )
                }
            }
        }
        items(folder.entries, key = { it.uri }) { entry ->
            val uri = Uri.parse(entry.uri)
            DocumentRow(
                name = entry.name,
                extension = resolveExtension(entry.name, mimeType = null),
                meta = listOfNotNull(entry.sizeBytes?.let(::formatSize), formatRelative(entry.openedAtMillis, now)).joinToString(" · "),
                isFavorite = entry.uri in favoriteUris,
                onClick = { onOpenDocument(uri) },
                onToggleFavorite = { onToggleFavorite(entry) },
                actions = RowActions(
                    onShare = { context.shareDocument(uri) },
                    onOpenWith = { context.openWithOtherApp(uri) },
                    onRemoveFromFolder = { onRemove(entry) },
                ),
                modifier = Modifier.animateItem(),
            )
        }
    }
}

@Composable
private fun FolderMenu(onRename: () -> Unit, onDelete: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { open = true }) {
            Icon(Icons.Rounded.MoreVert, contentDescription = stringResource(R.string.action_more))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            DropdownMenuItem(
                text = { Text(stringResource(R.string.action_rename)) },
                leadingIcon = { Icon(Icons.Rounded.DriveFileRenameOutline, contentDescription = null) },
                onClick = { open = false; onRename() },
            )
            DropdownMenuItem(
                text = { Text(stringResource(R.string.action_delete), color = MaterialTheme.colorScheme.error) },
                leadingIcon = { Icon(Icons.Rounded.DeleteOutline, contentDescription = null, tint = MaterialTheme.colorScheme.error) },
                onClick = { open = false; onDelete() },
            )
        }
    }
}
