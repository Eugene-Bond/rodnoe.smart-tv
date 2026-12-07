plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val releaseVersion = providers.environmentVariable("RODNOE_RELEASE_VERSION").orNull
val releaseCode = providers.environmentVariable("RODNOE_RELEASE_CODE").orNull?.toInt()
val releaseKeystore = providers.environmentVariable("RODNOE_RELEASE_KEYSTORE").orNull
val fireTvBuildTypes = listOf("fireTvTest", "fireTvRelease")

if (releaseVersion != null || releaseCode != null) {
    require(releaseVersion != null && releaseCode != null && releaseKeystore != null) {
        "A versioned release requires RODNOE_RELEASE_VERSION, RODNOE_RELEASE_CODE and a release signing keystore."
    }
}

fun signingValue(name: String): String =
    providers.environmentVariable(name).orNull?.takeIf { it.isNotBlank() }
        ?: error("Missing Android release signing value: $name")

android {
    namespace = "tv.rodnoe.client"
    compileSdk = 36

    defaultConfig {
        applicationId = "tv.rodnoe.client"
        minSdk = 26
        targetSdk = 36
        versionCode = releaseCode ?: 1
        versionName = releaseVersion ?: "0.1.0"
        buildConfigField("boolean", "FIRE_TV", "false")
    }

    buildFeatures { buildConfig = true }
    val productionSigning = releaseKeystore?.let { keystore ->
        signingConfigs.create("production") {
            storeFile = file(keystore)
            storePassword = signingValue("RODNOE_RELEASE_STORE_PASSWORD")
            keyAlias = signingValue("RODNOE_RELEASE_KEY_ALIAS")
            keyPassword = signingValue("RODNOE_RELEASE_KEY_PASSWORD")
        }
    }
    buildTypes {
        getByName("release") {
            signingConfig = productionSigning
        }
        create("fireTvTest") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".firetvtest"
            versionNameSuffix = "-firetv-test.9"
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += "debug"
            manifestPlaceholders["fireTvAppName"] = "Rodnoe TV VOD Test"
            buildConfigField("boolean", "FIRE_TV", "true")
        }
        create("fireTvRelease") {
            initWith(getByName("release"))
            applicationIdSuffix = ".firetv"
            matchingFallbacks += "release"
            manifestPlaceholders["fireTvAppName"] = "Rodnoe TV"
            buildConfigField("boolean", "FIRE_TV", "true")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlin { jvmToolchain(17) }
    sourceSets.getByName("debug").assets.srcDir("../../../dist/android-web")
    sourceSets.getByName("release").assets.srcDir("../../../dist/android-web")
    fireTvBuildTypes.forEach { variant ->
        sourceSets.getByName(variant) {
            manifest.srcFile("src/fireTvShared/AndroidManifest.xml")
            res.srcDir("src/fireTvShared/res")
            assets.srcDir("../../../dist/firetv-web")
        }
    }
}

androidComponents {
    fireTvBuildTypes.forEach { buildType ->
        beforeVariants(selector().withBuildType(buildType)) { variant ->
            // The first-generation Fire TV Stick 4K runs Fire OS 6 (API 25).
            variant.minSdk = 25
        }
    }
}

tasks.configureEach {
    val build = when (name) {
        "preDebugBuild", "preReleaseBuild" -> "android-web" to "build:android:assets"
        "preFireTvTestBuild", "preFireTvReleaseBuild" -> "firetv-web" to "build:firetv:assets"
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
