package dev.docsapp.viewer

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.only
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.FileCopy
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.docsapp.R
import dev.docsapp.ui.screenInsets

/** Top bar while editing: done, name with save status, and the save actions. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EditTopBar(
    name: String,
    dirty: Boolean,
    edit: EditState,
    onDone: () -> Unit,
    onSave: () -> Unit,
    onSaveCopy: () -> Unit,
) {
    var menuOpen by remember { mutableStateOf(false) }
    val status = when {
        edit.saving -> stringResource(R.string.edit_status_saving)
        dirty -> stringResource(R.string.edit_status_dirty)
        else -> stringResource(R.string.edit_status_clean)
    }
    Column {
        TopAppBar(
            expandedHeight = viewerBarHeight(),
            windowInsets = screenInsets.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal),
            navigationIcon = {
                IconButton(onClick = onDone) {
                    Icon(Icons.Rounded.Check, contentDescription = stringResource(R.string.edit_done))
                }
            },
            title = {
                Column {
                    Text(name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        status,
                        style = MaterialTheme.typography.labelMedium,
                        color = if (dirty && !edit.saving) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            },
            actions = {
                if (edit.canOverwrite) {
                    Button(onClick = onSave, enabled = dirty && !edit.saving) { Text(stringResource(R.string.action_save)) }
                } else {
                    FilledTonalButton(onClick = onSaveCopy, enabled = !edit.saving) { Text(stringResource(R.string.action_save_copy_short)) }
                }
                Box {
                    IconButton(onClick = { menuOpen = true }) {
                        Icon(Icons.Rounded.MoreVert, contentDescription = stringResource(R.string.action_more))
                    }
                    DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                        DropdownMenuItem(
                            text = { Text(stringResource(R.string.action_save_copy)) },
                            leadingIcon = { Icon(Icons.Rounded.FileCopy, contentDescription = null) },
                            enabled = !edit.saving,
                            onClick = { menuOpen = false; onSaveCopy() },
                        )
                        if (!edit.canOverwrite) {
                            DropdownMenuItem(
                                text = { Text(stringResource(R.string.edit_read_only)) },
                                leadingIcon = { Icon(Icons.Rounded.Lock, contentDescription = null) },
                                enabled = false,
                                onClick = {},
                            )
                        }
                    }
                }
            },
            colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
        )
        if (edit.saving) LinearProgressIndicator(Modifier.fillMaxWidth()) else HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    }
}

/**
 * Asked when leaving (or finishing editing) with unsaved changes. "Kaydet" only appears when the file can be
 * overwritten; discarding always leaves the viewer because the edits live only in the editor's memory.
 */
@Composable
fun UnsavedChangesDialog(
    canOverwrite: Boolean,
    onSave: () -> Unit,
    onSaveCopy: () -> Unit,
    onDiscard: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.unsaved_title)) },
        text = { Text(stringResource(R.string.unsaved_body)) },
        confirmButton = {
            Column {
                if (canOverwrite) TextButton(onClick = onSave) { Text(stringResource(R.string.action_save)) }
                TextButton(onClick = onSaveCopy) { Text(stringResource(R.string.action_save_copy)) }
                TextButton(onClick = onDiscard) {
                    Text(stringResource(R.string.unsaved_discard), color = MaterialTheme.colorScheme.error)
                }
                TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) }
            }
        },
    )
}
