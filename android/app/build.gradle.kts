import java.util.Properties

plugins {
    alias(libs.plugins.androidApplication)
    alias(libs.plugins.detekt)
    alias(libs.plugins.ktlint)
    alias(libs.plugins.composeCompiler)
}

android {
    namespace = "com.openclaw.android"
    compileSdk = 36

    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }

    defaultConfig {
        applicationId = "com.androclaw.android"
        minSdk = 24
        //noinspection ExpiredTargetSdkVersion
        targetSdk = 28
        versionCode = 200
        versionName = "0.2"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }

        // Bootstrap download — URL, mirrors and SHA-256 are pinned in the APK (the trust root).
        // Mirrors are prefixes put in front of the upstream URL; they are safe because the
        // downloaded bytes must match BOOTSTRAP_SHA256 whichever candidate served them.
        // Changing the bootstrap version means updating all of these and releasing a new APK.
        buildConfigField(
            "String",
            "BOOTSTRAP_URL",
            "\"https://github.com/termux/termux-packages/releases/download/bootstrap-2026.02.12-r1%2Bapt.android-7/bootstrap-aarch64.zip\"",
        )
        buildConfigField(
            "String",
            "BOOTSTRAP_SHA256",
            "\"ea2aeba8819e517db711f8c32369e89e7c52cee73e07930ff91185e1ab93f4f3\"",
        )
        buildConfigField(
            "String",
            "BOOTSTRAP_X86_URL",
            "\"https://github.com/termux/termux-packages/releases/download/bootstrap-2026.02.12-r1%2Bapt.android-7/bootstrap-x86_64.zip\"",
        )
        buildConfigField(
            "String",
            "BOOTSTRAP_X86_SHA256",
            "\"b7fd0f2e3a4de534be3144f9f91acc768630fc463eaf134ab2e64c545e834f7a\"",
        )
        buildConfigField("String", "BOOTSTRAP_MIRROR_PREFIXES", "\"https://ghfast.top/\"")
        // Diagnostic only: tells "upstream replaced the file" from "altered in transit" in the log.
        buildConfigField(
            "String",
            "BOOTSTRAP_DIGEST_API_URL",
            "\"https://api.github.com/repos/termux/termux-packages/releases/tags/bootstrap-2026.02.12-r1%2Bapt.android-7\"",
        )
    }

    signingConfigs {
        create("release") {
            val props = project.rootProject.file("local.properties")
            if (props.exists()) {
                val localProps = Properties().apply { props.inputStream().use { load(it) } }
                val storePath = localProps.getProperty("RELEASE_STORE_FILE", "")
                if (storePath.isNotEmpty()) {
                    storeFile = file(storePath)
                    storePassword = localProps.getProperty("RELEASE_STORE_PASSWORD", "")
                    keyAlias = localProps.getProperty("RELEASE_KEY_ALIAS", "")
                    keyPassword = localProps.getProperty("RELEASE_KEY_PASSWORD", "")
                }
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
            isShrinkResources = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-DEBUG"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    @Suppress("UnstableApiUsage")
    testOptions {
        unitTests.all {
            it.useJUnitPlatform()
            // A failed test prints its message and stack in the log (CI keeps no test report file):
            // "AssertionFailedError at File.kt:239" alone cannot be told apart from an environment problem
            it.testLogging {
                events("failed")
                exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
                showStackTraces = true
            }
        }
        unitTests.isReturnDefaultValues = true
    }

    buildFeatures {
        compose = true
        viewBinding = true
        buildConfig = true
    }

    packaging {
        jniLibs { useLegacyPackaging = true }
        resources { excludes += "/META-INF/{AL2.0,LGPL2.1}" }
    }
}

dependencies {
    implementation(project(":terminal-emulator"))
    implementation(project(":terminal-view"))
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.material)
    implementation(libs.androidx.constraintlayout)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.gson)
    implementation(libs.okhttp)
    implementation(libs.bcprov)
    implementation(libs.commons.compress)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.foundation)
    implementation(libs.compose.ui)
    implementation(libs.compose.animation)
    implementation(libs.compose.tooling.preview)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.haze)
    implementation(libs.commonmark)
    implementation(libs.commonmark.tables)
    implementation(libs.commonmark.strikethrough)
    implementation(libs.commonmark.autolink)
    implementation(libs.commonmark.tasks)
    debugImplementation(libs.compose.tooling)
    debugImplementation(libs.compose.test.manifest)
    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.compose.ui.test)
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.0")
    // WebView + @JavascriptInterface — Android SDK built-in, no extra dependency

    // Test dependencies
    testImplementation(libs.junit5)
    testRuntimeOnly(libs.junit5.platform.launcher)
    testImplementation(libs.mockk)
    testImplementation(libs.kotlinx.coroutines.test)
}

