import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

// The permanent release key lives outside the repository. Android installs an update only when it carries the same key,
// so losing this folder ends updates for everyone. Without it (someone else's clone) the debug key is used.
val signingDir = file(System.getenv("DOCSAPP_SIGNING_DIR") ?: "${System.getProperty("user.home")}/.docsapp-signing")
val signingProperties = signingDir.resolve("signing.properties").takeIf { it.isFile }
    ?.let { source -> Properties().apply { source.inputStream().use(::load) } }

android {
    namespace = "dev.docsapp"
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.docsapp"
        minSdk = 26
        targetSdk = 36
        versionCode = 19
        versionName = "0.15.1"
    }

    signingConfigs {
        signingProperties?.let { properties ->
            create("release") {
                storeFile = signingDir.resolve(properties.getProperty("storeFile"))
                storePassword = properties.getProperty("password")
                keyAlias = properties.getProperty("keyAlias")
                keyPassword = properties.getProperty("password")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
    }

    androidResources {
        // The viewer bundle ships wasm and hashed chunks; keep them uncompressed for fast WebView reads.
        noCompress += listOf("wasm")
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

// Builds the offline viewer bundle (web/) into src/main/assets/viewer before every Android build.
// Inputs/outputs make it a no-op when web/ has not changed.
val webDir = rootProject.file("web")
val buildViewer by tasks.registering(Exec::class) {
    group = "build"
    description = "Builds the WebView viewer bundle with Vite."
    workingDir = webDir
    val npm = if (System.getProperty("os.name").lowercase().contains("windows")) "npm.cmd" else "npm"
    commandLine(npm, "run", "build")
    inputs.dir(webDir.resolve("src"))
    inputs.files(
        webDir.resolve("package.json"),
        webDir.resolve("package-lock.json"),
        webDir.resolve("vite.config.ts"),
        webDir.resolve("index.html"),
    )
    outputs.dir(layout.projectDirectory.dir("src/main/assets/viewer"))
}
tasks.named("preBuild") { dependsOn(buildViewer) }

// `gradlew exportApk` → builds the release APK and copies it to the project root for sideloading.
// A plain copy in doLast: declaring the repo root as a task output would overlap every other task's outputs.
val exportApk by tasks.registering {
    group = "distribution"
    description = "Builds the release APK and copies it to the repository root, replacing older exports."
    dependsOn("assembleRelease")
    val source = layout.buildDirectory.file("outputs/apk/release/app-release.apk")
    val target = rootProject.layout.projectDirectory.file("DocsApp-v${android.defaultConfig.versionName}.apk")
    val exportName = Regex("""DocsApp-v\d+(\.\d+)*\.apk""")
    val permanentKey = signingProperties != null
    doLast {
        if (!permanentKey) logger.warn("Signed with the debug key: this APK can't update an app from GitHub Releases.")
        source.get().asFile.copyTo(target.asFile, overwrite = true)
        // Only the newest export stays; older ones can be rebuilt from git.
        target.asFile.parentFile.listFiles { file -> exportName.matches(file.name) && file.name != target.asFile.name }.orEmpty()
            .forEach { old -> if (old.delete()) logger.lifecycle("Old APK removed: ${old.name}") else logger.warn("Could not remove ${old.name}") }
        logger.lifecycle("APK exported: ${target.asFile.name}")
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.webkit)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.pdfbox.android)

    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.ui.graphics)
    implementation(libs.compose.ui.tooling.preview)
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons)
    debugImplementation(libs.compose.ui.tooling)

    testImplementation(libs.junit)
}
