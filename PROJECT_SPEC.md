That settles one of the most important architectural decisions. **The application must be entirely client-side, with all authenticated API requests and video streams originating directly from each user's device and internet connection.** There should be no centralized API gateway, authentication server, streaming proxy or application backend.

Below is a comprehensive master prompt designed for a capable AI coding agent such as Codex, Claude Code or Cursor. It is intended to guide the implementation of a complete, production-quality application rather than just generate a prototype.

I've included the architectural decisions, API references, findings from your original Kodi plugin, security requirements, UI expectations, platform-specific implementation details, testing strategy and acceptance criteria.

You can use the entire prompt as the initial instruction for a new development project. Supply the `rtv_api_1_0_3.pdf` file to the agent alongside it.

# Project: Modern IPTV and OTT Streaming Application for Android TV and LG webOS

## 1. Role and objective

Act as a senior software architect, full-stack application engineer, Smart TV development specialist, UI/UX designer and quality assurance engineer.

Your objective is to design, implement, test and document a modern, production-quality IPTV and OTT streaming application for Android TV, Google TV and LG Smart TVs running webOS.

The application will initially integrate with the Rodnoe.TV IPTV provider, which uses the FILE-TELEPORT IPTV API.

The application should provide a premium streaming experience comparable in usability, responsiveness and visual quality to Netflix, MEGOGO, Apple TV and other contemporary OTT applications.

This is not intended to be another generic M3U playlist player. It should be a fully integrated streaming application that uses the provider's API to access structured content, channel metadata, electronic program guides, television archives, movies, television series, collections, account information and provider-supported settings.

Prioritize:

- Exceptional television user experience.
- Reliable video playback.
- Fast channel switching.
- Smooth remote-control navigation.
- Modern, visually polished interface.
- Maintainable architecture.
- Maximum practical code reuse between platforms.
- Low memory and CPU consumption.
- Privacy and security.
- Minimal external dependencies and infrastructure.

Implement actual working software, not merely architectural descriptions, static mockups or example code.

---

## 2. Source materials

Use the following resources as the primary sources of information about the IPTV provider.

### 2.1 Current API documentation

