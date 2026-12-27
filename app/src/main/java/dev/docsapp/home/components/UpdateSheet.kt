package dev.docsapp.home.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.docsapp.R
import dev.docsapp.library.formatSize
import dev.docsapp.update.Release
import dev.docsapp.update.UpdatePhase
import dev.docsapp.update.UpdateUiState
import java.io.File

/** Shown above the documents while a newer version waits. */
@Composable
fun UpdateCard(version: String, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    Card(
        onClick = onOpen,
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.large,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            FolderIcon(Icons.Rounded.SystemUpdate, accent = true)
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.update_ready_title, version), style = MaterialTheme.typography.titleMedium)
                Text(
                    stringResource(R.string.update_ready_hint),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

/** App settings: the installed version, updates and the automatic check. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun UpdateSheet(
    state: UpdateUiState,
    onCheck: () -> Unit,
    onDownload: (Release) -> Unit,
    onCancel: () -> Unit,
    onInstall: (File) -> Unit,
    onAutoCheck: (Boolean) -> Unit,
    onDismiss: () -> Unit,
) {
    val phase = state.phase
    LaunchedEffect(phase) { if (phase is UpdatePhase.Ready) onInstall(phase.apk) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().padding(bottom = 16.dp)) {
            Text(
                stringResource(R.string.settings_title),
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp).semantics { heading() },
            )
            Column(
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                VersionSummary(state)
                PhaseStatus(phase)
                UpdateActions(state, onCheck, onDownload, onCancel, onInstall)
            }
            AutoCheckRow(state.autoCheck, onAutoCheck)
        }
    }
}

@Composable
private fun VersionSummary(state: UpdateUiState) {
    val release = state.available
    if (release != null) {
        Text(stringResource(R.string.update_ready_title, release.version), style = MaterialTheme.typography.titleMedium)
        if (release.notes.isNotEmpty()) Text(release.notes, style = MaterialTheme.typography.bodyMedium)
    }
    Text(
        stringResource(R.string.update_installed, state.installedVersion),
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun PhaseStatus(phase: UpdatePhase) {
    when (phase) {
        UpdatePhase.Idle -> Unit
        UpdatePhase.Checking -> LinearProgressIndicator(Modifier.fillMaxWidth())
        UpdatePhase.UpToDate -> StatusText(stringResource(R.string.update_none))
        is UpdatePhase.Downloading -> {
            Text(stringResource(R.string.update_downloading, phase.percent), style = MaterialTheme.typography.bodyMedium)
            LinearProgressIndicator(progress = { phase.percent / 100f }, modifier = Modifier.fillMaxWidth())
        }
        is UpdatePhase.Ready -> StatusText(stringResource(R.string.update_downloaded))
        is UpdatePhase.Failed -> StatusText(stringResource(phase.message), MaterialTheme.colorScheme.error)
    }
}

@Composable
private fun StatusText(text: String, color: Color = MaterialTheme.colorScheme.onSurface) {
    Text(
        text,
        style = MaterialTheme.typography.bodyMedium,
        color = color,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}

@Composable
private fun UpdateActions(
    state: UpdateUiState,
    onCheck: () -> Unit,
    onDownload: (Release) -> Unit,
    onCancel: () -> Unit,
    onInstall: (File) -> Unit,
) {
    val phase = state.phase
    val release = state.available
    val wide = Modifier.fillMaxWidth().heightIn(min = 48.dp)
    when {
        phase is UpdatePhase.Downloading ->
            TextButton(onClick = onCancel, modifier = wide) { Text(stringResource(R.string.action_cancel)) }
        phase is UpdatePhase.Ready ->
            Button(onClick = { onInstall(phase.apk) }, modifier = wide) { Text(stringResource(R.string.update_install)) }
        release != null -> Button(
            onClick = { onDownload(release) },
            enabled = phase != UpdatePhase.Checking,
            modifier = wide,
        ) { Text(stringResource(R.string.update_start, formatSize(release.sizeBytes))) }
        else -> OutlinedButton(
            onClick = onCheck,
            enabled = phase != UpdatePhase.Checking,
            modifier = wide,
        ) { Text(stringResource(if (phase == UpdatePhase.Checking) R.string.update_checking else R.string.update_check)) }
    }
}

@Composable
private fun AutoCheckRow(checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .toggleable(value = checked, role = Role.Switch, onValueChange = onChange)
            .padding(horizontal = 24.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(stringResource(R.string.update_auto), style = MaterialTheme.typography.titleMedium)
            Text(
                stringResource(R.string.update_auto_hint),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Switch(checked = checked, onCheckedChange = null)
    }
}
