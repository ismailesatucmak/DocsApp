plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "dev.docsapp"
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.docsapp"
        minSdk = 26
        targetSdk = 36
        versionCode = 16
        versionName = "0.13.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName("debug")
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
    description = "Builds the release APK and copies it to the repository root."
    dependsOn("assembleRelease")
    val source = layout.buildDirectory.file("outputs/apk/release/app-release.apk")
    val target = rootProject.layout.projectDirectory.file("DocsApp-v${android.defaultConfig.versionName}.apk")
    doLast {
        source.get().asFile.copyTo(target.asFile, overwrite = true)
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
