package dev.docsapp.home.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Collections
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.docsapp.R
import dev.docsapp.library.RenameError
import dev.docsapp.library.RenameResult
import dev.docsapp.library.validateRename
import dev.docsapp.pdf.PdfSource

enum class PdfTool { Merge, FromImages }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PdfToolsSheet(onPick: (PdfTool) -> Unit, onDismiss: () -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            Text(
                stringResource(R.string.pdf_tools),
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp).semantics { heading() },
            )
            ToolRow(Icons.Rounded.PictureAsPdf, R.string.pdf_merge, R.string.pdf_merge_hint) { onPick(PdfTool.Merge) }
            ToolRow(Icons.Rounded.Collections, R.string.pdf_from_images, R.string.pdf_from_images_hint) { onPick(PdfTool.FromImages) }
            Text(
                stringResource(R.string.pdf_extract_where),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 12.dp),
            )
        }
    }
}

@Composable
private fun ToolRow(icon: ImageVector, title: Int, hint: Int, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .clickable(onClick = onClick)
            .padding(horizontal = 24.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        FolderIcon(icon, accent = true)
        Column(Modifier.weight(1f)) {
            Text(stringResource(title), style = MaterialTheme.typography.titleMedium)
            Text(
                stringResource(hint),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/** Name of the new PDF and the order of its parts. */
@Composable
fun NewPdfDialog(
    tool: PdfTool,
    sources: List<PdfSource>,
    onConfirm: (name: String, ordered: List<PdfSource>) -> Unit,
    onDismiss: () -> Unit,
) {
    val initial = stringResource(if (tool == PdfTool.Merge) R.string.pdf_merge_name else R.string.pdf_images_name)
    var name by remember { mutableStateOf(initial) }
    var ordered by remember { mutableStateOf(sources) }
    val checked = validateRename(name, ".pdf")
    val move = { from: Int, to: Int -> ordered = ordered.toMutableList().apply { add(to, removeAt(from)) } }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (tool == PdfTool.Merge) R.string.pdf_merge else R.string.pdf_from_images)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val error = (checked as? RenameResult.Invalid)?.error
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    singleLine = true,
                    label = { Text(stringResource(R.string.pdf_new_name)) },
                    suffix = { Text(".pdf") },
                    isError = error != null,
                    supportingText = error?.let { { Text(stringResource(it.nameMessage())) } },
                )
                LazyColumn(Modifier.heightIn(max = 280.dp)) {
                    itemsIndexed(ordered) { index, source ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                "${index + 1}. ${source.name}",
                                style = MaterialTheme.typography.bodyMedium,
                                maxLines = 1,
                                overflow = TextOverflow.MiddleEllipsis,
                                modifier = Modifier.weight(1f),
                            )
                            IconButton(enabled = index > 0, onClick = { move(index, index - 1) }) {
                                Icon(Icons.Rounded.KeyboardArrowUp, stringResource(R.string.pdf_move_up, source.name))
                            }
                            IconButton(enabled = index < ordered.lastIndex, onClick = { move(index, index + 1) }) {
                                Icon(Icons.Rounded.KeyboardArrowDown, stringResource(R.string.pdf_move_down, source.name))
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                enabled = checked is RenameResult.Valid,
                onClick = { (checked as? RenameResult.Valid)?.let { onConfirm(it.fileName, ordered) } },
            ) { Text(stringResource(R.string.pdf_create)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

private fun RenameError.nameMessage(): Int = when (this) {
    RenameError.Empty, RenameError.Unchanged -> R.string.rename_error_empty
    RenameError.IllegalCharacters -> R.string.rename_error_chars
    RenameError.TooLong -> R.string.rename_error_long
}

/** Shown while a PDF is made; it can't be interrupted halfway. */
@Composable
fun PdfWorkingDialog() {
    AlertDialog(
        onDismissRequest = {},
        confirmButton = {},
        title = { Text(stringResource(R.string.pdf_working)) },
        text = { LinearProgressIndicator(Modifier.fillMaxWidth()) },
    )
}
