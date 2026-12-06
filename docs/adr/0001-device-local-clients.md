# ADR 0001 — Device-local provider access and playback

Accepted. Package a shared React application for each TV platform and publish a static browser build. Give the TypeScript provider SDK an injectable transport. Use browser fetch for the browser and LG, and a narrow Kotlin bridge for Android TV. Use Media3 on Android and the platform video element on LG. The desktop browser supports native video and loads HLS.js for supported MSE browsers when needed.

A provider session is scoped to the current installation and is kept in memory. LG packaged apps cannot use cookies, so this build uses the documented explicit `sid` parameter. CORS, TLS, supported format, and provider registration are release gates. If a target is blocked, retain the fixture mode and document the specific incompatibility for the provider. Keep rendering and player adapters independent of provider wire fields.
