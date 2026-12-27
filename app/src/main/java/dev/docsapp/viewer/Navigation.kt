package dev.docsapp.viewer

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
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
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.docsapp.R

private val LEVEL_INDENT = 16.dp
private const val MAX_INDENT_LEVEL = 5

/** The page number typed by the user, or null when it isn't a page of this document. */
internal fun parsePage(text: String, pages: Int): Int? = text.trim().toIntOrNull()?.takeIf { it in 1..pages }

@Composable
fun GoToPageDialog(pages: Int, onGo: (Int) -> Unit, onDismiss: () -> Unit) {
    var text by remember { mutableStateOf("") }
    var showError by remember { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    val submit = {
        val page = parsePage(text, pages)
        if (page == null) showError = true else onGo(page)
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.menu_go_to_page)) },
        text = {
            OutlinedTextField(
                value = text,
                onValueChange = { text = it; showError = false },
                modifier = Modifier.fillMaxWidth().focusRequester(focus),
                placeholder = { Text(stringResource(R.string.go_to_page_hint, pages)) },
                isError = showError,
                supportingText = if (showError) ({ Text(stringResource(R.string.go_to_page_error, pages)) }) else null,
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Go),
                keyboardActions = KeyboardActions(onGo = { submit() }),
            )
        },
        confirmButton = { TextButton(onClick = submit) { Text(stringResource(R.string.go_to_page_confirm)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OutlineSheet(entries: List<OutlineEntry>, onOpen: (Int) -> Unit, onDismiss: () -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Text(
            text = stringResource(R.string.menu_outline),
            style = MaterialTheme.typography.titleLarge,
            modifier = Modifier.padding(start = 24.dp, end = 24.dp, bottom = 12.dp),
        )
        LazyColumn {
            itemsIndexed(entries) { index, entry ->
                val top = entry.level == 0
                Text(
                    text = entry.title,
                    style = if (top) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium,
                    color = if (top) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpen(index) }
                        .heightIn(min = 48.dp)
                        .padding(start = 24.dp + LEVEL_INDENT * entry.level.coerceAtMost(MAX_INDENT_LEVEL), end = 24.dp)
                        .padding(vertical = 8.dp)
                        .wrapContentHeight(),
                )
            }
        }
    }
}
