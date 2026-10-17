package dev.docsapp.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.docsapp.document.FileFamily
import dev.docsapp.ui.theme.LocalFileTypeColors

private const val BADGE_TINT_ALPHA = 0.14f
private const val LONG_LABEL_RATIO = 0.23f
private const val SHORT_LABEL_RATIO = 0.26f

/** Colored tile showing the file extension. Color is never the only signal: the extension is always printed. */
@Composable
fun FileTypeBadge(
    extension: String,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
) {
    val color = LocalFileTypeColors.current.of(FileFamily.fromExtension(extension))
    val label = extension.ifEmpty { "?" }.uppercase().take(4)
    Box(
        modifier = modifier
            .size(size)
            .background(color.copy(alpha = BADGE_TINT_ALPHA), MaterialTheme.shapes.small)
            .clearAndSetSemantics { },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            color = color,
            style = MaterialTheme.typography.labelSmall,
            // Scale with the tile so 4-letter labels fit even in the 32dp toolbar badge.
            fontSize = (size.value * if (label.length > 3) LONG_LABEL_RATIO else SHORT_LABEL_RATIO).sp,
            maxLines = 1,
            overflow = TextOverflow.Clip,
        )
    }
}
