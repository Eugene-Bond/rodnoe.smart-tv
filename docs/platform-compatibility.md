# Platform compatibility

| Target                   | Current implementation                                                                                   | Remaining evidence                                                                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop browser          | Static demo and subscriber builds. HTML video, native HLS or HLS.js, keyboard and pointer input.         | Authorized sign-in and streams on the deployment origin. Confirm TLS, CORS, media codecs and authorization requirements on shipping Chrome, Edge, Firefox and Safari. |
| Android TV and Google TV | Kotlin packaging project, trusted local WebView, native provider transport and Media3 fullscreen player. | Build signed outputs, run Android tests and verify physical remote, decoder, network and lifecycle behavior.                                                          |
| LG webOS 6.x and newer   | Classic Chromium 79 bundle, packaged app manifest, native HTML video and explicit session parameter.     | Install on the oldest supported TV, verify browser APIs, TLS, packaged-origin CORS, media session behavior, remote keys and lifecycle.                                |

The Rodnoe.TV project endpoint answered a credential-free HTTPS login POST from the development host with `ACC_EMPTY` and allowed the local browser test origin through CORS. Authenticated access from desktop and packaged TVs still needs verification. A provider-approved user-agent/device registration may be required.

LG packaged apps cannot use HTTP cookies. Verify the form-encoded session parameter on a packaged physical TV. HTTPS stream URLs are currently required by the app. Provider example URLs using HTTP are historical samples. See [web engine](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine), [LG streaming support](https://webostv.developer.lge.com/develop/specifications/streaming-protocol-drm), and [provider HLS/PSTS guide](https://file-teleport.com/iptv/core/files/API_HLS.pdf).

## Subscriber playback observations

- Browser sign-in, live TV, and catch-up archive played with the project-specific provider endpoint.
- Authorized API checks for a movie and an episode returned signed HTTP-only links. The tested host rejected TLS on the advertised port and refused connections on 443. Adding the HLS format hint returned the same HTTP transport. The player reports this as a provider stream limitation. VOD playback requires a working HTTPS URL from the provider.
- The catalogue returned image paths on the API host with an HTTP scheme. The same image paths responded over HTTPS. Public `/img/` artwork on that host is loaded over HTTPS.
