package dev.docsapp.ui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.union
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.platform.LocalConfiguration

private const val COMPACT_HEIGHT_DP = 480
private const val WIDE_WIDTH_DP = 600

/** A phone held sideways: bars and titles shrink so the content keeps most of the screen. */
@Composable
@ReadOnlyComposable
fun isCompactHeight(): Boolean = LocalConfiguration.current.screenHeightDp < COMPACT_HEIGHT_DP

/** Landscape phones and tablets: navigation moves from the bottom to the side. */
@Composable
@ReadOnlyComposable
fun isWideWindow(): Boolean = LocalConfiguration.current.screenWidthDp >= WIDE_WIDTH_DP

/** System bars plus the camera cutout, which sits at the side in landscape. */
val screenInsets: WindowInsets
    @Composable get() = WindowInsets.systemBars.union(WindowInsets.displayCutout)
