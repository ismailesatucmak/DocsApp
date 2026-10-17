package dev.docsapp.navigation

import android.net.Uri
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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

    LaunchedEffect(incomingDocuments) {
        incomingDocuments.collect { uri ->
            navController.navigate(ViewerRoute(uri.toString())) { launchSingleTop = true }
        }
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
                onOpenCopy = { uri ->
                    navController.navigate(ViewerRoute(uri.toString())) {
                        popUpTo<ViewerRoute> { inclusive = true }
                    }
                },
            )
        }
    }
}
