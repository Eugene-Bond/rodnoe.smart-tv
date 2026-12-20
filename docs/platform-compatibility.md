# Platform compatibility

| Target                   | Current implementation                                                                                 | Remaining evidence                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop browser          | Static demo and subscriber builds. HTML video, native HLS or HLS.js, keyboard and pointer input.       | Verify production-origin CORS and real-provider playback across shipping Chrome, Edge, Firefox, and Safari.                            |
| Android TV and Google TV | Trusted local WebView, native provider transport, Media3, verified debug APK and unsigned release AAB. | Sign the release and verify emulator and physical remote, decoder, network, and lifecycle behavior.                                    |
| LG webOS 6.x and newer   | Classic Chromium 79 bundle, packaged app manifest, native HTML video and explicit session parameter.   | Install on the oldest supported TV, verify browser APIs, TLS, packaged-origin CORS, media session behavior, remote keys and lifecycle. |

The Rodnoe.TV endpoint allowed the local browser test origin through CORS and accepted an authenticated sign-in. Packaged TV origins still need verification.

The shared interface supports English, Russian, Ukrainian, and German. The selected language is saved on the device. Provider content keeps its original titles and descriptions. Browser tests cover the new languages. Physical TV checks remain for remote selection and label fit in Ukrainian and German.

Long titles begin scrolling 400 ms after a card gains focus. Browser tests check the start and end of scrolling in Movies and Search, focus changes, and reduced motion. Verify readability and scrolling speed on Fire TV with the remote.

Live TV, the TV Guide, catalogue grids, and Search append results when focus reaches the last row. Horizontal channel search results append when focus reaches the last card. Focus stays on the current channel, programme, or title while the new batch loads. Browser tests cover these paths. Live TV pagination was verified on Fire TV. Physical remote verification of the other views is pending.

The app icon, in-app wordmark, and Android TV and Fire TV launcher banner use artwork from the [Rodnoe.TV website header](https://rodnoe.tv/wp-content/themes/rodnoe/images/logo4.png). Verify the updated icons and banner on physical TV launchers after an in-place update.

Android and Fire TV restore the most recent successful sign-in on launch using an encrypted provider-specific digest. An in-place upgrade converts existing sign-ins to this format on first access. The Fire TV test app restored the existing sign-in on first launch after an in-place upgrade from the Search UX build to `604c8c6`. Android TV upgrade verification and device verification of session renewal are pending.

In all builds, choose **Unlock for 3 hours** after entering your parental PIN to reuse it when the provider requests it. This choice is offered by default. **Unlock once** authorizes the current playback. **Forget PIN** in Settings ends a timed unlock immediately, and the app also clears it if the provider rejects the saved PIN. Android and Fire TV retain an unexpired timed unlock across launches. Browser and LG retain it while the app stays open. Sign-out removes the saved sign-in and PIN. Browser tests cover these flows with a simulated native bridge. Physical TV verification of the timed PIN unlock is pending.

The Android player requests that the screen stay on during active video playback. Pausing, closing the player, or leaving the app releases that request. See [Amazon’s requirements for multimedia apps](https://developer.amazon.com/docs/fire-tv/multimedia-app-requirements).

The separate Fire TV APK targets Android-based Fire OS 6 or later. It requires the Amazon WebView to support AndroidX WebKit messaging. The APK enables HTTP only for VOD from the verified Rodnoe.TV media server after the viewer approves playback. Fire TV remembers that approval on the device. Viewers can turn it off under Settings → HTTP playback. The app obtains a fresh signed URL after initial approval. The approved HTTP VOD client opens the media with a byte-range request and follows a bounded number of redirects within the verified origin. The Fire TV variant prefers IPv4 for its HTTPS provider requests. Discovery catch-up exposes a short HLS window. The Fire TV player moves 60 seconds by requesting a fresh stream at the new programme timestamp. The native window keeps an eight-percent margin on each edge by default. Viewers can choose five, eight, or ten percent in Settings. See [Amazon’s Fire TV display guidelines](https://developer.amazon.com/docs/fire-tv/design-and-user-experience-guidelines).

LG packaged apps cannot use HTTP cookies. Verify the form-encoded session parameter on a packaged physical TV. HTTPS stream URLs are currently required by the app. Provider example URLs using HTTP are historical samples. See [web engine](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine), [LG streaming support](https://webostv.developer.lge.com/develop/specifications/streaming-protocol-drm), and [provider HLS/PSTS guide](https://file-teleport.com/iptv/core/files/API_HLS.pdf).

## Interface skins and 10-foot scaling

The TV client ships three skins, selectable under Settings → Appearance and stored per device: Cinema (default), Glass and Bold. TV builds (`webos*`, `android*`, `firetv`) size the interface from the viewport width so layouts keep the same proportions on every screen. The navigation rail expands only for remote or keyboard input.

| Check                                                      | Mock (browser) | Physical device     |
| ---------------------------------------------------------- | -------------- | ------------------- |
| All three skins render and persist (Chromium e2e)          | Verified       | Not verified        |
| D-pad focus, rail expansion and load-more focus at 806×454 | Verified       | Not verified        |
| Glass blur and ambient artwork performance                 | Not measured   | Not verified        |
| Channel logos in Cinema                                    | HTTPS fixture  | Verified on Fire TV |
| Poster-only titles in each skin                            | Not available  | Not verified        |
| Player on-screen controls auto-hide and first-key reveal   | Manual check   | Not verified        |
| Firefox and WebKit e2e runs for the redesign               | Verified       | —                   |

Glass uses `backdrop-filter` and a blurred artwork layer. Measure it on the oldest supported webOS TV and on a Fire TV Stick before making it a default. Bold avoids blur and shadows and is the lightest skin on older hardware.

## Subscriber playback observations

- Browser sign-in, live TV, and catch-up archive played with the project-specific provider endpoint.
- Authorized API checks for a movie and an episode returned signed HTTP-only links. The tested host rejected TLS on the advertised port and refused connections on 443. Adding the HLS format hint returned the same HTTP transport. Standard browser and TV builds require a working HTTPS VOD URL from the provider.
- The catalogue returned image paths on the API host with an HTTP scheme. The same image paths responded over HTTPS. Public `/img/` artwork on that host is loaded over HTTPS.
- Rodnoe.TV channel logo templates use the public XLink artwork directory. The Fire TV app decoded the first 24 Live TV logos over HTTPS in Cinema.
- Authorized Client API checks returned VOD matches for combined content type, language, country, and release-year criteria, and channel matches for combined audio language and stream quality. The VOD quality lookup offered 1080 and 4K options that returned zero matches for the tested subscription. Search displays the provider's available options and results.
- The initial Fire TV search build restored the saved sign-in after an in-place update. D-pad Center opened a Search filter and Back returned focus to it. Combined video and channel filters returned results. The revised Search picker passed a Fire TV check for visible D-pad focus, genre selection checkmarks, and Back navigation. Apply and Reset fit in the initial filter view. Device checks remain for year entry and result pagination, as well as picker navigation on webOS.
- Search filters now apply as soon as a value is picked. Applied filters stay visible as removable chips beside the scope chips. Release year offers one-press year and decade presets, with a custom range as a fallback. When nothing is searched, the page offers type, genre and channel-group shortcuts. Chromium checks at 806×454 and 960×540 cover D-pad focus, Back, and focus restoration after a chip is removed. None of this revised flow has been checked on Fire TV, Android TV or webOS.
