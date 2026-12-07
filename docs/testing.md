# Testing and release evidence

Run the Vitest suite against request encoding, session recovery, malformed payloads, UTC timestamps, and storage isolation. Playwright runs the built demo with Chromium, Firefox, and WebKit. It covers keyboard navigation, focus restoration, channel switching, guide dates, programme details, catch-up resume, switching back to live, VOD search and episode hierarchies, watchlist, and demo sign-in. The demo plays bundled fixture media.

Before a provider release, build and launch the subscriber version on each supported desktop browser, an Android TV emulator and physical TV, and the LG simulator and physical TV. Verify app launch, sign-in, session recovery, direct catalogue requests, live TV, an archive show, a movie, an episode, seeking, audio/subtitles where present, backgrounding, and repeated channel switching. Record model, firmware, browser/runtime, playback format, relevant HTTP status/CORS conditions, timing, and pass/fail. Sanitize records before sharing and enter the subscription only on the test device.

Measure first useful content, focus response, channel startup, and memory over repeated navigation and playback. Treat 100 ms focus response and two to three seconds for initial useful content on a healthy network as initial targets. Browser fixture results do not establish native or real provider playback readiness.

## Local verification for 0.1.0

Formatting, lint, type checks, 9 unit tests, and 24 Playwright tests passed. The subscriber fixture tests checked direct request destination and session handling across Chromium, Firefox, and WebKit. A separate Chromium test authenticated to Rodnoe.TV at the local preview, played live and catch-up, switched from catch-up back to the live channel, and confirmed the HTTP-only VOD message on a real movie.

The LG CLI built and inspected the IPK. Gradle built the Android debug APK and unsigned release AAB with JDK 17 and Android SDK 36. APK verification confirmed its signature, Android TV launcher category, and packaged frontend. Both native targets still require physical-device acceptance.

On macOS 27, if Playwright's Firefox cannot create a profile, use an isolated application-data directory for the run:

```sh
RODNOE_PLAYWRIGHT_FIREFOX_HOME="$(mktemp -d)" pnpm test:e2e
```

## Fire TV VOD test

The test subscription returned MPEG-TS containing H.264 video and AAC audio in an HTTP byte-range probe. A simulated native bridge check verified parental PIN entry, the playback approval prompt, and denial of a different HTTP origin. Standard browser builds still reject HTTP playback.

The Fire TV APK's v2 signature, API 25 minimum, both launcher categories, scoped network policy, and bundled frontend were verified. The standard Android APK built with its HTTPS-only policy.

The first physical test on a Fire TV Stick with API 30 confirmed live TV playback and catch-up. The VOD player received HTTP 302, and Discovery's archive returned short HLS playlists without an end marker. The provider accepted alternate archive timestamps and returned different media sequences. The second test APK installed successfully. Browser automation checks D-pad visibility at the Fire TV viewport size, and a simulated native bridge checks the fresh VOD authorization and both 60-second archive seeks.

The third test APK installed on the same Stick and played live TV, the movie from the first report, and a Discovery programme from the previous day. The native player rendered new frames after both 60-second remote skips. The Fire TV layout applied a five-percent inset at each edge, and D-pad focus reached visible items at the bottom of the navigation menu. All 27 cross-browser tests passed.

The fourth APK restored a live Rodnoe.TV sign-in after the Fire TV process restarted. A simulated provider PIN challenge on the Stick verified that the PIN was saved and reused across the restart. Both values were protected by Android Keystore, and signing out removed the encrypted record. The automated bridge test covers a temporary sign-in failure, replacement of a rejected PIN, and sign-out while offline.

A follow-up on Discovery found that «Реставраторы», season 2 episode 9, stalled about six seconds into playback. «Как это устроено?», season 13 episode 9, played on the same APK. It advanced steadily before the skip and after each 60-second skip. The app requested a later archive timestamp on fast-forward and an earlier timestamp on rewind.
