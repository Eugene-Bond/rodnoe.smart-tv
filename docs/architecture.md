# Architecture

`apps/tv-web` supplies the React UI, input, and platform selection. Android TV packages it into a trusted local WebView with a Kotlin, AndroidX WebKit, OkHttp, and Media3 host. LG packages a classic bundle targeted to Chromium 79 with a native HTML video player. Desktop browsers serve a static Vite build. Desktop HLS uses native playback when available or loads HLS.js for Media Source Extensions.

The normalized `Provider` interface is in `packages/provider-core`. The fixture implementation and live SDK implement the same contract. The SDK validates response envelopes and required row fields, maps provider errors to localized categories, serializes access through a bounded transport, and keeps session renewal single-flight. The Android bridge accepts only documented API commands and fields from the trusted main frame. All authenticated transport uses the direct HTTPS API.

TanStack Query manages server data and cancellation. Zustand manages app navigation and account-local playback history. Browser, Android WebView, and LG persist validated account-keyed library records. Provider sessions and authorized URLs live in memory. Android and Fire TV save the latest successful sign-in and the validated parental PIN in app-private storage encrypted with Android Keystore. The app starts a fresh provider session on launch and clears the saved credentials and PIN on sign-out. Browser and LG keep credentials in memory. Variant builds select the provider and assets without calling a shared service.

EPG timestamps use UTC epoch milliseconds in the domain and Unix seconds on the wire. Device-local formatting is display-only. Playback requests carry stable media IDs and archive start times, and resuming resolves a new URL.
