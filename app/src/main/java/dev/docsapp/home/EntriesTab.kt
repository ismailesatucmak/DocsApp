package dev.docsapp.home

import android.net.Uri
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import dev.docsapp.document.resolveExtension
import dev.docsapp.home.components.DocumentRow
import dev.docsapp.home.components.RowActions
import dev.docsapp.library.RecentEntry
import dev.docsapp.library.formatRelative
import dev.docsapp.library.formatSize
import dev.docsapp.ui.components.MessageState
import dev.docsapp.ui.openWithOtherApp
import dev.docsapp.ui.shareDocument

/** Shared layout for "Son" and "Favoriler": a title and a list of remembered entries. */
@Composable
fun EntriesTab(
    title: String,
    entries: List<RecentEntry>,
    favoriteUris: Set<String>,
    emptyTitle: String,
    emptyBody: String,
    onOpen: (Uri) -> Unit,
    onToggleFavorite: (RecentEntry) -> Unit,
    onAddToFolder: (RecentEntry) -> Unit,
) {
    val context = LocalContext.current
    val now = remember(entries) { System.currentTimeMillis() }
    LazyColumn(contentPadding = PaddingValues(bottom = LIST_BOTTOM_PADDING)) {
        item(key = "title") { ScreenTitle(title) }
        if (entries.isEmpty()) {
            item(key = "empty") {
                Box(Modifier.height(320.dp)) { MessageState(title = emptyTitle, message = emptyBody) }
            }
        }
        items(entries, key = { it.uri }) { entry ->
            val uri = Uri.parse(entry.uri)
            val meta = listOfNotNull(entry.sizeBytes?.let(::formatSize), formatRelative(entry.openedAtMillis, now))
            DocumentRow(
                name = entry.name,
                extension = resolveExtension(entry.name, mimeType = null),
                meta = meta.joinToString(" · "),
                isFavorite = entry.uri in favoriteUris,
                onClick = { onOpen(uri) },
                onToggleFavorite = { onToggleFavorite(entry) },
                actions = RowActions(
                    onShare = { context.shareDocument(uri) },
                    onOpenWith = { context.openWithOtherApp(uri) },
                    onAddToFolder = { onAddToFolder(entry) },
                ),
                modifier = Modifier.animateItem(),
            )
        }
    }
}
