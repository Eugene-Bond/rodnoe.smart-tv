# Rodnoe TV

A client-side TV and OTT app for desktop browsers, Android TV, Google TV, and LG webOS. It uses the official Rodnoe.TV / FILE-TELEPORT API and plays media directly from each viewer’s device. Hosting the browser version only requires a static HTTPS site.

Choose English, Russian, Ukrainian, or German on the sign-in screen or under **Settings → Language**.

## Screenshots

Captured on Fire TV with the English interface. Channels, programme schedules, and on-demand titles and artwork use fictional examples.

**Home**

![Rodnoe TV home with a featured movie and a row of sample channels](docs/screenshots/home.png)

**Live TV**

![Live TV grid with fictional channel names, artwork and programmes](docs/screenshots/live-tv.png)

**TV Guide**

![Sample programme schedule with channel rows and a current-time marker](docs/screenshots/tv-guide.png)

**Movies**

![Movie catalogue with poster cards and genre filters](docs/screenshots/movies.png)

**TV Series**

![TV series catalogue with poster cards and genre filters](docs/screenshots/tv-series.png)

## Run the browser app

Use Node `24.22.3` and pnpm `10.12.2`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The development server starts in demo mode with a synthetic catalogue and bundled test video. After the initial install, the demo can run without an external network connection. Use Arrow keys, Enter, and Escape or Backspace. Mouse and Tab navigation also work. After signing out of demo mode, sign in with `demo` / `demo`. The protected demo channel uses PIN `1234`.

The demo accepts `?scenario=empty`, `?scenario=network`, `?scenario=expired`, and `?scenario=large`. These scenarios use the same screens and provider interface as a subscriber session.

```sh
pnpm build:web:demo   # dist/demo
pnpm preview          # serves dist/demo locally
pnpm build:web        # dist/web, subscriber sign-in
```

Serve the build directory over HTTP on localhost or deploy it to a static HTTPS origin. Real provider checks start with `pnpm dev:provider` or the deployed `dist/web` build. Enter the authorized subscription in the app. The provider must allow the site’s origin for API calls and compatible playback resources. `dist/web` is a static build and can be served under a subpath.

## Versioned releases

The [Release packages workflow](.github/workflows/release.yml) runs when you push a version tag such as `v1.2.3` or create that tag through GitHub. It builds from the tagged commit and attaches these files to the matching GitHub Release.

| Target                   | Release file                                               |
| ------------------------ | ---------------------------------------------------------- |
| Android TV and Google TV | Signed APK for sideloading and signed AAB for Play Console |
| Android-based Fire TV    | Signed APK for sideloading                                 |
| LG webOS                 | IPK for installation through LG Developer Mode             |
| Browser                  | ZIP of the subscriber build for static HTTPS hosting       |

The release also includes `SHA256SUMS.txt`. Tags use three numeric components, with an optional `v` prefix. The major component can be 0–2099, and the minor and patch components can be 0–999. Increase the version for each release to keep Android upgrades installable.

Before creating the first tag, add these repository secrets under **Settings → Secrets and variables → Actions**. Keep an encrypted backup of the release keystore and reuse its signing key for future updates.

| Secret                            | Value                                   |
| --------------------------------- | --------------------------------------- |
| `ANDROID_RELEASE_KEYSTORE_BASE64` | Base64-encoded Android release keystore |
| `ANDROID_RELEASE_STORE_PASSWORD`  | Keystore password                       |
| `ANDROID_RELEASE_KEY_ALIAS`       | Signing key alias                       |
| `ANDROID_RELEASE_KEY_PASSWORD`    | Signing key password                    |

The release uses the verified app packages after both build jobs succeed. The Fire TV release uses the application ID `tv.rodnoe.client.firetv` and starts with its own sign-in and preferences on first install.

## Build and install TV packages

**Android TV and Google TV.** Use JDK 17, Gradle 8.13, and Android SDK Platform 36 with Build Tools 35.0.0 or the versions requested by AGP 8.13.2. Build the web assets before building the APK or AAB.

```sh
pnpm build:android:assets
cd apps/android-tv
./gradlew assembleDebug bundleRelease
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

`pnpm build:android:demo` generates fixture assets for the same native app. Rebuild the subscriber assets before creating a release bundle. Configure your own signing credentials for release distribution.

**Fire TV.** Install the signed APK from the GitHub Release on an Android-based Fire OS device at API 25 or later. The app remembers approval for HTTP VOD from the configured provider server. Provider authentication and PIN validation use HTTPS.

```sh
adb install -r rodnoe-tv-fire-tv-1.2.3.apk
```

For local development, the Fire TV test APK uses a debug signature and a separate app ID.

```sh
pnpm build:firetv:assets
cd apps/android-tv
./gradlew --no-daemon assembleFireTvTest
adb install -r app/build/outputs/apk/fireTvTest/app-fireTvTest.apk
```

Open **Rodnoe TV VOD Test** from the Fire TV apps list. See [Amazon’s sideloading guide](https://developer.amazon.com/docs/fire-tv/installing-and-running-your-app).

**LG webOS.** Use the official `@webos-tools/cli` 3.2.6. Enable Developer Mode on the TV and configure the device using `ares-setup-device`.

```sh
pnpm build:webos:assets
ares-package --no-minify --outdir dist dist/webos
ares-install --device myTV dist/tv.rodnoe.client_0.1.0_all.ipk
ares-launch --device myTV tv.rodnoe.client
```

`pnpm build:webos:demo` stages fixture assets in `dist/webos` for an offline simulator or device test. Rebuild the subscriber assets before packaging for release. See [LG Developer Mode](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app).

## Verification

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium firefox webkit
pnpm build
pnpm test:e2e
```

Browser automation covers the shared workflows. Real-provider availability, codecs, remote hardware, and lifecycle behavior have their own acceptance checks. See [platform compatibility](docs/platform-compatibility.md), [testing](docs/testing.md), and [API coverage](docs/api-coverage.md).
