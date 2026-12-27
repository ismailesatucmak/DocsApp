package dev.docsapp.navigation

import android.net.Uri
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.res.stringResource
import dev.docsapp.R
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import dev.docsapp.home.HomeScreen
import dev.docsapp.viewer.ViewerScreen
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.Serializable

@Serializable
data object HomeRoute

@Serializable
data class ViewerRoute(val uri: String)

private const val TRANSITION_MS = 200

/** [incomingDocuments] carries files opened from other apps ("Open with"). */
@Composable
fun DocsNavHost(incomingDocuments: Flow<Uri>) {
    val navController = rememberNavController()

    // Set by the open viewer; the edits live only in its editor, so opening another file would lose them.
    var hasUnsavedEdits by remember { mutableStateOf(false) }
    var waiting by remember { mutableStateOf<Uri?>(null) }

    // Replaces a viewer that is already open. launchSingleTop would keep that viewer and its old document.
    val replaceViewer = { uri: Uri ->
        navController.navigate(ViewerRoute(uri.toString())) {
            popUpTo<ViewerRoute> { inclusive = true }
        }
    }
    LaunchedEffect(incomingDocuments) {
        incomingDocuments.collect { uri -> if (hasUnsavedEdits) waiting = uri else replaceViewer(uri) }
    }
    waiting?.let { uri ->
        AlertDialog(
            onDismissRequest = { waiting = null },
            title = { Text(stringResource(R.string.unsaved_title)) },
            text = { Text(stringResource(R.string.unsaved_replace_body)) },
            confirmButton = {
                TextButton(onClick = { waiting = null; replaceViewer(uri) }) {
                    Text(stringResource(R.string.unsaved_replace), color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { waiting = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }

    NavHost(
        navController = navController,
        startDestination = HomeRoute,
        enterTransition = { fadeIn(tween(TRANSITION_MS)) },
        exitTransition = { fadeOut(tween(TRANSITION_MS)) },
    ) {
        composable<HomeRoute> {
            HomeScreen(onOpenDocument = { uri -> navController.navigate(ViewerRoute(uri.toString())) })
        }
        composable<ViewerRoute> {
            ViewerScreen(
                onBack = {
                    if (!navController.popBackStack()) navController.navigate(HomeRoute)
                },
                // A saved copy replaces the original on the back stack so back returns to where the user came from.
                onOpenCopy = replaceViewer,
                onUnsavedEdits = { hasUnsavedEdits = it },
            )
        }
    }
}