[https://core.file-teleport.com/doc](https://core.file-teleport.com/doc)

This is the most recent known documentation portal and reportedly covers the complete API functionality, including VOD.

Inspect the entire documentation portal before implementing provider-specific functionality.

Determine whether it provides downloadable OpenAPI, Swagger, JSON, YAML or other machine-readable specifications.

Treat this documentation as the authoritative source for the current API.

If the documentation cannot be retrieved automatically, clearly document the limitation and request an exported copy when necessary. Do not invent undocumented API methods, parameters or response fields.

### 2.2 Legacy API documentation

File: `rtv_api_1_0_3.pdf`

Title: FILE-TELEPORT IPTV API

Protocol version: 1.0

Document version: 1.0.3

The document is written in Russian.

It covers authentication, session management, live television, radio, channel groups, EPG, television archives, account information, favorites, parental protection and settings.

Use it as a supplementary reference, particularly for understanding historical API behavior and semantics.

Do not assume that every detail in this document remains applicable to the current API.

### 2.3 Existing working Kodi/XBMC implementation

Repository:

[https://github.com/Eugene-Bond/xmbc-plugins/tree/master/plugin.video.rodnoe.tv](https://github.com/Eugene-Bond/xmbc-plugins/tree/master/plugin.video.rodnoe.tv)

The application owner developed this plugin many years ago. It remains functional, although its architecture, dependencies, performance and user experience are outdated.

Important files:

**Provider API implementation:**

[https://github.com/Eugene-Bond/xmbc-plugins/blob/master/plugin.video.rodnoe.tv/resources/lib/iptv.py](https://github.com/Eugene-Bond/xmbc-plugins/blob/master/plugin.video.rodnoe.tv/resources/lib/iptv.py)

**Application functionality and navigation:**

[https://github.com/Eugene-Bond/xmbc-plugins/blob/master/plugin.video.rodnoe.tv/default.py](https://github.com/Eugene-Bond/xmbc-plugins/blob/master/plugin.video.rodnoe.tv/default.py)

**Release history:**

[https://github.com/Eugene-Bond/xmbc-plugins/blob/master/plugin.video.rodnoe.tv/changelog.txt](https://github.com/Eugene-Bond/xmbc-plugins/blob/master/plugin.video.rodnoe.tv/changelog.txt)

Also inspect its localization files, application settings and other relevant resources.

Use this implementation to understand practical API usage, including behavior that may not be sufficiently documented.

Do not directly port the legacy Python application. Design a clean modern implementation using its behavior as a functional reference.

Respect applicable source code licensing requirements.

### 2.4 Source priority

When sources conflict, use the following order:

1. Current official API documentation.
2. Observed behavior from authorized API testing.
3. Existing working Kodi implementation.
4. Legacy API documentation.
5. Explicitly documented assumptions requiring validation.

Maintain a record of discrepancies, undocumented behavior and unresolved questions.

---

## 3. Mandatory architectural constraint: no application backend

This requirement is non-negotiable.

The IPTV provider associates requests with the originating public IP address. If requests from different users are routed through a centralized backend, they will originate from the same IP address and may result in provider blocking or account restrictions.

Consequently, the application must not introduce any centralized service that handles IPTV provider requests.

### Required architecture

Every installed application must communicate directly with the IPTV provider using the device's own network connection.

The following must originate from the user's device:

- Authentication requests.
- Session management.
- Channel catalogue requests.
- EPG requests.
- VOD catalogue requests.
- Search requests.
- Stream URL resolution.
- Favorites synchronization.
- Account information requests.
- Settings updates.
- Video streaming.
- Artwork retrieval where applicable.

### Prohibited architecture

Do not implement:

- Centralized application backend.
- Backend-for-frontend service.
- Shared authentication service.
- Central API proxy or API gateway.
- Serverless functions forwarding provider requests.
- Cloud-hosted session management.
- Centralized video proxy.
- Streaming relay.
- Remote transcoding service.
- Centralized provider metadata cache.
- Services that aggregate provider requests from multiple users behind a common IP.
- VPN or proxy mechanisms intended to circumvent provider restrictions.

A native networking implementation running inside the Android application is acceptable because it operates directly on the user's device.

A browser development environment using local mock data or an isolated mock API is acceptable, provided it never proxies real IPTV provider requests.

Do not attempt to circumvent provider authentication, subscription entitlements, geographic restrictions, parental controls or concurrent playback restrictions.

If LG webOS imposes CORS, authentication or networking restrictions that prevent direct communication with the provider, identify and document the limitation. Investigate supported client-side solutions or request provider cooperation.

Do not silently introduce a backend as a workaround.

### Data synchronization

Use the provider's existing synchronization functionality wherever available.

If the provider does not support synchronization of viewing history, watchlists, playback progress or application preferences, store these locally on the device.

Do not introduce a separate cloud service to synchronize this information.

---

## 4. Target platforms

### Primary platforms

- Android TV.
- Google TV.
- LG Smart TV running webOS.

Develop a television-first application intended to be operated from a typical living-room viewing distance using a remote control.

Android smartphone and tablet support is not part of the initial scope, but the architecture should not unnecessarily prevent future expansion.

### Secondary development platform

Support a desktop browser development environment for:

- Rapid UI development.
- API fixture testing.
- Keyboard-based remote-control simulation.
- Component development.
- Automated UI testing.
- Design reviews.
- Debugging.

The desktop browser environment is a development tool, not necessarily a supported production platform.

### Future extensibility

Keep the architecture suitable for potentially adding:

- Samsung Tizen.
- Android smartphones and tablets.
- Desktop web browsers.
- Additional IPTV providers.

Do not implement these additional platforms during the initial development unless explicitly requested.

### Compatibility baseline

As a provisional starting point, target LG televisions manufactured in 2021 or later.

Before finalizing minimum supported versions, verify current platform documentation, embedded browser versions, JavaScript capabilities, media capabilities and the actual target devices.

Use platform-compatible JavaScript and CSS rather than assuming that Smart TV browsers support all modern desktop browser features.

---

## 5. Technology stack

Use the following as the preferred baseline architecture.

### Shared application

- TypeScript with strict mode enabled.
- React.
- Vite.
- pnpm workspaces.
- CSS Modules.
- CSS custom properties and design tokens, subject to target-platform compatibility.
- Norigin Spatial Navigation.
- TanStack Query.
- Zustand.
- Zod or an equivalent runtime validation library.
- i18next or an equivalent localization framework.
- Lightweight CSS transitions and animations.

### Android TV

- Kotlin.
- Android Studio.
- Gradle.
- Native Android TV application container.
- WebView hosting the packaged React application.
- AndroidX Media3 / ExoPlayer for native media playback.
- Native device networking where required.
- Android Keystore-backed credential storage where appropriate.

### LG webOS

- Packaged HTML, CSS and JavaScript application.
- LG webOS SDK and official development tooling.
- Native HTML5 video element for media playback as the initial implementation.
- Shaka Player or another compatible media solution only when justified by actual stream requirements and real-device testing.

### Testing and tooling

- Vitest.
- React Testing Library.
- Playwright.
- Mock Service Worker where compatible, or an equivalent fixture-based transport.
- ESLint.
- Prettier.
- GitHub Actions.
- Android unit and instrumentation tests.
- webOS simulator and physical-device tests.

Verify current library versions, maintenance status, compatibility, licensing and official platform requirements before selecting versions.

Pin dependencies and commit lockfiles.

Avoid unnecessarily large frameworks, animation engines, UI libraries and polyfill bundles.

If a different technology is materially better for a documented requirement, record the proposed change in an architectural decision record before adopting it.

---

## 6. High-level architecture

Implement a modular monorepo with a shared user interface and business logic, complemented by platform-specific integrations.

The major architectural layers should be:

1. IPTV provider interface.
2. Rodnoe.TV provider implementation.
3. HTTP transport and authentication.
4. Domain models and runtime validation.
5. Content caching and application state.
6. Shared React television interface.
7. Spatial navigation and input handling.
8. Common media player abstraction.
9. Platform-specific player implementations.
10. Platform-specific storage and networking.
11. Platform packaging and deployment.

The user interface must not directly invoke provider-specific API commands or manipulate session identifiers.

All provider-specific functionality must be encapsulated behind well-defined interfaces.

Use dependency injection or another straightforward mechanism for selecting the appropriate provider, player, storage and transport implementations.

Prefer simplicity over unnecessary architectural abstraction. Introduce interfaces where they provide meaningful platform independence, testability or provider independence.

---

## 7. Repository structure

Create a new repository or initialize the supplied development workspace.

Use the following structure as a starting point:

```
rodnoe-tv/
├── apps/
│   ├── tv-web/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── screens/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── layouts/
│   │   │   ├── routes/
│   │   │   ├── stores/
│   │   │   └── styles/
│   │   └── public/
│   ├── android-tv/
│   └── webos/
├── packages/
│   ├── provider-core/
│   ├── provider-rodnoe/
│   ├── player-core/
│   ├── player-browser/
│   ├── player-android/
│   ├── player-webos/
│   ├── platform-core/
│   ├── platform-android/
│   ├── platform-webos/
│   ├── tv-ui/
│   ├── navigation/
│   ├── storage/
│   ├── localization/
│   └── test-fixtures/
├── docs/
│   ├── api/
│   ├── adr/
│   ├── architecture.md
│   ├── requirements.md
│   ├── api-coverage.md
│   ├── platform-compatibility.md
│   ├── testing.md
│   └── roadmap.md
├── tests/
│   └── e2e/
├── .github/
│   └── workflows/
├── AGENTS.md
├── README.md
├── package.json
└── pnpm-workspace.yaml
```

Adjust the structure when justified, but preserve clear boundaries between shared code and platform-specific implementations.

Inspect existing workspace files before making changes. Do not overwrite unrelated work or modify the original Kodi repository.

---

## 8. IPTV provider SDK

Build a reusable, independently testable TypeScript SDK for the provider.

### 8.1 Provider abstraction

Define a provider-independent interface that supports:

- Authentication.
- Logout.
- Session validation and restoration.
- Account information.
- Subscription information.
- Provider capabilities.
- Channel groups.
- Channel catalogue.
- Radio catalogue where supported.
- Current and upcoming programs.
- EPG for a time interval.
- Live stream resolution.
- Archive stream resolution.
- VOD categories and genres.
- Movie catalogue.
- Series catalogue.
- Collections.
- Content details.
- Child content and episodes.
- Catalogue search.
- VOD stream resolution.
- Channel favorites.
- Provider settings.
- Streaming server selection.
- Parental protection.

Do not expose implementation-specific numeric content types, password hashing algorithms, API command names or raw session identifiers to the application screens.

### 8.2 Historical API mapping

The legacy documentation and Kodi implementation establish the following historical API methods.

Verify each against current documentation before finalizing implementation.

| Functionality               | Historical API method |
| --------------------------- | --------------------- |
| Authentication              | `login`               |
| Logout                      | `logout`              |
| Session validation          | `noop`                |
| Account                     | `get_account_info`    |
| Grouped television channels | `get_list_tv`         |
| Flat television channels    | `get_channels_tv`     |
| Channel groups              | `get_groups_tv`       |
| Live television stream      | `get_url_tv`          |
| Television redirect         | `play_tv`             |
| Electronic program guide    | `get_epg`             |
| Current and next programs   | `get_epg_current`     |
| Radio channels              | `get_list_radio`      |
| Radio stream                | `get_url_radio`       |
| VOD genres                  | `get_genre_movie`     |
| VOD catalogue               | `get_list_movie`      |
| VOD playback                | `get_url_movie`       |
| Channel favorites           | `get_favorites`       |
| Update channel favorites    | `set_favorites`       |
| Settings                    | `get_settings`        |
| Update settings             | `set`                 |

Note that the old PDF uses slightly different section headings for some favorites methods. Verify actual command names rather than relying solely on the headings.

The historical API base URL used by the Kodi plugin is:

`http://file-teleport.com/iptv/api/v1/json/{command}`

This is historical reference information, not an instruction to use an insecure HTTP production endpoint.

Determine the current HTTPS endpoint from the official documentation.

### 8.3 HTTP transport

Create an abstract transport interface supporting:

- GET and POST where required.
- Form-encoded request bodies.
- JSON responses.
- Request cancellation.
- Configurable timeouts.
- Appropriate request headers.
- Safe handling of redirects.
- Typed errors.
- Request correlation identifiers for local diagnostics.
- Bounded retries with exponential backoff.
- Per-device concurrency limits.

Support platform-specific transports:

- Browser-compatible direct HTTP transport.
- Android native networking transport.
- LG webOS-compatible direct HTTP transport.

Use the same provider SDK regardless of transport implementation.

Use HTTPS for authentication and sensitive requests. Do not disable TLS certificate validation.

If the provider does not support HTTPS, document this as a security and compatibility blocker rather than silently sending production credentials over an insecure connection.

Avoid excessive parallel requests. Respect documented rate limits and do not implement aggressive polling.

### 8.4 Authentication and session management

The legacy protocol uses the following password transformation:

`MD5(MD5(username) + MD5(password))`

The existing Kodi implementation concatenates the hexadecimal MD5 digests of the username and password before calculating the final hexadecimal digest.

Verify the current authentication algorithm, character encoding, request parameters and response format.

The legacy API returns a session identifier and associated session metadata.

Implement a centralized SessionManager within each installed client.

Responsibilities:

- Login.
- Session restoration where supported.
- Session validation.
- Secure session handling.
- Attaching session information to requests.
- Detecting session expiration.
- Preventing simultaneous duplicate login attempts.
- Safe reauthentication.
- Logout.
- Clearing session data and account-specific caches.
- Handling account and subscription errors.
- Handling provider IP-change errors without attempting to bypass provider restrictions.

The legacy API permits passing the SID either in an HTTP cookie or as a request parameter.

Prefer a supported mechanism appropriate for the platform.

Pay particular attention to packaged LG webOS applications, where browser cookie behavior and CORS restrictions may differ from regular hosted applications.

Do not assume that the browser can manually set a Cookie header.

The legacy documentation explicitly states that `noop` does not extend the session lifetime. Verify current behavior before implementing any keepalive mechanism.

Use single-flight authentication so that multiple simultaneous requests encountering an expired session do not trigger several independent login requests.

Retry a failed read operation after successful session renewal at most once unless a documented reason requires different behavior.

Do not blindly retry mutations with uncertain outcomes.

Treat the legacy password hash as a password-equivalent secret.

### 8.5 Error handling

Implement a typed provider error hierarchy.

Historical error codes include:

- `UNKNOWN`
- `BAD_NODE`
- `BAD_REQ`
- `BAD_CMD`
- `WRONG_IP`
- `WRONG_VALUE`
- `WRONG_PARAM`
- `BAD_PAIRS`
- `FLD_EMPTY`
- `ACC_WRONG`
- `ACC_EMPTY`
- `ACC_WTYPE`
- `ACC_NOSUB`
- `STIMEOUT`
- `BAD_SID`
- `WRONG_SID`
- `URL_NOT_FOUND`
- `URL_PROTECTED`

Verify exact identifiers and current meanings.

Distinguish between:

- Invalid credentials.
- Expired sessions.
- Invalid session identifiers.
- Network failures.
- Provider outages.
- Missing subscriptions.
- Unavailable content.
- Parental protection.
- Rate limiting.
- Unsupported media.
- Malformed responses.
- Provider restrictions.

Do not invalidate authentication on every provider error, as the legacy plugin does.

Display understandable localized errors to the user.

Never expose sensitive raw API responses, passwords, session identifiers or stream authorization tokens.

---

## 9. Domain models

Define strongly typed domain models independent of the provider's raw response format.

At minimum:

- Account.
- Subscription.
- Session.
- ProviderCapabilities.
- Channel.
- ChannelGroup.
- Program.
- EpgSchedule.
- RadioChannel.
- Genre.
- VideoItem.
- Movie.
- Series.
- Season.
- Episode.
- Collection.
- Artwork.
- StreamDescriptor.
- AudioTrack.
- SubtitleTrack.
- PlaybackState.
- WatchProgress.
- WatchHistoryItem.
- Favorite.
- UserSettings.
- MediaServer.
- PaginatedResult.
- SearchResult.

Normalize provider-specific variations, including numeric strings, nullable values, missing fields, inconsistent timestamp fields and nested response structures.

Use runtime schemas to validate API responses.

Handle unknown additional fields gracefully so that harmless provider API extensions do not break the application.

Avoid failing an entire catalogue request because one item has incomplete nonessential metadata.

Support optional fields and capability flags rather than assuming that all content has posters, backdrops, ratings, cast information, subtitles or multiple audio tracks.

Keep provider-specific raw response models separate from application domain models.

---

## 10. Live television implementation

Live television is a primary application feature, not a secondary section.

Implement:

- Complete channel catalogue.
- Channel categories.
- Channel logos.
- Favorite channels.
- Recently watched channels.
- Channel ordering.
- Current program information.
- Upcoming program information.
- Current program progress.
- Channel descriptions where available.
- Protected-channel indicators.
- Archive-availability indicators.
- Audio language selection where supported.
- Fast previous/next channel switching.
- Numeric channel selection where remote hardware supports it.
- Last-watched channel restoration.
- Fullscreen playback.
- Optional playback preview in the channel browser.
- Stream recovery after transient network failures.

Use provider-supplied channel identifiers rather than assuming that channel numbers are stable identifiers.

The historical `get_list_tv` response includes grouped channels and can optionally return current and next EPG entries through `with_epg=1`.

Historical channel metadata includes:

- `id`
- `number`
- `name`
- `is_video`
- `protected`
- `has_archive`
- `is_favorite`
- `icon`
- `audiotracks`
- `audiotrack_default`
- `aspect_ratio`
- Current and upcoming program metadata.

Use these fields when confirmed by the current API.

Avoid starting multiple streams for thumbnails or previews.

By default, moving focus between channel cards must not start a new playback session.

A preview should use the existing active player where possible and must not violate concurrent streaming restrictions.

Resolve playback URLs when required rather than pre-resolving URLs for the entire channel list.

---

## 11. Electronic Program Guide

Implement a performant, television-oriented electronic program guide.

### EPG timeline

The interface should include:

- Channels in vertical rows.
- Time in horizontal columns.
- Current-time indicator.
- Programs positioned according to their start and end times.
- Past, current and future program states.
- Focusable program cells.
- Program descriptions.
- Date navigation.
- Jump to current time.
- Favorite-channel filtering.
- Category filtering.
- Playback and archive actions where supported.

Implement virtualization or windowed rendering so that large EPG datasets do not create thousands of unnecessary rendered elements.

Fetch program schedules in bounded channel batches and time windows.

Cache EPG data appropriately.

Do not download the entire historical schedule of every channel at startup.

### Program details

Selecting a program should show relevant information and available actions:

- Watch live.
- Watch from beginning.
- Watch from archive.
- Resume playback.
- View program information.
- Navigate to the associated channel.
- Schedule reminders or recordings only if supported by the provider.

Future programs must not be presented as playable unless explicitly supported.

### Time handling

Time handling is particularly important because the historical API uses Unix timestamps, timezones and timeshift parameters with different units.

Store canonical timestamps as UTC epoch values.

Convert to the user's local timezone only for display.

Account for:

- Daylight-saving time.
- Timezone changes.
- Provider server time.
- User-selected broadcast timeshift.
- Clock differences between device and server.
- Program start and end boundaries.
- Midnight and day transitions.
- Archive availability windows.

The legacy API describes some request timeshift values in hours and some response values in seconds. Other legacy code applies additional conversions.

Do not copy this behavior without verification.

Create unit tests covering all time conversion rules.

Never modify a program's canonical archive timestamp merely to make its display time correct.

---

## 12. Television archive and catch-up

Implement television archive functionality using the provider's supported historical broadcast access.

The legacy API resolves archived television using:

`get_url_tv`

with:

- `cid`: channel identifier.
- `uts`: Unix timestamp identifying the archived program or playback start.
- Optional `time_shift`.
- Optional `protect_code`.

Confirm current timestamp semantics, retention rules and supported seeking behavior.

Provide two archive browsing experiences:

1. Historical navigation through the EPG timeline.
2. A dedicated archive browser organized by channel, date and program.

Support:

- Archive-enabled channels.
- Available historical dates.
- Program selection.
- Restarting a currently broadcast program where supported.
- Archive playback.
- Resume archive playback.
- Fast-forward and rewind when supported.
- Returning to live television.
- Moving to the next archived program when supported.

Do not assume that a resolved archive stream supports arbitrary seeking.

Some providers may require obtaining a new stream URL for a different starting timestamp. Implement this only when supported and documented.

### Distinction between archives and recordings

Provider-managed catch-up television is not necessarily the same as personal DVR or cloud recordings.

Implement the television archive as a core feature.

Only implement scheduling, creating, deleting or managing personal recordings if the current API explicitly supports those operations.

Use accurate user-facing terminology based on actual provider capabilities.

---

## 13. Video-on-demand catalogue

Implement a complete VOD experience.

The legacy Kodi plugin demonstrates support for movies, collections, television series, playable child items, genres, pagination and search.

### Historical VOD methods

- `get_genre_movie`
- `get_list_movie`
- `get_url_movie`

### Historical catalogue parameters

- `limit`
- `page`
- `extended`
- `genre`
- `type`
- `parent`
- `word`
- `sort`
- `order`

The Kodi plugin typically requests `extended=1` to retrieve additional metadata.

Verify supported combinations, pagination semantics, sorting behavior and result counts using current documentation.

The old implementation recognizes:

- Type `1`: movies.
- Type `4`: playable items, inferred from playback logic.
- Type `5`: collections.
- Type `6`: television series.

Treat these as historical mappings requiring current verification.

Do not hardcode assumptions that prevent supporting new provider content types.

### Movie browsing

Implement:

- Recently added movies where supported.
- Movie genres.
- Featured movies.
- Popular movies where supported.
- Alphabetical browsing.
- Search.
- Filtering.
- Pagination.
- Lazy loading.
- Movie detail screens.
- Resume playback.
- Local watchlist when provider watchlists are unavailable.

### Series browsing

Implement:

- Series catalogue.
- Series details.
- Season selection if represented by the provider.
- Episode lists.
- Episode metadata.
- Episode playback.
- Continue watching.
- Next episode navigation.
- Automatic next episode playback with configurable behavior.
- Watched episode indicators.

The historical API uses the `parent` parameter to retrieve child content.

Model catalogue hierarchies flexibly enough to support:

- Series containing episodes directly.
- Series containing seasons containing episodes.
- Collections containing movies.
- Other nested catalogue structures.

Do not assume that all provider series have an explicit season model.

### Metadata

Display available metadata, including:

- Title.
- Original title.
- Description.
- Release year.
- Runtime.
- Genres.
- Poster.
- Backdrop.
- Cast.
- Director.
- Country.
- Rating.
- Age classification.
- Audio languages.
- Subtitles.
- Video quality.
- Episode and season information.

Only display fields that are genuinely available.

The old plugin confirms fields such as `title`, `description`, `pic`, `genre`, `year`, `time`, `id` and `type`.

Do not fabricate ratings, popularity rankings, release dates, artwork or descriptions.

### Artwork

Use provider-supplied artwork as the primary source.

Implement:

- Lazy image loading.
- Memory-conscious image caching.
- Appropriate image dimensions.
- Aspect-ratio preservation.
- Poster fallbacks.
- Missing-image placeholders.
- Safe handling of relative artwork URLs.
- Low-resolution fallback behavior.

If the provider supplies posters but no cinematic backdrops, design visually attractive detail pages using the available artwork, gradients and typography.

Do not require an external metadata service for the initial application.

---

## 14. Search

Implement a unified search experience.

Where supported, search across:

- Movies.
- Television series.
- Collections.
- Television channels.
- Current programs.
- Archived programs.

Use provider-side VOD search where available. The historical API supports searching via the `word` parameter of `get_list_movie`.

Use local searching for already-loaded datasets where appropriate.

Support:

- Debounced input.
- Request cancellation.
- Unicode text.
- Cyrillic text.
- Recent search history.
- Remote-friendly on-screen keyboard or native platform keyboard.
- Result grouping.
- Loading indicators.
- Empty results.
- Error states.

Avoid sending a network request on every individual remote-control keypress.

Do not crawl the complete provider catalogue merely to build a local search index.

---

## 15. Media player architecture

Media playback is the most important technical subsystem.

Implement a common player interface independent of the platform.

The application should support operations and events for:

- Loading a stream.
- Starting playback.
- Pausing playback.
- Resuming playback.
- Stopping playback.
- Releasing resources.
- Seeking.
- Selecting audio tracks.
- Selecting subtitles.
- Selecting video quality where supported.
- Current playback position.
- Duration.
- Buffered position.
- Playback state.
- Buffering state.
- Playback completion.
- Playback errors.
- Stream capability information.
- Live-edge navigation where supported.
- Playback statistics for local diagnostics.

Represent capability differences explicitly.

Do not show unsupported controls or pretend that unavailable player operations are functional.

### Android TV player

Use AndroidX Media3 / ExoPlayer for production playback.

Do not rely exclusively on WebView HTML5 video for Android TV.

Implement the necessary Kotlin integration and a narrow, typed communication bridge between the shared React application and native player.

Support:

- Hardware-accelerated decoding.
- Player lifecycle.
- Audio focus.
- Fullscreen presentation.
- Surface management.
- Track discovery.
- Audio and subtitle selection.
- Error reporting.
- Playback position reporting.
- Remote-control media keys.
- Correct behavior when the app is backgrounded or resumed.
- Resource release when navigating away from playback.

Prefer a simple reliable fullscreen player implementation before attempting embedded previews and complex native video overlays.

### LG webOS player

Start with the native HTML5 video element.

Verify supported streaming formats using actual provider streams and real television hardware.

Investigate the need for Shaka Player or another compatible player only after the stream formats are understood.

Account for differences between webOS versions in:

- Native HLS support.
- Media Source Extensions.
- Encrypted Media Extensions.
- Audio track support.
- Subtitle support.
- Codec support.
- Fullscreen behavior.
- Hardware acceleration.
- Buffering behavior.
- Memory limits.

Do not assume that successful playback in desktop Chromium or the webOS simulator guarantees playback on a real LG television.

### Stream compatibility testing

Determine actual provider support for:

- HLS.
- MPEG-DASH.
- Progressive MP4.
- MPEG-TS.
- H.264.
- H.265/HEVC.
- AAC.
- AC-3 and E-AC-3.
- Multiple audio tracks.
- Subtitles.
- HD and 4K.
- HDR.
- Adaptive bitrate.
- DRM, if applicable.
- Archive seeking.
- VOD seeking.
- Stream URL expiration.
- Required playback headers and cookies.
- Redirect behavior.

Do not implement DRM circumvention or protection bypasses.

Request playback authorization through the provider's documented mechanisms.

### Reliability

Implement:

- Sensible playback timeouts.
- Clear loading and buffering indicators.
- Bounded automatic reconnection.
- Manual retry.
- Stream URL refresh when appropriate.
- Protection against duplicate playback requests.
- Prevention of stale playback callbacks updating the current player.
- Proper cleanup after channel changes.
- Graceful handling of unsupported media formats.

Avoid infinite retry loops.

Never maintain multiple active decoders or playback streams unnecessarily.

---

## 16. User interface and visual design

The application must look and behave like a contemporary premium OTT service.

Use Netflix, MEGOGO and Apple TV as inspiration for interaction patterns and visual quality, but create an original interface rather than copying protected branding, artwork or designs.

### Design language

Use:

- Dark cinematic backgrounds.
- Rich but restrained color accents.
- Large, readable typography.
- Consistent spacing.
- High-quality content artwork.
- Clearly visible focus states.
- Smooth, lightweight transitions.
- Rounded cards where appropriate.
- Subtle gradients.
- Strong contrast.
- Minimal visual clutter.
- Consistent iconography.

A suggested initial palette:

- Primary background: `#0B0D12`
- Secondary background: `#141820`
- Surface: `#1C222C`
- Primary text: `#F5F7FA`
- Secondary text: `#A4ADBC`
- Accent: `#6EA8FE`
- Success: `#46C99A`
- Error: `#EF6262`
- Live indicator: `#E5484D`

Treat this palette as a starting point, not a rigid requirement.

Create reusable design tokens for:

- Colors.
- Typography.
- Spacing.
- Borders.
- Corner radii.
- Elevation.
- Focus treatments.
- Animation durations.
- Component sizes.

Ensure the interface scales correctly across supported television resolutions.

Do not simply enlarge a mobile or desktop website.

### Main navigation

Use a television-optimized collapsible sidebar.

Suggested navigation:

- Search.
- Home.
- Live TV.
- TV Guide.
- Archive.
- Movies.
- TV Series.
- Collections.
- My List.
- Settings.

Optionally expose radio and personal recordings when supported.

Use recognizable icons and localized labels.

The sidebar should collapse when browsing content and expand when focused.

### Home screen

Create a cinematic content discovery experience.

Suggested layout:

- Featured-content hero banner.
- Primary playback action.
- Content details action.
- Continue watching.
- Favorite television channels with current program information.
- Recently watched channels.
- Recently added movies.
- Television series.
- Genre-based content rows.
- Collections.
- Relevant recently broadcast programs where supported.

Use horizontal carousels with predictable focus behavior.

Build rows using real provider data and local viewing history.

Do not represent arbitrary selections as provider-generated recommendations or popularity rankings.

The home screen must remain visually attractive even when the provider lacks high-resolution artwork.

### Live TV screen

Design a dedicated live television experience.

Include:

- Channel category selector.
- Channel list.
- Channel logo.
- Channel name and number.
- Current program title.
- Current program progress bar.
- Upcoming program.
- Selected channel information.
- Playback area when supported.
- Quick access to favorite and archive actions.

Prioritize the ability to find and switch channels quickly.

### Movie and series detail screens

Use a cinematic layout with:

- Artwork.
- Title.
- Metadata.
- Description.
- Watch or resume button.
- Watchlist action.
- Related content where genuinely available.
- Season and episode navigation for series.

### Fullscreen player

Implement a polished, minimal playback overlay.

For live television:

- Channel logo and title.
- Current program.
- Program progress.
- LIVE indicator.
- Next program.
- Channel switching.
- Program restart.
- Return to live.
- Audio and subtitle options where supported.

For archive and VOD:

- Play and pause.
- Seek bar.
- Elapsed and remaining time.
- Fast-forward and rewind.
- Audio selection.
- Subtitle selection.
- Episode selection.
- Next episode.
- Resume behavior.
- Playback quality options where supported.

Automatically hide inactive overlays while preserving predictable focus behavior.

### Application states

Every screen must handle:

- Loading.
- Success.
- Empty content.
- Missing metadata.
- Network failure.
- Provider errors.
- Expired authentication.
- Partial data.
- Retry.
- Unsupported functionality.

Use lightweight skeleton loading states where appropriate.

Do not leave users on blank screens.

---

## 17. Television remote-control navigation

Directional navigation is a core quality requirement.

Every production feature must be usable without a mouse, touchscreen or physical keyboard.

Use Norigin Spatial Navigation or an equivalent well-tested mechanism.

Support:

- Up.
- Down.
- Left.
- Right.
- OK/Enter.
- Back.
- Play.
- Pause.
- Fast-forward.
- Rewind.
- Channel up/down where available.
- Numeric keys where available.

Implement:

- Stable focus identifiers.
- Focus groups.
- Focus restoration.
- Predictable directional movement.
- Scroll-to-focused-item behavior.
- Horizontal carousel navigation.
- Vertical row navigation.
- Modal focus containment.
- Correct back navigation.
- Default focus on screen entry.
- Focus restoration after playback.
- Focus restoration after visiting content details.
- Focus preservation during asynchronous updates.
- Focus preservation when lists are virtualized.
- Appropriate key-repeat behavior.

Avoid:

- Losing focus after a data refresh.
- Focus jumping to unrelated items.
- Unreachable controls.
- Focus traps.
- Accidental playback during navigation.
- Excessive scrolling caused by repeated keypresses.
- Hover-only interactions.

LG Magic Remote pointer interaction may be supported as a secondary input method, but must never be required.

For desktop development, provide keyboard mappings that simulate television remote-control behavior.

---

## 18. Persistence and application state

Use separate storage mechanisms for remote provider state and local application state.

### Server state

Use TanStack Query or an equivalent solution for:

- Channel metadata.
- EPG.
- VOD catalogue.
- Genres.
- Account information.
- Provider settings.
- Provider-supported favorites.

Implement appropriate cache lifetimes, invalidation and request deduplication.

### Client state

Use Zustand or another lightweight store for:

- Navigation state.
- Current playback context.
- Selected channel.
- UI preferences.
- Search state.
- Application configuration.

Avoid duplicating server state unnecessarily.

### Persistent local data

Persist when appropriate:

- Last watched channel.
- Viewing history.
- Movie and episode progress.
- Archive playback progress.
- Local watchlist.
- Language.
- Preferred audio language.
- Subtitle preferences.
- Player settings.
- User interface preferences.
- Recently used searches.

Partition data by provider account.

Do not expose one account's history or cached content to another account.

Provide an option to clear local history and application data.

Version persisted data schemas and support safe migrations.

### Continue watching

Implement a unified continue-watching model for:

- Movies.
- Episodes.
- Archived programs.

Store stable content identifiers and playback position, not temporary authorized stream URLs.

Resolve a fresh stream URL when resuming content.

Use configurable rules for when an item is considered started or completed.

Save progress at reasonable intervals and on relevant lifecycle events.

Do not send progress updates to the provider unless the API explicitly supports this behavior.

---

## 19. Security and privacy

Security must be implemented from the beginning.

### Credentials

Never:

- Hardcode production credentials.
- Commit usernames or passwords.
- Commit session identifiers.
- Commit API tokens.
- Store secrets in test fixtures.
- Print password hashes in logs.
- Embed real credentials in application builds.
- Include sensitive credentials in URLs when a secure documented alternative exists.

Use platform-supported secure storage where available.

On Android, use Android Keystore-backed mechanisms where appropriate.

On LG webOS, investigate available storage security mechanisms rather than assuming that localStorage provides secure credential storage.

If secure persistent storage is unavailable, prefer session-only authentication or explicitly documented user-approved behavior.

### Native bridge

For Android:

- Load only trusted packaged application content.
- Restrict WebView navigation to approved origins.
- Expose only necessary native methods.
- Validate bridge requests.
- Avoid arbitrary native method execution.
- Avoid exposing unrestricted filesystem access.
- Avoid unrestricted networking methods accessible to untrusted content.
- Do not expose native interfaces to external webpages.

Review WebView security configuration against current Android recommendations.

### Logging

Use structured local diagnostics.

Redact:

- Passwords.
- Password hashes.
- Session IDs.
- Media keys.
- Account identifiers where sensitive.
- Parental PINs.
- Authorized stream URL query parameters.
- Authentication cookies.

Do not reproduce the legacy plugin's behavior of logging complete API responses and playback URLs.

### Telemetry

Do not include:

- Google Analytics.
- Advertising SDKs.
- Third-party tracking.
- Centralized analytics.
- Remote crash reporting by default.

Provide privacy-conscious local diagnostics that users can explicitly export after reviewing them.

### Parental protection

Respect provider-protected content and PIN requirements.

Do not automatically bypass protected-content prompts by extracting stored parental passwords from provider settings.

Implement appropriate PIN handling and avoid persisting PINs insecurely.

---

## 20. Performance requirements

Optimize for Smart TV hardware, not high-end development computers.

Implement:

- Lazy route loading.
- Lazy artwork loading.
- Bounded image memory usage.
- Request deduplication.
- Catalogue pagination.
- List virtualization.
- EPG virtualization.
- Limited concurrent requests.
- Efficient component rendering.
- Selective state subscriptions.
- Cleanup of timers and event listeners.
- Cleanup of unused player resources.
- Lightweight animations.
- Bounded caches.

Avoid:

- Loading the entire VOD catalogue at application startup.
- Fetching every EPG schedule at startup.
- Rendering thousands of hidden elements.
- Large uncompressed artwork.
- Expensive blur effects.
- Heavy animation frameworks without justification.
- Unbounded in-memory caches.
- Unnecessary polling.
- Repeated requests for unchanged data.
- Multiple simultaneous video decoders.

Establish measurable performance targets and test against actual target hardware.

Suggested initial targets, subject to device and provider capabilities:

- Visible focus response within approximately 100 ms.
- Smooth navigation approaching 60 FPS on capable devices.
- Useful initial application content within approximately 2–3 seconds on a healthy network.
- Channel switching without unnecessary application-level delays.
- No progressive memory growth during extended viewing and repeated navigation.
- Stable behavior when browsing large catalogues.

Measure application-side latency separately from provider network and stream startup latency.

Report actual measurements rather than claiming targets have been met without testing.

---

## 21. Android TV platform integration

Implement a proper Android TV application rather than a generic mobile WebView wrapper.

Include:

- Android TV launcher integration.
- Appropriate application banner and icons.
- Landscape presentation.
- Remote-control compatibility.
- No mandatory touchscreen requirement.
- Android lifecycle handling.
- Back navigation integration.
- Native media player.
- Audio focus management.
- Network permission configuration.
- Secure native networking.
- Appropriate application storage.
- Build variants for development and production.
- APK generation.
- Android App Bundle generation when required.

Use modern Android WebView security practices and a trusted local asset-loading mechanism.

Package the shared React frontend into the Android application as static build assets.

The Android application must not depend on a remotely hosted frontend to launch.

Use current official Android TV application quality requirements.

Reference:

[https://developer.android.com/tv](https://developer.android.com/tv)

[https://developer.android.com/media/media3](https://developer.android.com/media/media3)

[https://github.com/android/tv-samples/tree/main/JetStreamCompose](https://github.com/android/tv-samples/tree/main/JetStreamCompose)

Use JetStream as an inspiration for native television navigation and streaming application quality, not as a requirement to replace the shared React interface.

---

## 22. LG webOS platform integration

Implement a proper packaged webOS application.

Include:

- Application manifest.
- Application identifier.
- Application icons.
- Appropriate screen-resolution configuration.
- Packaged React build.
- Remote-control input handling.
- webOS back navigation behavior.
- Application lifecycle handling.
- Visibility handling.
- Native media playback integration.
- Platform storage.
- Developer Mode deployment instructions.
- IPK packaging.

Reference:

[https://webostv.developer.lge.com/](https://webostv.developer.lge.com/)

Investigate:

- Supported web engine versions.
- JavaScript compatibility.
- CSS compatibility.
- CORS behavior.
- Cookie restrictions.
- Session parameter support.
- HTTPS connectivity.
- Media format support.
- Application lifecycle limitations.
- Memory constraints.
- Local storage availability.

The application must communicate directly with the IPTV provider.

If direct API connectivity is prevented by provider CORS settings or another platform limitation, document the exact problem and investigate supported solutions.

Do not disable browser security or introduce centralized request forwarding.

---

## 23. Localization and accessibility

Implement localization from the beginning.

Initial suggested languages:

- English.
- Russian.

Make it straightforward to add German and additional languages.

Use translation resources rather than hardcoded UI strings.

Preserve original provider content titles and descriptions unless localized versions are genuinely supplied by the provider.

Support:

- Cyrillic text.
- Unicode.
- Localized dates and times.
- Localized error messages.
- Locale-sensitive formatting.
- Long translated strings.
- Configurable audio language preferences.

Accessibility requirements:

- High-contrast focus indicators.
- Readable typography.
- Sufficient contrast.
- No essential information conveyed solely by color.
- Understandable icons and labels.
- Reduced-motion support where practical.
- Predictable navigation.
- Clear playback states.
- Accessible labels where supported by the platform.

---

## 24. Known legacy implementation issues to avoid

The existing Kodi implementation contains several patterns that should not be carried into the new application.

Specifically:

1. Uses synchronous Python 2 networking.
2. Uses a legacy HTTP API endpoint.
3. Logs sensitive API responses and playback URLs.
4. Invalidates authentication after unrelated provider errors.
5. Handles some timeshift values inconsistently.
6. Uses fixed-size catalogue pages without robust pagination semantics.
7. Can overwrite previously constructed VOD filter parameters when adding additional filters.
8. Calls `get_epg` in one current-program method while expecting a current/next structure.
9. Uses Kodi-specific navigation and playlist workarounds.
10. Stores favorites locally despite historical provider-side favorites functionality.
11. Uses outdated analytics integration.
12. Contains incomplete error handling and assumptions about response structure.

Verify whether any apparent inconsistency reflects undocumented provider behavior before changing its semantics.

Use the old implementation as evidence of practical API usage, not as the architectural foundation of the new codebase.

---

## 25. Mock provider and development fixtures

Build a fully functional mock IPTV provider.

The entire user interface must be developable and testable without an active IPTV account or network access.

Create realistic synthetic fixtures covering:

- Successful login.
- Invalid credentials.
- Session expiration.
- Account information.
- Active and expired subscriptions.
- Channel groups.
- Large channel catalogues.
- Channel favorites.
- Current and upcoming programs.
- Multiple days of EPG.
- Archive-enabled and non-archive channels.
- Protected channels.
- Movies.
- Series.
- Seasons.
- Episodes.
- Collections.
- VOD genres.
- Search results.
- Missing artwork.
- Incomplete metadata.
- Empty catalogues.
- Provider errors.
- Network timeouts.
- Malformed API responses.

Use authorized public test media or locally generated test media for playback demonstrations.

Clearly distinguish mock content from live provider content.

Never use real account credentials, authorized stream URLs or personal viewing history in committed fixtures.

Provide an easy development configuration switch between:

- Mock provider.
- Real Rodnoe.TV provider.

The mock provider must implement the same provider interface as the real provider.

---

## 26. Testing strategy

Implement automated testing throughout development.

### Unit tests

Cover:

- Authentication password transformation.
- Request encoding.
- API response validation.
- Session management.
- Session renewal deduplication.
- Error mapping.
- Timestamp conversion.
- Daylight-saving time.
- EPG progress calculation.
- Archive timestamp preservation.
- VOD type mapping.
- Catalogue hierarchies.
- Pagination.
- URL resolution.
- Favorites handling.
- Playback progress.
- Local persistence.
- Account isolation.
- Sensitive log redaction.

### Integration tests

Cover:

- Login and catalogue retrieval.
- Session expiration and recovery.
- Channel loading.
- EPG loading.
- Archive stream resolution.
- VOD navigation.
- VOD search.
- Movie and episode playback resolution.
- Favorites synchronization.
- Provider settings updates.
- Network failures and recovery.

### UI tests

Use Playwright and keyboard-based remote simulation.

Cover complete user journeys:

- Login.
- Navigate to live television.
- Select a channel.
- Return from playback.
- Open the EPG.
- Select a historical program.
- Open archive playback.
- Browse movies.
- Open movie details.
- Start playback.
- Browse a series.
- Select an episode.
- Search for content.
- Add a favorite.
- Resume watching.
- Open settings.
- Logout.

Verify focus navigation and restoration, not merely that elements exist.

### Native platform tests

Test on:

- Android TV emulator.
- Physical Android TV or Google TV device.
- LG webOS simulator.
- Physical LG television.

Where physical devices are not available, mark corresponding acceptance criteria as unverified.

Do not claim real-device compatibility based solely on emulator or browser tests.

### Extended playback tests

Test:

- Long live television sessions.
- Repeated channel switching.
- Repeated archive playback.
- VOD seeking.
- Audio track switching.
- Subtitle selection.
- Session expiration during playback.
- Network interruptions.
- Application backgrounding and restoration.
- Repeated application launch and exit.
- Memory and resource cleanup.

---

## 27. Documentation requirements

Maintain documentation alongside the source code.

Create:

### README.md

Include:

- Project overview.
- Supported platforms.
- Technology stack.
- Prerequisites.
- Installation.
- Development commands.
- Mock mode.
- Real provider configuration.
- Testing commands.
- Android build instructions.
- webOS build instructions.
- Deployment instructions.
- Known limitations.

### AGENTS.md

Provide persistent instructions for subsequent AI coding agents, including:

- Architectural boundaries.
- No-backend constraint.
- Project conventions.
- Testing requirements.
- Security requirements.
- Important API references.
- Implementation workflow.
- Definition of done.

### API documentation

Document:

- Current API base URL.
- Authentication.
- Session semantics.
- Every implemented API method.
- Request parameters.
- Response models.
- Error handling.
- Provider capabilities.
- Historical versus current API differences.
- Known ambiguities.

### API coverage matrix

For every relevant provider method, record:

- Documented functionality.
- Implementation status.
- Automated test coverage.
- Live API verification status.
- Android compatibility.
- LG compatibility.
- Known limitations.

### Architectural decision records

Document important decisions, including:

- Shared React frontend.
- No centralized backend.
- Direct device-to-provider networking.
- Provider abstraction.
- Android native media player.
- LG playback strategy.
- Authentication storage.
- EPG caching.
- Navigation strategy.
- Compatibility baseline.
- Data persistence strategy.

### Troubleshooting

Document common issues:

- Authentication failure.
- Session expiration.
- IP-change errors.
- CORS restrictions.
- Unsupported media.
- Missing artwork.
- Playback buffering.
- Android deployment.
- LG Developer Mode.
- Application performance.

---

## 28. Implementation phases

Follow an incremental implementation strategy.

Do not attempt to generate the entire application in one unverified implementation pass.

### Phase 0 — Research and technical validation

Inspect the API documentation, legacy specification and Kodi source code.

Produce:

- Functional requirements.
- Current API inventory.
- API coverage matrix.
- Platform compatibility assessment.
- Architecture document.
- Architectural decision records.
- Initial implementation roadmap.
- Explicit list of assumptions and unresolved issues.

Identify whether the current provider API supports secure direct requests from both target platforms.

Identify the expected stream formats.

### Phase 1 — Project foundation

Implement:

- Monorepo.
- TypeScript configuration.
- Build tooling.
- Linting.
- Formatting.
- Test infrastructure.
- Continuous integration.
- Shared domain models.
- Provider interface.
- Platform interface.
- Player interface.
- Mock provider.
- Initial application shell.

Ensure the project can be installed and launched locally.

### Phase 2 — Provider SDK

Implement and test:

- HTTP transport.
- Authentication.
- Sessions.
- Error handling.
- Channel catalogue.
- Channel groups.
- EPG.
- Archive resolution.
- VOD catalogue.
- VOD search.
- VOD playback resolution.
- Account information.
- Favorites.
- Provider settings.

Do not require real credentials for automated tests.

### Phase 3 — Real-device playback proof of concept

Create the smallest useful playback test application for each platform.

Verify, where devices and authorized access are available:

- Direct provider authentication.
- Channel catalogue retrieval.
- Live television playback.
- Archive playback.
- Movie playback.
- Episode playback.
- Seeking.
- Audio track selection.
- Session recovery.

This is a critical technical gate.

If real-device verification cannot be completed, document the blocker and continue mock-driven development, but do not claim production playback readiness.

### Phase 4 — Design system and application navigation

Implement:

- Typography.
- Colors.
- Design tokens.
- Buttons.
- Content cards.
- Channel cards.
- Carousels.
- Sidebar.
- Dialogs.
- Loading states.
- Focus management.
- Screen layouts.
- Localization.

Create a polished mock-data home screen as the initial visual quality benchmark.

### Phase 5 — Live TV and EPG

Implement:

- Live television screen.
- Channel browsing.
- Favorites.
- Current and next programs.
- Channel switching.
- EPG timeline.
- Program details.
- Live player controls.

### Phase 6 — Archive

Implement:

- Historical EPG navigation.
- Archive browser.
- Date selection.
- Program selection.
- Archive playback.
- Restart program.
- Resume archive playback.
- Return to live.

### Phase 7 — VOD

Implement:

- Movie catalogue.
- Series catalogue.
- Collections.
- Genre browsing.
- Pagination.
- Search.
- Content details.
- Seasons and episodes.
- Movie playback.
- Episode playback.
- Next episode behavior.

### Phase 8 — Premium experience

Implement:

- Continue watching.
- Viewing history.
- Local watchlist.
- Improved home screen.
- Last watched channel.
- Playback preferences.
- Visual polish.
- Error recovery.
- Account settings.
- Diagnostics.

### Phase 9 — Platform packaging and optimization

Complete:

- Android native integration.
- Android APK and AAB builds.
- LG webOS integration.
- LG IPK builds.
- Platform-specific compatibility improvements.
- Performance profiling.
- Memory optimization.
- Device testing.
- Release preparation.

### Phase 10 — Final quality review

Perform:

- Architecture review.
- Security review.
- Privacy review.
- API coverage review.
- Remote navigation review.
- Performance review.
- Accessibility review.
- Documentation review.
- Regression testing.

Record remaining limitations and unsupported capabilities.

---

## 29. Definition of done

The initial production-ready release is complete only when all applicable acceptance criteria are satisfied.

### Application architecture

- Shared React and TypeScript frontend.
- Platform-specific playback adapters.
- Provider SDK independent of the UI.
- Direct device-to-provider networking.
- No centralized application backend.
- No centralized request forwarding.
- No mandatory external service beyond the IPTV provider.

### Functionality

- Users can authenticate.
- Users can browse television channels.
- Users can watch live television.
- Users can navigate the EPG.
- Users can access available television archives.
- Users can browse movies.
- Users can browse television series.
- Users can navigate episode hierarchies.
- Users can search the VOD catalogue.
- Users can play available VOD content.
- Users can manage supported favorites.
- Users can resume supported content.
- Users can configure application settings.
- Users can log out.

### User experience

- Modern premium OTT appearance.
- Complete remote-control navigation.
- Reliable focus restoration.
- Readable typography.
- Responsive browsing.
- Appropriate loading and error states.
- Stable navigation during data updates.
- Clear and usable player controls.

### Security

- No committed credentials.
- No insecure production authentication.
- No unredacted sensitive logs.
- No unauthorized playback.
- No parental protection bypass.
- No shared provider IP proxy.
- Account-specific local data isolation.

### Engineering quality

- Strict TypeScript.
- Reproducible builds.
- Automated tests.
- Passing lint checks.
- Passing type checks.
- Documented architecture.
- Documented API coverage.
- Documented platform limitations.
- Maintainable source code.
- No critical known defects.

### Platform deliverables

- Installable Android TV APK.
- Android AAB where applicable.
- Installable LG webOS IPK.
- Local browser development environment.
- Mock provider mode.
- Complete build and installation documentation.

Physical-device validation must be explicitly recorded before claiming platform production readiness.

---

## 30. Development workflow and agent behavior

Work autonomously within the documented requirements.

Do not repeatedly ask for decisions that can reasonably be made based on established engineering practices.

When making an important assumption:

1. Document it.
2. Explain why it was chosen.
3. Identify how it can be validated.
4. Avoid creating unnecessary irreversible dependencies on it.

Ask the project owner only when a missing decision, credential, device or provider capability genuinely blocks progress.

Never request production credentials in a public issue, committed configuration file or source code.

Before implementing a major subsystem:

- Inspect relevant documentation.
- Inspect existing code.
- Identify dependencies.
- Define interfaces.
- Identify edge cases.
- Plan tests.

After implementing a subsystem:

- Run formatting.
- Run linting.
- Run type checking.
- Run applicable tests.
- Build affected applications.
- Review errors.
- Update relevant documentation.
- Summarize actual changes and remaining limitations.

Do not leave placeholder functionality presented as completed.

Mocked features, unverified features and incomplete features must be clearly identified.

Do not invent API responses, provider capabilities or successful test results.

Do not create a backend even if doing so would make development easier.

Use the simplest maintainable implementation that satisfies the requirements.

Avoid premature optimization and unnecessary abstraction, while preserving the architectural boundaries defined above.

Do not publish applications, submit them to app stores, push changes to remote repositories or make irreversible external changes without explicit authorization.

---

## 31. Initial execution instructions

Start with Phase 0 and Phase 1.

Your first tasks are:

1. Inspect the latest FILE-TELEPORT API documentation.
2. Inspect the supplied legacy PDF documentation.
3. Inspect the original Kodi provider implementation.
4. Build a verified inventory of supported API methods.
5. Identify current API authentication and session requirements.
6. Identify potential incompatibilities with direct client-side networking.
7. Analyze the provider's live TV, archive and VOD models.
8. Identify actual and expected media formats.
9. Record technical uncertainties and validation requirements.
10. Create the initial architecture documentation.
11. Initialize the monorepo and development tooling.
12. Implement the provider-independent domain models and interfaces.
13. Implement the mock provider.
14. Create a runnable shared React application.
15. Implement the initial dark cinematic television design system.
16. Create the first functional home screen and remote-control navigation.
17. Add automated tests and verify the build.
18. Begin the real provider SDK implementation based on verified API contracts.

The first development milestone should produce a runnable browser application with realistic mock content, a polished television-oriented home screen, working remote-control navigation and a documented foundation for real provider integration.

In parallel, prioritize the earliest possible real-device connectivity and playback validation.

Do not spend substantial effort on elaborate UI animations before verifying the technical feasibility of provider authentication and video playback on both Android TV and LG webOS.

The final goal is a real, reliable and visually polished IPTV and OTT streaming product that can replace the existing Kodi plugin and be used comfortably as the primary television application in everyday life.

Begin implementation now.

## **How I would use this prompt**

For a project of this complexity, I would avoid asking an AI agent to implement the entire application in one enormous coding session. Instead, use the master prompt as the project specification and maintain it alongside the repository.

**PROJECT_SPEC.md**

Save the complete master prompt here. This becomes the permanent functional and technical specification.

**AGENTS.md**

Have the coding agent generate a shorter set of persistent engineering instructions, particularly emphasizing the no-backend constraint.

**docs/api/**

Store the original PDF, an export of the modern documentation, API mappings and sanitized response examples.

**ROADMAP.md**

Maintain implementation milestones, completed tasks, outstanding issues and device testing results.

## **Suggested first milestones**

### **01**

**Technical feasibility**

Verify the provider API, authentication, direct networking and actual stream formats.

API documentation analysis

Provider SDK

Android playback test

LG webOS playback test

### **02**

**Visual prototype**

Establish the premium television experience independently of provider connectivity.

Mock catalogue

Cinematic home screen

Spatial navigation

Reusable UI components

### **03**

**Functional IPTV application**

Connect the visual interface to the real provider.

Live TV

EPG

Catch-up archive

Movies and TV series

### **04**

**Production-quality release**

Make the application reliable enough for daily use.

Continue watching

Performance optimization

Physical-device testing

APK and IPK releases

## **Expected design direction**

I would aim for something along these lines in terms of visual quality and television usability:

[ZEUS TV | OTT PLAYER](https://images.openai.com/static-rsc-4/13S6pvbzwOSt0jN_7ClV6deumihCxFdTB2m99zCiE_pcUVneHXtkaqRX97KwLO355VdD6YvlAdNEPrjh1kfkONeTG8IOQrtdcvwoSlBm9dEJyiXQK9CKXn6556EV89NneRiWBzDArBzaDN_feC6miRbHfvu_d7u_zH3-XpGOKTg?purpose=inline)

[zeustv.in](https://www.zeustv.in/?utm_source=chatgpt.com)

**Home and content discovery**

Cinematic presentation, rich artwork, minimal navigation and personalized content rows.

[OwnTV @codeKK AndroidOpen Source Website](https://images.openai.com/static-rsc-4/OWjuOea_1FVSRfsClBYCNCmOVWwRHYRtCdLci_prDy-FxPxaZ7EMY_tsuvxOvNDHuj8zV6UiOI4sDtFjcn6hLRhlE7aZzQzbmhyUVwcmtVTOawsfBkKWgnS6OoK6-pWFXDB5_RiTuNxDvC8i0oYE2pTUeNKOBg0q0GXHlKc5DK0?purpose=inline)

[p.codekk.com](https://p.codekk.com/detail/Android/ahXN00/OwnTV?utm_source=chatgpt.com)

**Live television**

Fast channel navigation with current programming information and an integrated viewing experience.

[PikoTV Web - Public Streaming Platform & Web Player](https://images.openai.com/static-rsc-4/diTsbB_iaOX-ug38rYbn0JTUrdGGXAdrpAlqemAdGVLj49Zn4nLAQZnEsRC7q3aLcDlHEUhJuEmlpiwrL7_Sce1iTtXsnhHJQbIVLzLpqXhNeRbKwrChLZGm9_RRzSupEFl5SVIA0mQaEBG7famZLxTAOV-CVNKk3b9QMCZ_mPs?purpose=inline)

[pikotv.com](https://pikotv.com/pikotv-web?utm_source=chatgpt.com)

**EPG and television archive**

A dedicated television interface rather than repurposing the VOD catalogue for historical broadcasts.

[The IPTVX Story with Matteo Gobbi | by Federico Francioni | design-ERS](https://images.openai.com/static-rsc-4/tZrwG8r6bNjAh34BKWRDvZLaFRpkYLZw1yfpgWo4Jp-Ms4PCBy8gq9uY_SP9VsGCZKMtSK2CSsUQMWgpXz9CI94zzlZWtzTv4d7HWqsVkGg3FsTloaDYRYdNZnLb8zxRZQiC-dkt8Ugd4TuFo9gvEec9LBdA5dge6Z9ZWDGFBOw?purpose=inline)

[medium.com](https://medium.com/design-ers/the-iptvx-story-with-matteo-gobbi-29a16800be44?utm_source=chatgpt.com)

**Movies and TV series**

Content details, episode navigation, playback history and resume functionality.

## **Remaining architectural uncertainties**

The prompt deliberately instructs the agent to investigate rather than make assumptions about several outstanding issues.

| Decision                                      | Status              |
| --------------------------------------------- | ------------------- |
| No centralized backend                        | Confirmed           |
| Direct device-to-provider requests            | Confirmed           |
| Shared React and TypeScript UI                | Recommended         |
| Android Media3 native playback                | Recommended         |
| LG native HTML5 playback                      | Requires validation |
| Current API authentication protocol           | Requires validation |
| HTTPS and CORS compatibility                  | Requires validation |
| Actual provider video formats                 | Requires validation |
| Personal DVR recording functionality          | Unconfirmed         |
| Provider-side viewing history synchronization | Unconfirmed         |
| Minimum supported LG model year               | Provisional         |

The latest documentation portal remains the main missing piece from my earlier analysis. The prompt therefore incorporates the verified behavior from your Kodi source code and legacy specification without treating them as definitive descriptions of today's API.

**The most important milestone is getting one live channel, one archived television program and one VOD movie to play reliably on both physical target platforms using direct API requests.** Once that is established, building the premium interface is primarily a software engineering and design exercise.