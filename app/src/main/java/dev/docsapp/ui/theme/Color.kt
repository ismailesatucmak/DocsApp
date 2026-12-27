package dev.docsapp.ui.theme

import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import dev.docsapp.document.FileFamily

// Values mirror docs/DESIGN.md and web/src/styles/tokens.css.

internal val LightColors = lightColorScheme(
    primary = Color(0xFF0F766E),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFCCEFEA),
    onPrimaryContainer = Color(0xFF053F3A),
    secondary = Color(0xFF5C5A55),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFE6E3DA),
    onSecondaryContainer = Color(0xFF1C1B19),
    background = Color(0xFFF7F6F2),
    onBackground = Color(0xFF1C1B19),
    surface = Color(0xFFF7F6F2),
    onSurface = Color(0xFF1C1B19),
    surfaceVariant = Color(0xFFEFEDE6),
    onSurfaceVariant = Color(0xFF5C5A55),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFFBFAF7),
    surfaceContainer = Color(0xFFFFFFFF),
    surfaceContainerHigh = Color(0xFFF2F0EA),
    surfaceContainerHighest = Color(0xFFEFEDE6),
    outline = Color(0xFFDAD7CE),
    outlineVariant = Color(0xFFE8E5DC),
    error = Color(0xFFB42318),
    onError = Color(0xFFFFFFFF),
    // Snackbars.
    inverseSurface = Color(0xFF2E2D2A),
    inverseOnSurface = Color(0xFFF7F6F2),
    inversePrimary = Color(0xFF2DD4BF),
)

internal val DarkColors = darkColorScheme(
    primary = Color(0xFF2DD4BF),
    onPrimary = Color(0xFF042F2E),
    primaryContainer = Color(0xFF0B4A45),
    onPrimaryContainer = Color(0xFFB7F1E8),
    secondary = Color(0xFFA8A59D),
    onSecondary = Color(0xFF1C1B19),
    secondaryContainer = Color(0xFF34352F),
    onSecondaryContainer = Color(0xFFECEAE4),
    background = Color(0xFF121311),
    onBackground = Color(0xFFECEAE4),
    surface = Color(0xFF121311),
    onSurface = Color(0xFFECEAE4),
    surfaceVariant = Color(0xFF262724),
    onSurfaceVariant = Color(0xFFA8A59D),
    surfaceContainerLowest = Color(0xFF0D0E0C),
    surfaceContainerLow = Color(0xFF171816),
    surfaceContainer = Color(0xFF1B1C1A),
    surfaceContainerHigh = Color(0xFF222320),
    surfaceContainerHighest = Color(0xFF262724),
    outline = Color(0xFF3A3B37),
    outlineVariant = Color(0xFF2E2F2B),
    error = Color(0xFFF97066),
    onError = Color(0xFF2B0B08),
    inverseSurface = Color(0xFFECEAE4),
    inverseOnSurface = Color(0xFF1C1B19),
    inversePrimary = Color(0xFF0F766E),
)

@Immutable
data class FileTypeColors(
    val word: Color,
    val sheet: Color,
    val slides: Color,
    val pdf: Color,
    val book: Color,
    val image: Color,
    val text: Color,
    val other: Color,
) {
    fun of(family: FileFamily): Color = when (family) {
        FileFamily.Word -> word
        FileFamily.Sheet -> sheet
        FileFamily.Slides -> slides
        FileFamily.Pdf -> pdf
        FileFamily.Book -> book
        FileFamily.Image -> image
        FileFamily.Text -> text
        FileFamily.Other -> other
    }
}

internal val LightFileTypeColors = FileTypeColors(
    word = Color(0xFF2563EB),
    sheet = Color(0xFF16A34A),
    slides = Color(0xFFEA580C),
    pdf = Color(0xFFDC2626),
    book = Color(0xFFA16207),
    image = Color(0xFFDB2777),
    text = Color(0xFF64748B),
    other = Color(0xFF7C3AED),
)

internal val DarkFileTypeColors = FileTypeColors(
    word = Color(0xFF60A5FA),
    sheet = Color(0xFF4ADE80),
    slides = Color(0xFFFB923C),
    pdf = Color(0xFFF87171),
    book = Color(0xFFEAB308),
    image = Color(0xFFF472B6),
    text = Color(0xFF94A3B8),
    other = Color(0xFFA78BFA),
)

val LocalFileTypeColors = staticCompositionLocalOf { LightFileTypeColors }
