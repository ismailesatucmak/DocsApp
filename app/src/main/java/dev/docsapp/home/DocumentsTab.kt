package dev.docsapp.home

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Sort
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.unit.dp
import dev.docsapp.R
import dev.docsapp.home.components.DocumentRow
import dev.docsapp.home.components.FamilyFilterRow
import dev.docsapp.home.components.PermissionCard
import dev.docsapp.home.components.RecentCard
import dev.docsapp.home.components.RowActions
import dev.docsapp.home.components.SearchField
import dev.docsapp.home.components.UpdateCard
import dev.docsapp.library.DocumentItem
import dev.docsapp.library.SortOrder
import dev.docsapp.library.formatDate
import dev.docsapp.library.formatRelative
import dev.docsapp.library.formatSize
import dev.docsapp.ui.components.MessageState
import dev.docsapp.ui.openWithOtherApp
import dev.docsapp.ui.isCompactHeight
import dev.docsapp.ui.shareDocument

private const val RECENTS_ON_HOME = 10
internal val LIST_BOTTOM_PADDING = 112.dp

@Composable
fun DocumentsTab(
    state: HomeUiState,
    viewModel: HomeViewModel,
    onOpen: (Uri) -> Unit,
    onGrantAccess: () -> Unit,
    onPdfTools: () -> Unit,
    /** The newer version waiting to be installed, or null. */
    updateVersion: String?,
    onSettings: () -> Unit,
    onRename: (DocumentItem) -> Unit,
    onDelete: (DocumentItem) -> Unit,
    onAddToFolder: (DocumentItem) -> Unit,
) {
    val context = LocalContext.current
    val now = remember(state.recents) { System.currentTimeMillis() }
    val browsing = state.query.text.isBlank() && state.query.family == null

    // Back clears the selection first, then an active search/filter, before leaving the app.
    BackHandler(enabled = state.selecting) { viewModel.clearSelection() }
    BackHandler(enabled = !browsing && !state.selecting) {
        viewModel.search("")
        viewModel.filter(null)
    }

    LazyColumn(contentPadding = PaddingValues(bottom = LIST_BOTTOM_PADDING)) {
        item(key = "header") {
            ScreenTitle(stringResource(R.string.home_title), eyebrow = stringResource(R.string.app_name)) {
                TextButton(onClick = onPdfTools) { Text(stringResource(R.string.pdf_tools)) }
                IconButton(onClick = onSettings, modifier = Modifier.padding(end = 8.dp)) {
                    Icon(Icons.Rounded.Settings, contentDescription = stringResource(R.string.settings_title))
                }
            }
        }
        if (updateVersion != null) {
            item(key = "update") {
                UpdateCard(updateVersion, onOpen = onSettings, modifier = Modifier.padding(start = 20.dp, end = 20.dp, bottom = 16.dp))
            }
        }

        if (!state.hasStorageAccess) {
            item(key = "permission") {
                PermissionCard(onGrant = onGrantAccess, modifier = Modifier.padding(horizontal = 20.dp))
            }
        } else {
            item(key = "search") {
                SearchField(state.query.text, viewModel::search, Modifier.padding(horizontal = 20.dp))
            }
            item(key = "filters") {
                FamilyFilterRow(
                    selected = state.query.family,
                    counts = state.familyCounts,
                    total = state.totalCount,
                    onSelect = viewModel::filter,
                    modifier = Modifier.padding(top = 14.dp),
                )
            }
        }

        if (browsing && state.recents.isNotEmpty()) {
            item(key = "recents-title") { SectionTitle(stringResource(R.string.home_recents_title)) }
            item(key = "recents") {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 20.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(state.recents.take(RECENTS_ON_HOME), key = { it.uri }) { entry ->
                        RecentCard(entry, formatRelative(entry.openedAtMillis, now), onClick = { onOpen(Uri.parse(entry.uri)) })
                    }
                }
            }
        }

        if (state.hasStorageAccess) {
            item(key = "list-title") {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 28.dp, bottom = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        stringResource(R.string.home_all_documents, state.documents.size),
                        style = MaterialTheme.typography.titleLarge,
                        modifier = Modifier.weight(1f).semantics { heading() },
                    )
                    SortMenu(state.query.sort, viewModel::sort)
                }
                if (state.isScanning) LinearProgressIndicator(Modifier.fillMaxWidth().padding(horizontal = 20.dp))
            }
            if (state.documents.isEmpty() && !state.isScanning) {
                item(key = "empty") {
                    Box(Modifier.height(260.dp)) {
                        MessageState(
                            title = stringResource(if (browsing) R.string.empty_library_title else R.string.empty_search_title),
                            message = stringResource(if (browsing) R.string.empty_library_body else R.string.empty_search_body),
                        )
                    }
                }
            }
            items(state.documents, key = { it.uri }) { item ->
                val uri = Uri.parse(item.uri)
                DocumentRow(
                    name = item.name,
                    extension = item.extension,
                    meta = "${formatSize(item.sizeBytes)} · ${formatDate(item.modifiedMillis)}",
                    isFavorite = item.uri in state.favoriteUris,
                    // In selection mode a tap toggles the row; a long press starts the selection.
                    onClick = { if (state.selecting) viewModel.toggleSelection(item.uri) else onOpen(uri) },
                    onLongClick = { viewModel.toggleSelection(item.uri) },
                    selected = if (state.selecting) item.uri in state.selection else null,
                    onToggleFavorite = { viewModel.toggleFavorite(item.toEntry()) },
                    actions = RowActions(
                        onShare = { context.shareDocument(uri) },
                        onOpenWith = { context.openWithOtherApp(uri) },
                        onAddToFolder = { onAddToFolder(item) },
                        onRename = { onRename(item) },
                        onDelete = { onDelete(item) },
                    ),
                    modifier = Modifier.animateItem(),
                )
            }
        }
    }
}

@Composable
private fun SortMenu(current: SortOrder, onSelect: (SortOrder) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        TextButton(onClick = { open = true }) {
            Icon(Icons.AutoMirrored.Rounded.Sort, contentDescription = null, modifier = Modifier.padding(end = 6.dp))
            Text(stringResource(current.labelRes()))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            SortOrder.entries.forEach { order ->
                DropdownMenuItem(
                    text = { Text(stringResource(order.labelRes())) },
                    trailingIcon = { if (order == current) Icon(Icons.Rounded.Check, contentDescription = null) },
                    onClick = { open = false; onSelect(order) },
                )
            }
        }
    }
}

private fun SortOrder.labelRes(): Int = when (this) {
    SortOrder.Recent -> R.string.sort_recent
    SortOrder.Name -> R.string.sort_name
    SortOrder.Size -> R.string.sort_size
}

@Composable
internal fun ScreenTitle(title: String, eyebrow: String? = null, action: @Composable () -> Unit = {}) {
    Spacer(Modifier.height(if (isCompactHeight()) 8.dp else 28.dp))
    if (eyebrow != null) {
        Text(
            eyebrow.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.primary,
            modifier = Modifier.padding(horizontal = 20.dp),
        )
    }
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp, bottom = 20.dp)) {
        Text(
            title,
            style = MaterialTheme.typography.displayMedium,
            modifier = Modifier.weight(1f).padding(horizontal = 20.dp).semantics { heading() },
        )
        action()
    }
}

@Composable
internal fun SectionTitle(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.titleLarge,
        modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 28.dp, bottom = 12.dp).semantics { heading() },
    )
}
