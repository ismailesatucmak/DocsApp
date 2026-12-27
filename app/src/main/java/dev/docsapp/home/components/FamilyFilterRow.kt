package dev.docsapp.home.components

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import dev.docsapp.R
import dev.docsapp.document.FileFamily
import dev.docsapp.ui.theme.LocalFileTypeColors

private const val SELECTED_TINT_ALPHA = 0.16f

@StringRes
fun FileFamily.labelRes(): Int = when (this) {
    FileFamily.Word -> R.string.family_word
    FileFamily.Sheet -> R.string.family_sheet
    FileFamily.Slides -> R.string.family_slides
    FileFamily.Pdf -> R.string.family_pdf
    FileFamily.Book -> R.string.family_book
    FileFamily.Image -> R.string.family_image
    FileFamily.Text -> R.string.family_text
    FileFamily.Other -> R.string.family_other
}

/** "Tümü" + one chip per family that actually has documents; chip color matches the file-type badge. */
@Composable
fun FamilyFilterRow(
    selected: FileFamily?,
    counts: Map<FileFamily, Int>,
    total: Int,
    onSelect: (FileFamily?) -> Unit,
    modifier: Modifier = Modifier,
) {
    val families = FileFamily.entries.filter { (counts[it] ?: 0) > 0 }
    LazyRow(
        modifier = modifier,
        contentPadding = PaddingValues(horizontal = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item(key = "all") {
            FamilyChip(
                label = stringResource(R.string.family_all),
                count = total,
                selected = selected == null,
                accent = MaterialTheme.colorScheme.primary,
                onClick = { onSelect(null) },
            )
        }
        items(families, key = { it.name }) { family ->
            FamilyChip(
                label = stringResource(family.labelRes()),
                count = counts[family] ?: 0,
                selected = selected == family,
                accent = LocalFileTypeColors.current.of(family),
                onClick = { onSelect(if (selected == family) null else family) },
            )
        }
    }
}

@Composable
private fun FamilyChip(label: String, count: Int, selected: Boolean, accent: Color, onClick: () -> Unit) {
    FilterChip(
        selected = selected,
        onClick = onClick,
        label = { Text("$label  $count", style = MaterialTheme.typography.labelLarge) },
        shape = CircleShape,
        colors = FilterChipDefaults.filterChipColors(
            selectedContainerColor = accent.copy(alpha = SELECTED_TINT_ALPHA),
            selectedLabelColor = accent,
            labelColor = MaterialTheme.colorScheme.onSurfaceVariant,
        ),
        border = FilterChipDefaults.filterChipBorder(
            enabled = true,
            selected = selected,
            borderColor = MaterialTheme.colorScheme.outline,
            selectedBorderColor = Color.Transparent,
        ),
    )
}
