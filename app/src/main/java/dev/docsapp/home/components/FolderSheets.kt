package dev.docsapp.home.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CreateNewFolder
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.docsapp.R
import dev.docsapp.library.DocumentItem
import dev.docsapp.library.DocumentQuery
import dev.docsapp.library.Folder
import dev.docsapp.library.formatSize
import dev.docsapp.library.query
import dev.docsapp.ui.components.FileTypeBadge

/** Pick the folder to put the selected files into, or start a new one. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddToFolderSheet(
    folders: List<Folder>,
    onPick: (Folder) -> Unit,
    onCreateNew: () -> Unit,
    onDismiss: () -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Text(
            stringResource(R.string.add_to_folder_title),
            style = MaterialTheme.typography.titleLarge,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp).semantics { heading() },
        )
        LazyColumn(contentPadding = PaddingValues(bottom = 24.dp)) {
            item(key = "new") {
                SheetRow(
                    icon = { FolderIcon(Icons.Rounded.CreateNewFolder, accent = true) },
                    title = stringResource(R.string.add_to_folder_new),
                    onClick = onCreateNew,
                )
            }
            items(folders, key = { it.id }) { folder ->
                SheetRow(
                    icon = { FolderIcon(Icons.Rounded.Folder) },
                    title = folder.name,
                    subtitle = stringResource(R.string.folder_count, folder.entries.size),
                    onClick = { onPick(folder) },
                )
            }
        }
    }
}

/** Search the scanned documents and tick the ones to add to [folder]; files already in it are shown checked. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PickDocumentsSheet(
    folder: Folder,
    documents: List<DocumentItem>,
    onAdd: (List<DocumentItem>) -> Unit,
    onDismiss: () -> Unit,
) {
    val inFolder = remember(folder) { folder.entries.mapTo(HashSet()) { it.uri } }
    var picked by remember { mutableStateOf(emptySet<String>()) }
    var search by remember { mutableStateOf("") }
    val shown = remember(documents, search) { documents.query(DocumentQuery(text = search)) }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(Modifier.fillMaxHeight(0.92f)) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(start = 24.dp, end = 16.dp, bottom = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    stringResource(R.string.pick_files_title),
                    style = MaterialTheme.typography.titleLarge,
                    modifier = Modifier.weight(1f).semantics { heading() },
                )
                Button(
                    enabled = picked.isNotEmpty(),
                    onClick = { onAdd(documents.filter { it.uri in picked }) },
                ) { Text(stringResource(R.string.pick_files_add, picked.size)) }
            }
            SearchField(search, { search = it }, Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
            LazyColumn(
                modifier = Modifier.weight(1f),
                contentPadding = PaddingValues(top = 8.dp, bottom = 24.dp),
            ) {
                items(shown, key = { it.uri }) { item ->
                    val already = item.uri in inFolder
                    val checked = already || item.uri in picked
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 64.dp)
                            .clickable(enabled = !already, role = Role.Checkbox) {
                                picked = if (item.uri in picked) picked - item.uri else picked + item.uri
                            }
                            .padding(start = 20.dp, end = 12.dp, top = 8.dp, bottom = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        FileTypeBadge(extension = item.extension)
                        Column(Modifier.weight(1f)) {
                            Text(item.name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(
                                if (already) stringResource(R.string.pick_files_in_folder) else formatSize(item.sizeBytes),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Checkbox(checked = checked, onCheckedChange = null, enabled = !already)
                    }
                }
            }
        }
        Box(Modifier.navigationBarsPadding())
    }
}

@Composable
private fun SheetRow(icon: @Composable () -> Unit, title: String, onClick: () -> Unit, subtitle: String? = null) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .clickable(onClick = onClick)
            .padding(horizontal = 24.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        icon()
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            subtitle?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** Folder glyph on a soft tile, sized like the file-type badges so lists line up. */
@Composable
fun FolderIcon(icon: androidx.compose.ui.graphics.vector.ImageVector = Icons.Rounded.Folder, accent: Boolean = false) {
    val tint = if (accent) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = tint.copy(alpha = 0.12f),
        modifier = Modifier.size(44.dp),
    ) {
        Box(contentAlignment = Alignment.Center) { Icon(icon, contentDescription = null, tint = tint) }
    }
}
