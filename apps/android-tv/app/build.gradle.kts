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
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlin { jvmToolchain(17) }
    sourceSets.getByName("main").assets.srcDir("../../../dist/android-web")
}

val webBuild = rootProject.file("../../dist/android-web/index.html")
tasks.named("preBuild") {
    doFirst { check(webBuild.isFile) { "Run pnpm build:android:assets at the workspace root first." } }
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.media3:media3-exoplayer:1.8.0")
    implementation("androidx.media3:media3-exoplayer-hls:1.8.0")
    implementation("androidx.media3:media3-ui:1.8.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
}
