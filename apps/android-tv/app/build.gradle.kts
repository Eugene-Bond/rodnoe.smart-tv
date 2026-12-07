plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "tv.rodnoe.client"
    compileSdk = 36

    defaultConfig {
        applicationId = "tv.rodnoe.client"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("boolean", "FIRE_TV_VOD_TEST", "false")
    }

    buildFeatures { buildConfig = true }
    buildTypes {
        create("fireTvTest") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".firetvtest"
            versionNameSuffix = "-firetv-test.8"
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += "debug"
            buildConfigField("boolean", "FIRE_TV_VOD_TEST", "true")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlin { jvmToolchain(17) }
    sourceSets.getByName("debug").assets.srcDir("../../../dist/android-web")
    sourceSets.getByName("release").assets.srcDir("../../../dist/android-web")
    sourceSets.getByName("fireTvTest").assets.srcDir("../../../dist/firetv-web")
}

androidComponents {
    beforeVariants(selector().withBuildType("fireTvTest")) { variant ->
        // The first-generation Fire TV Stick 4K runs Fire OS 6 (API 25).
        variant.minSdk = 25
    }
}

tasks.configureEach {
    val build = when (name) {
        "preDebugBuild", "preReleaseBuild" -> "android-web" to "build:android:assets"
        "preFireTvTestBuild" -> "firetv-web" to "build:firetv:assets"
        else -> return@configureEach
    }
    val webBuild = rootProject.file("../../dist/${build.first}/index.html")
    doFirst { check(webBuild.isFile) { "Run pnpm ${build.second} at the workspace root first." } }
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.media3:media3-exoplayer:1.8.0")
    implementation("androidx.media3:media3-exoplayer-hls:1.8.0")
    implementation("androidx.media3:media3-ui:1.8.0")
    implementation("androidx.media3:media3-datasource-okhttp:1.8.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
}
