package dev.docsapp.update

import android.app.Application
import android.util.Log
import androidx.annotation.StringRes
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import dev.docsapp.R
import dev.docsapp.updateStore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException

private const val TAG = "Update"
private const val STOP_TIMEOUT_MS = 5_000L

sealed interface UpdatePhase {
    data object Idle : UpdatePhase
    data object Checking : UpdatePhase
    data object UpToDate : UpdatePhase
    data class Downloading(val percent: Int) : UpdatePhase
    data class Ready(val apk: File) : UpdatePhase
    data class Failed(@param:StringRes val message: Int) : UpdatePhase
}

data class UpdateUiState(
    val installedVersion: String = "",
    val autoCheck: Boolean = true,
    /** A version newer than this one, or null. */
    val available: Release? = null,
    val phase: UpdatePhase = UpdatePhase.Idle,
)

/** Finds, downloads and hands over new versions. Nothing is downloaded until the user asks for it. */
class UpdateViewModel(application: Application) : AndroidViewModel(application) {

    private val store = application.updateStore
    private val client = UpdateClient()
    private val installed = installedVersion(application)
    private val phase = MutableStateFlow<UpdatePhase>(UpdatePhase.Idle)
    private var work: Job? = null

    val state: StateFlow<UpdateUiState> = combine(store.autoCheck, store.lastFound, phase) { auto, found, phase ->
        UpdateUiState(installed, auto, found?.takeIf { isNewer(it.version, installed) }, phase)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS), UpdateUiState(installed))

    init {
        // An APK left from an earlier run is either installed already or will be downloaded again.
        viewModelScope.launch(Dispatchers.IO) { updateDirectory(application).deleteRecursively() }
    }

    fun setAutoCheck(on: Boolean) {
        viewModelScope.launch { store.setAutoCheck(on) }
    }

    /** At most one quiet check a day; being offline is not worth a message. */
    fun checkIfDue() {
        if (work?.isActive == true) return
        work = viewModelScope.launch {
            if (!store.autoCheck.first() || !isCheckDue(store.lastCheckMillis(), System.currentTimeMillis())) return@launch
            try {
                findRelease()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "Automatic check failed", e)
            }
        }
    }

    fun checkNow() = start(UpdatePhase.Checking, R.string.update_check_failed) {
        val found = findRelease()
        phase.value = if (found != null && isNewer(found.version, installed)) UpdatePhase.Idle else UpdatePhase.UpToDate
    }

    fun download(release: Release) = start(UpdatePhase.Downloading(0), R.string.update_download_failed) {
        val directory = updateDirectory(getApplication())
        val apk = File(directory, "DocsApp-v${release.version}.apk")
        withContext(Dispatchers.IO) {
            directory.deleteRecursively()
            if (!directory.mkdirs()) throw IOException("Can't create $directory")
        }
        client.download(release, apk) { phase.value = UpdatePhase.Downloading(it) }
        phase.value = when (withContext(Dispatchers.IO) { checkApk(getApplication(), apk) }) {
            ApkCheck.Ok -> UpdatePhase.Ready(apk)
            ApkCheck.NotAnUpdate -> UpdatePhase.Failed(R.string.update_not_newer)
            ApkCheck.OtherSigner -> UpdatePhase.Failed(R.string.update_other_signer)
        }
    }

    fun cancelDownload() {
        work?.cancel()
        phase.value = UpdatePhase.Idle
    }

    fun install(apk: File) {
        try {
            if (!apk.exists()) throw IOException("Android cleared the download")
            openInstaller(getApplication(), apk)
        } catch (e: Exception) {
            Log.w(TAG, "Installer did not open", e)
            phase.value = UpdatePhase.Failed(R.string.update_install_failed)
        }
    }

    private suspend fun findRelease(): Release? = client.latest().also { store.saveCheck(System.currentTimeMillis(), it) }

    /** Replaces a quiet check that may be running; the buttons are disabled while one of these runs. */
    private fun start(initial: UpdatePhase, @StringRes failure: Int, block: suspend () -> Unit) {
        work?.cancel()
        phase.value = initial
        work = viewModelScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: DamagedDownloadException) {
                Log.w(TAG, "Damaged download", e)
                phase.value = UpdatePhase.Failed(R.string.update_damaged)
            } catch (e: Exception) {
                Log.w(TAG, "Update step failed", e)
                phase.value = UpdatePhase.Failed(failure)
            }
        }
    }
}
