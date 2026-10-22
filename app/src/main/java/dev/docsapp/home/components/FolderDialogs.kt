package dev.docsapp.home.components

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import dev.docsapp.R
import dev.docsapp.library.Folder
import dev.docsapp.library.FolderNameError
import dev.docsapp.library.validateFolderName

/** Name a new folder, or rename [renaming]. */
@Composable
fun FolderNameDialog(
    folders: List<Folder>,
    onConfirm: (String) -> Unit,
    onDismiss: () -> Unit,
    renaming: Folder? = null,
) {
    val initial = renaming?.name.orEmpty()
    var field by remember { mutableStateOf(TextFieldValue(initial, selection = TextRange(0, initial.length))) }
    val error = validateFolderName(field.text, folders, renamingId = renaming?.id)
    // "Empty" is the starting state, not a mistake: only explain it once the user typed something.
    val shownError = error?.takeIf { it != FolderNameError.Empty || field.text.isNotEmpty() }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (renaming == null) R.string.folder_new else R.string.folder_rename_title)) },
        text = {
            OutlinedTextField(
                value = field,
                onValueChange = { field = it },
                singleLine = true,
                label = { Text(stringResource(R.string.folder_name_hint)) },
                isError = shownError != null,
                supportingText = shownError?.let { { Text(stringResource(it.messageRes())) } },
                modifier = Modifier.focusRequester(focus),
            )
        },
        confirmButton = {
            TextButton(enabled = error == null, onClick = { onConfirm(field.text.trim()) }) {
                Text(stringResource(if (renaming == null) R.string.folder_create else R.string.action_save))
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

private fun FolderNameError.messageRes(): Int = when (this) {
    FolderNameError.Empty -> R.string.folder_name_error_empty
    FolderNameError.TooLong -> R.string.folder_name_error_long
    FolderNameError.Duplicate -> R.string.folder_name_error_duplicate
}

@Composable
fun DeleteFolderDialog(name: String, onConfirm: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.folder_delete_title)) },
        text = { Text(stringResource(R.string.folder_delete_body, name)) },
        confirmButton = {
            TextButton(onClick = onConfirm) {
                Text(stringResource(R.string.action_delete), color = MaterialTheme.colorScheme.error)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}
