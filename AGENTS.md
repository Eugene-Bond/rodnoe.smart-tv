# Engineering instructions

- Keep provider authentication, API, artwork, and media traffic on each device. The browser build uses static hosting. Application servers, provider proxies, hosted sessions, transcoding, and shared caches are out of scope.
- Keep provider commands, raw schemas, authentication, and session details in `packages/provider-rodnoe`. UI code consumes provider-independent models. Treat the current Client API, authorized observations, Kodi, and the historical PDF as evidence in that order.
- Keep secrets out of fixtures, URL queries where POST fields work, storage, and logs. Apply transport and player TLS and platform security defaults. Require explicit PINs and provider confirmation. Avoid retrying uncertain mutations. Keep account-local history and watchlists partitioned.
- Keep keyboard/D-pad focus stable across screen and data updates. Add English and Russian UI translations together and preserve original provider content titles. Respect device-dependent media capabilities.
- Default browser development and CI to in-process synthetic fixtures. Live testing requires an authorized subscription entered on the device. Track mock, documented, live API, and physical-device results distinctly in the coverage matrix.
- Before declaring a change ready, run formatting, lint, type checks, relevant unit and browser tests, and affected platform builds. Update the compatibility and roadmap docs with any unverified gates.