// --- www build automation ---
// Builds the React UI (android/www) and copies dist/ into assets/www before every APK build.
val wwwProjectDir = file("$rootDir/www")
val assetsWwwDir = file("$projectDir/src/main/assets/www")

val buildWww by tasks.registering(Exec::class) {
    description = "Build React UI (npm run build)"
    group = "build"
    workingDir = wwwProjectDir
    commandLine("npm", "run", "build")
    inputs.dir(wwwProjectDir.resolve("src"))
    inputs.files(
        wwwProjectDir.resolve("package.json"),
        wwwProjectDir.resolve("index.html"),
        wwwProjectDir.resolve("package-lock.json"),
        wwwProjectDir.resolve("tsconfig.json"),
        wwwProjectDir.resolve("vite.config.ts"),
    )
    outputs.dir(wwwProjectDir.resolve("dist"))
}

val syncWwwAssets by tasks.registering(Sync::class) {
    description = "Copy React dist/ into assets/www/"
    group = "build"
    dependsOn(buildWww)
    from(wwwProjectDir.resolve("dist"))
    into(assetsWwwDir)
}

val buildGlibcCompat by tasks.registering(Exec::class) {
    description = "Build the x86_64 glibc syscall adapter from its reviewed sources"
    commandLine(
        "bash",
        "$rootDir/../scripts/build-glibc-compat.sh",
        androidComponents.sdkComponents.sdkDirectory
            .get()
            .asFile.absolutePath,
    )
    inputs.file(file("src/main/native/glibc-x86-access.S"))
    inputs.file(file("src/main/native/glibc-x86-poll.c"))
    inputs.file(file("$rootDir/../scripts/build-glibc-compat.sh"))
    outputs.file(file("src/main/assets/libandroclaw-x86.so"))
}

val validateReleaseSigning by tasks.registering {
    description = "Require a complete private signing configuration for release APKs"
    doLast {
        val config = android.signingConfigs.getByName("release")
        check(
            config.storeFile?.isFile == true &&
                !config.storePassword.isNullOrBlank() &&
                !config.keyAlias.isNullOrBlank() &&
                !config.keyPassword.isNullOrBlank(),
        ) {
            "Release signing is missing. Configure android/local.properties; see docs/androclaw/RELEASING.md."
        }
    }
}

tasks.matching { it.name == "preReleaseBuild" }.configureEach {
    dependsOn(validateReleaseSigning)
}

tasks.named("preBuild") {
    dependsOn(syncWwwAssets, buildGlibcCompat)
}

detekt {
    buildUponDefaultConfig = true
    allRules = false
    config.setFrom("$rootDir/detekt.yml")
}

tasks.withType<io.gitlab.arturbosch.detekt.Detekt>().configureEach {
    jvmTarget = "17"
    reports {
        html.required.set(true)
        sarif.required.set(true)
        xml.required.set(false)
        txt.required.set(false)
    }
}

tasks.withType<io.gitlab.arturbosch.detekt.DetektCreateBaselineTask>().configureEach {
    jvmTarget = "17"
}

configure<org.jlleitschuh.gradle.ktlint.KtlintExtension> {
    android.set(true)
    outputToConsole.set(true)
    ignoreFailures.set(false)
    filter {
        exclude("**/generated/**")
    }
}
