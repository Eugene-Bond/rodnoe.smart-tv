# Testing and release evidence

Run the Vitest suite against request encoding, session recovery, malformed payloads, UTC timestamps, and storage isolation. Playwright runs the built demo with Chromium, Firefox, and WebKit. It covers navigating with a remote, restoring focus, local playback, live favorites, channel switching, archive, VOD search and episode hierarchies, watchlist, and demo sign-in. Test media comes from the original bundled fixture artwork.

Before a provider release, build and launch the subscriber version on each supported desktop browser, an Android TV emulator and physical TV, and the LG simulator and physical TV. Verify app launch, sign-in, session recovery, direct catalogue requests, live TV, an archive show, a movie, an episode, seeking, audio/subtitles where present, backgrounding, and repeated channel switching. Record model, firmware, browser/runtime, playback format, relevant HTTP status/CORS conditions, timing, and pass/fail. Sanitize records before sharing and enter the subscription only on the test device.

Measure first useful content, focus response, channel startup, and memory over repeated navigation and playback. Treat 100 ms focus response and two to three seconds for initial useful content on a healthy network as initial targets. Browser fixture results do not establish native or real provider playback readiness.

## Local verification for 0.1.0

The frozen offline install, formatting, lint, type checks, 9 unit tests, and 15 Playwright tests passed. Playwright ran Chromium, Firefox, and WebKit against both static builds. The subscriber build tests intercepted provider responses and checked the direct request destination and session handling. The browser demo rendered the bundled artwork and played its local video. The LG CLI built and inspected the IPK. Android web assets were built. APK/AAB compilation and installation were pending because this host has Java 8 and no Android SDK.

On macOS 27, if Playwright's Firefox cannot create a profile, use an isolated application-data directory for the run:

```sh
RODNOE_PLAYWRIGHT_FIREFOX_HOME="$(mktemp -d)" pnpm test:e2e
```
