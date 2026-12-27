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
import dev.docsapp.library.DocumentItem
import dev.docsapp.library.RenameError
import dev.docsapp.library.RenameResult
import dev.docsapp.library.baseName
import dev.docsapp.library.formatSize
import dev.docsapp.library.validateRename

@Composable
fun RenameDialog(currentName: String, onConfirm: (String) -> Unit, onDismiss: () -> Unit) {
    val initial = baseName(currentName)
    var field by remember { mutableStateOf(TextFieldValue(initial, selection = TextRange(0, initial.length))) }
    val result = validateRename(field.text, currentName)
    val error = (result as? RenameResult.Invalid)?.error?.takeIf { it != RenameError.Unchanged }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.rename_title)) },
        text = {
            OutlinedTextField(
                value = field,
                onValueChange = { field = it },
                singleLine = true,
                isError = error != null,
                supportingText = { Text(error?.let { stringResource(it.messageRes()) } ?: currentName.substringAfterLast('.', "").let { if (it.isEmpty()) "" else ".$it" }) },
                modifier = Modifier.focusRequester(focus),
            )
        },
        confirmButton = {
            TextButton(
                enabled = result is RenameResult.Valid,
                onClick = { (result as? RenameResult.Valid)?.let { onConfirm(it.fileName) } },
            ) { Text(stringResource(R.string.action_save)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

private fun RenameError.messageRes(): Int = when (this) {
    RenameError.Empty -> R.string.rename_error_empty
    RenameError.IllegalCharacters -> R.string.rename_error_chars
    RenameError.TooLong -> R.string.rename_error_long
    RenameError.Unchanged -> R.string.rename_error_empty
}

@Composable
fun DeleteDialog(items: List<DocumentItem>, onConfirm: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(if (items.size == 1) stringResource(R.string.delete_title) else stringResource(R.string.delete_many_title, items.size))
        },
        text = {
            val size = formatSize(items.sumOf { it.sizeBytes })
            Text(
                if (items.size == 1) {
                    stringResource(R.string.delete_body, items.single().name, size)
                } else {
                    stringResource(R.string.delete_many_body, size)
                },
            )
        },
        confirmButton = {
            TextButton(onClick = onConfirm) {
                Text(stringResource(R.string.action_delete), color = MaterialTheme.colorScheme.error)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}
