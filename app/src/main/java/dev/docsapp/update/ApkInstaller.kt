package dev.docsapp.update

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.os.Build
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import java.io.File

private const val APK_MIME = "application/vnd.android.package-archive"

enum class ApkCheck { Ok, NotAnUpdate, OtherSigner }

fun updateDirectory(context: Context): File = File(context.cacheDir, "updates")

fun installedVersion(context: Context): String =
    context.packageManager.getPackageInfo(context.packageName, 0).versionName.orEmpty()

/** Android refuses a foreign or older APK by itself, but only after a vague message; this says why beforehand. */
fun checkApk(context: Context, apk: File): ApkCheck {
    val packages = context.packageManager
    val archive = packages.getPackageArchiveInfo(apk.path, signerFlag) ?: return ApkCheck.NotAnUpdate
    val installed = packages.getPackageInfo(context.packageName, signerFlag)
    if (archive.packageName != installed.packageName) return ApkCheck.NotAnUpdate
    if (PackageInfoCompat.getLongVersionCode(archive) <= PackageInfoCompat.getLongVersionCode(installed)) return ApkCheck.NotAnUpdate
    // Some Android versions don't report the signer of a file; the installer still compares it.
    val signers = archive.signers()
    return if (signers.isEmpty() || signers == installed.signers()) ApkCheck.Ok else ApkCheck.OtherSigner
}

/** Opens Android's own install screen, where the user confirms. It also asks for the "install unknown apps" switch. */
fun openInstaller(context: Context, apk: File) {
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.updates", apk)
    context.startActivity(
        Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, APK_MIME)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK),
    )
}

@Suppress("DEPRECATION")
private val signerFlag: Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES

@Suppress("DEPRECATION")
private fun PackageInfo.signers(): Set<Signature> {
    val found = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) signingInfo?.apkContentsSigners else signatures
    return found?.toSet().orEmpty()
}
