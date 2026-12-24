# Priority 6: Additional regression review

Baseline: Priority 5 green on dd6f6a0; production v2.16.36 remains unchanged. PR #178 stays draft.

## Confirmed source-level defects and scoped corrections

- Interactive password sign-in could wait indefinitely for a stalled network request. Bound only the password grant transport (15 seconds, including response body); no change to token refresh, logout, recovery, signup, session credentials, or account-deletion flags. Show explicit slow sign-in feedback after four seconds and keep the existing single-request lock until the operation actually settles.
- A null INITIAL_SESSION callback could supersede the in-flight getSession recovery and conceal its error. Allow the existing initial read to settle; explicit SIGNED_OUT and other authoritative events still win. Slow initial recovery gets a retry/reload affordance, not a fake sign-out or a second simultaneous auth request.
- Community unnecessarily waited on personal training sessions, measurements and 1RM history before its member authorization check. Separate Community and personal reads; preserve the existing two-step visibility check. Coalesce redundant foreground refreshes, abort superseded requests, bound the feed refresh to 12 seconds, distinguish loading/offline/error/confirmed empty, and refresh on reconnect. No cross-account or offline social cache. Closing a member popup on refresh avoids presenting actions for a stale authorization snapshot.

## Expected behavior (not a defect)

- Explicit local sign-out or switching accounts requires signing in again. Expired/revoked credentials or unrecoverable secure storage may legitimately require authentication. Do not suppress legitimate sign-in prompts or force an old account back into the app.
- Web/PWA Supabase session storage and Android native encrypted Keystore storage are independent. A sign-out on one device does not sign out every device. iOS retains its existing storage path; no new TestFlight release.
- Offline Community requires reconnecting for current moderation/block visibility. No cached social feed is shown; an unavailable feed must not be represented as zero posts.
- Normal initial loading, explicit recovery, and genuine zero-post results are distinct. The exact cause of sign-in prompts in physical-device recordings is not established by source inspection alone.

## Validation

- Browser: explicit local sign-out, bad credentials, slow successful sign-in, duplicate-submit lock, second identity and privilege state, reload without reseeding, existing navigation and header regression coverage. Chromium mobile/desktop, WebKit and Firefox session tests. Mock API, not a production login.
- Community: independent of personal-history endpoints, focus coalescing, offline transition, error/retry/confirmed empty/recovery, existing direct relationship and block/report tests. Browser network mocks exercise the real app.
- Unit: abort actual password transport; refresh/logout/other origins unaffected; preserve response status/body. Existing Android adapter migration/fail-closed and account isolation tests.
- Installed Android debug APK: existing offline normal/enhanced OCR gate plus actual encrypted storage adapter using an isolated synthetic key across two force-stop/relaunch cycles. Legacy migration removes plaintext, local sign-out removes the synthetic owner, next owner's storage survives restart, cleanup removes the synthetic key. This tests the native bridge, not a live Supabase login or physical phone.
- Existing Priority 1–5 automated gates must pass again at final SHA.
- Physical device and web acceptance remain pending until separately approved release; original 178917.jpg remains pending the original image, with no fabricated transcription. Actual live account-switch timing and real-device sign-in behavior remain unverified.

## Release hold

No database changes, historical backfill, new deletion functionality, or release. All 18 deletion RPCs, admin deletion and automatic guest cleanup remain disabled. Account deletion lifecycle blocker open; TestFlight held at 2.16.27 (8), Simple View deferred. Once final checks are green, summarize and obtain explicit approval before un-drafting, merging, and deploying web + signed Android APK.
