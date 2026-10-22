package dev.docsapp.home.components

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.CreateNewFolder
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.FolderOff
import androidx.compose.material.icons.rounded.DriveFileRenameOutline
import androidx.compose.material.icons.rounded.IosShare
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarOutline
import androidx.compose.material3.Checkbox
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.docsapp.R
import dev.docsapp.ui.components.FileTypeBadge

/** Which overflow actions a row offers; rename/delete only exist for scanned files. */
data class RowActions(
    val onShare: () -> Unit,
    val onOpenWith: () -> Unit,
    val onAddToFolder: (() -> Unit)? = null,
    val onRemoveFromFolder: (() -> Unit)? = null,
    val onRename: (() -> Unit)? = null,
    val onDelete: (() -> Unit)? = null,
)

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun DocumentRow(
    name: String,
    extension: String,
    meta: String,
    isFavorite: Boolean,
    onClick: () -> Unit,
    onToggleFavorite: () -> Unit,
    actions: RowActions,
    modifier: Modifier = Modifier,
    /** Null outside selection mode; otherwise whether this row is picked (a tap toggles it). */
    selected: Boolean? = null,
    onLongClick: (() -> Unit)? = null,
) {
    val selecting = selected != null
    Row(
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 72.dp)
            .background(if (selected == true) MaterialTheme.colorScheme.primary.copy(alpha = 0.08f) else Color.Transparent)
            .combinedClickable(onClick = onClick, onLongClick = onLongClick)
            .padding(start = 20.dp, end = 4.dp, top = 10.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        FileTypeBadge(extension = extension)
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                meta,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 2.dp),
            )
        }
        if (selecting) {
            // The whole row toggles; the checkbox only shows the state (and reads it out to TalkBack).
            Checkbox(checked = selected == true, onCheckedChange = null, modifier = Modifier.padding(end = 16.dp))
        } else {
            IconButton(onClick = onToggleFavorite) {
                Icon(
                    imageVector = if (isFavorite) Icons.Rounded.Star else Icons.Rounded.StarOutline,
                    contentDescription = stringResource(if (isFavorite) R.string.favorite_remove else R.string.favorite_add),
                    tint = if (isFavorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            RowMenu(actions)
        }
    }
}

@Composable
private fun RowMenu(actions: RowActions) {
    var open by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { open = true }) {
            Icon(Icons.Rounded.MoreVert, contentDescription = stringResource(R.string.action_more))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            MenuItem(R.string.action_share, Icons.Rounded.IosShare) { open = false; actions.onShare() }
            MenuItem(R.string.action_open_with, Icons.AutoMirrored.Rounded.OpenInNew) { open = false; actions.onOpenWith() }
            actions.onAddToFolder?.let { add ->
                MenuItem(R.string.action_add_to_folder, Icons.Rounded.CreateNewFolder) { open = false; add() }
            }
            actions.onRemoveFromFolder?.let { remove ->
                MenuItem(R.string.folder_remove, Icons.Rounded.FolderOff) { open = false; remove() }
            }
            actions.onRename?.let { rename ->
                MenuItem(R.string.action_rename, Icons.Rounded.DriveFileRenameOutline) { open = false; rename() }
            }
            actions.onDelete?.let { delete ->
                MenuItem(R.string.action_delete, Icons.Rounded.DeleteOutline, destructive = true) { open = false; delete() }
            }
        }
    }
}

@Composable
private fun MenuItem(label: Int, icon: ImageVector, destructive: Boolean = false, onClick: () -> Unit) {
    val color = if (destructive) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface
    DropdownMenuItem(
        text = { Text(stringResource(label), color = color) },
        leadingIcon = { Icon(icon, contentDescription = null, tint = color) },
        onClick = onClick,
    )
}
