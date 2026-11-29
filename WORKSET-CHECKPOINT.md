# WORKSET-CHECKPOINT — authoritative continuation
Updated: 2026-11-28 (America/Chicago)
Repository: https://github.com/aalbertsberg-dotcom/WorkoutBoard
Branch: main
App package version in package.json at checkpoint: 2.12.0. **The package version alone does not identify the latest commit or Android APK build.**

## North star
WorkSet is a fast, dependable, approachable workout + outdoor activity + nutrition app for Android, web/PWA, and eventually iPhone. Prioritize ease of use **during a workout**, clean navigation, accuracy of recorded data, reliable syncing, and preservation of features. No unnecessary menus, duplicated surfaces, scattered downloads, or fragile navigation. Each user owns their data and chooses their program, 1RMs, and nutrition mode.

## Platform / source of truth
- React 18 + Vite frontend in `src/`; GitHub Pages deployment.
- Supabase authentication/data and offline-first behavior. Do not bypass sign-in for private workout data.
- Android Capacitor wrapper; `WorkSet.apk` is the one consistent file name.
- Android testing workflow: `.github/workflows/android-debug.yml` (GitHub Actions artifact; **not** the public distribution channel).
- Signed Android publication: `.github/workflows/android-release.yml` and `docs/android-updates.md` (same retained release keystore required for updatable installs).
- Public Android APK download landing page: `public/android/index.html`; visitors can open this without a WorkSet account. It lists an installable APK **only once a signed GitHub Release is available**.
- In-app native APK updater validates the release URL and SHA-256; Android requires user approval.
- After any substantive change, inspect latest GitHub main, not only this checkpoint. Update this document with tested status, new priorities and blockers.

## UX agreements
1. **Completed-workout summary** is the primary action after a workout and on reopening a completed workout; `Edit workout` is separate, secondary. Summary should be meaningful: exercises/sets, totals, PRs and workout details where reliable. Back returns to the origin (e.g. Today -> completed summary -> Today, not History).
2. **Workout in progress**: fast add/edit exercises and sets; clear feedback on saves. Exercise-name suggestions must remain visible above Android keyboard and allow manual history matching later (Me -> Training & Goals -> Exercise Names & History).
3. **Programs**: up to three active programs with pause/resume/switch days as appropriate; users can upload a program. New user uploads should display creator attribution; do not falsely attribute built-in programs. Preserve previously imported 5/3/1 program attribution.
4. **Navigation**: simple bottom bar and consistent page patterns, uncluttered Me menu. Inbox/messages accessed via header shortcut and within Me rather than duplicated clutter. Keep notifications, Together and messages discoverable.
5. **Nutrition**: per-user mode Calories or Macros; editable goals (height/age/weight/sex-for-estimate, activity level, lose/maintain/gain, suggested/manual); food and water integrated into WorkSet. Fix search relevance, singular/plural, restaurant matches, serving accuracy and lingering overlays; never quietly change logged intake.
6. **Android**: branded icon, system-bar insets, confirm-before-exit, password autofill, GPS/voice/outdoor tracking, reliable sync, in-app updates, and the same `WorkSet.apk` name. iPhone compatibility remains a goal, but must not be claimed tested.
7. **Public install**: anyone may download the signed APK without a WorkSet account. They must sign in or create their own account to use personalized WorkSet functionality. Do not publish a debug-signed build as a stable update.

## Latest known implementation and unverified items (Nov 28)
- Recent code adds completed-workout summary improvements, uploaded-program attribution, Me navigation consolidation, exercise-history matching, and an APK download control in logged-in Settings.
- The stable Android release endpoint returned 404 at the previous checkpoint: **no persistent-key signed APK published yet**. A successful explicitly triggered Android testing build now publishes a **public GitHub prerelease**, which can be downloaded without a GitHub account. Test builds may have changing debug signatures; warn users to sync/back up before uninstalling or migrating.
- Signed-release workflow requires four GitHub Actions secrets: `WORKSET_ANDROID_KEYSTORE_BASE64`, `WORKSET_ANDROID_KEYSTORE_PASSWORD`, `WORKSET_ANDROID_KEY_ALIAS`, `WORKSET_ANDROID_KEY_PASSWORD`. Never commit or print secret values.
- **Implemented in source:** standalone account-free Android page at `public/android/index.html`, linked from the signed-out auth screen and signed-in web Settings. The Settings link opens it directly in one tap. The page prefers a stable signed release or falls back to a clearly marked public preview with caution about debug signatures and unsynced data. This is a distribution change, **not** an authentication bypass.
- APK has **not** been physically installed/reverified after the most recent changes. Do not mark this passed.
- Android 3-button/gesture navigation, in-app installer, completed-workout navigation, food search/servings, exercise matching above keyboard, and offline recovery need device verification. iOS remains untested.

## Acceptance / release checklist
- [ ] `npm test` and `npm run build` pass on the latest commit (check GitHub Actions).
- [ ] Published signed GitHub Release includes exactly `WorkSet.apk`, valid signature and SHA-256.
- [ ] Public Android download URL works in a logged-out/incognito browser; no WorkSet/GitHub account required.
- [ ] A new Android user downloads/installs, opens, signs up/signs in, and data stays isolated per account.
- [ ] Existing signed APK upgrades in place with user approval; training data survives; debug->signed migration requires explicit backup/sign-in guidance.
- [ ] Actual Samsung install and navigation checks done; test logs and pass/fail recorded.
- [ ] Workout summary/back flow, exercise matching, save confirmation, notifications and nutrition passes recorded.
- [ ] Release is held until relevant testing passes.

## Workflow for new chats
1. Read this file and `CONTINUE-NEXT-CHAT.md`; inspect current default branch and recent commits.
2. Separate **implemented**, **built**, **deployed**, **downloadable**, and **device-tested** statuses.
3. Fix the requested priority directly without losing existing features.
4. Run/inspect tests; report specific PASS/FAIL/NOT TESTED.
5. Update this checkpoint in the same change when a new priority, verified outcome, or blocker appears.
6. Keep replies short, with explicit work done / blockers / next action. Avoid repeating the entire history.

## Public APK release outcome — 2026-11-28
- **PUBLIC PREVIEW PUBLISHED** at https://github.com/aalbertsberg-dotcom/WorkoutBoard/releases/tag/android-preview-v90000001
- Direct asset: https://github.com/aalbertsberg-dotcom/WorkoutBoard/releases/download/android-preview-v90000001/WorkSet.apk
- File name WorkSet.apk; 5,321,398 bytes; GitHub SHA-256 digest: `10cb2af3149e038571a388a2607cbfa11434bc5458f56b1f3e7b55d955b1a59a`. Release asset is public, not an Actions artifact. Verification workflow passed source-run-success/SHA, ZIP integrity and Android APK signature checks.
- The APK is from **successful earlier Android Actions run 46199471492, commit `3e5baebdc71abce400c57b8e08605865db7aeaa4`**, not the latest web commit. Do NOT claim it includes subsequent website-only download-page changes.
- A newer requested Android build on main passed app tests, but native Gradle packaging failed when Maven Central returned HTTP **429 Too Many Requests**, not a WorkSet test failure. Source build check and GitHub Pages deploy succeeded.
- The page `/WorkoutBoard/android/` selects the newest valid persistent-key signed release, otherwise the latest public prerelease. The Settings action now navigates there in one tap. Browser/private-window click-through and **physical Android install remain NOT TESTED**.
- Preview is **debug-signed** and may not update over other test/debug signatures. Sync/backup before uninstalling a previous installation.

## Next priority
Have a user check the public download link in a logged-out browser, install the preview APK on Android, sign in, and run the short device smoke check (Today, workout, completed summary/back, food search, navigation). **Production still blocked:** a stable persistently signed APK requires retained release-keystore GitHub secrets and `Publish WorkSet Android (signed release)` workflow. Release hold remains for stable use; do not call preview stable until the device and upgrade tests pass. Continue priority UX fixes and regression testing.


## Security review — 2026-11-29 (read-only audit followed by scoped production grant hardening)
- **Passwords**: WorkSet's signup/sign-in/reset use Supabase Auth. Supabase Auth hashes passwords with bcrypt; no WorkSet public-table column named password/secret/token/credential was found. The admin password-reset database function also uses `crypt(new_password, gen_salt('bf'))`, not plaintext storage. Never confuse sending a password through HTTPS during login with storing a plaintext password.
- **Transport and storage**: Supabase public API connections require TLS; Supabase documents AES-256 encryption at rest for hosted customer data. This does not mean local mobile/browser caches or exported JSON are encrypted.
- **RLS**: Live production metadata check counted **44/44 public database tables** with RLS enabled (85 public policies). Spot-checked training/nutrition ownership policies scope rows to the current user. RLS-enabled alone is not proof every policy is safe.
- **Local exposure**: WorkSet offline workout queue and drafts are saved as JSON in localStorage/IndexedDB, without app-layer encryption. Account-backup JSON contains personal training/nutrition data and is unencrypted. The default Supabase JS client persists session tokens in browser localStorage (not the password).
- **Applied 2026-11-29:** Supabase migration `restrict_anon_exec_workset_security_definer` revoked anonymous/PUBLIC EXECUTE on the 12 exposed privileged functions while retaining necessary authenticated access. Live post-migration SQL verified **0 anon-executable** and **42 authenticated-executable** SECURITY DEFINER functions, and **44/44 public tables with RLS**. Signup trigger remains present; selected signed-in helper grants verified. Security advisor no longer reports anonymous EXECUTE risk. Full app/device functionality is NOT YET retested.
- **Remaining before production security sign-off**: review 42 authenticated SECURITY DEFINER functions, enable leaked-password checking if supported in Supabase Auth, review policies and Edge Function auth, design native/WEB secure token and offline-data migration without impairing offline functionality, and test new-account login, workout sync, recovery, Together and admin after the grant change. No authentication/session or local-cache storage code was changed in this pass.

- **2026-11-29 hardening record:** [`docs/security-baseline.md`](docs/security-baseline.md) documents live permission results, current AES-256/TLS/bcrypt levels, local-data encryption limitation and staged next steps. `tests/securityBaseline.test.js` adds frontend source regression checks for secret exposure and credentials in offline snapshots/backups. Status: CI for the latest commit must be checked before calling tests passed.


## Hardening continuation — 2026-11-29
- Added **password-protected encrypted training backups**. `src/encryptedBackup.js` uses AES-256-GCM with PBKDF2-HMAC-SHA256 (600,000 iterations), a random salt and nonce per export. The UI at Me -> Settings & Account -> App & Data creates `.workset` encrypted files using a user-chosen 12+ character password (not saved). Decrypt/validate must succeed before data merge, and **legacy v2/v3 plaintext JSON backups remain importable**. There is intentionally no plaintext fallback for *new* exports.
- `tests/encryptedBackup.test.js` tests cryptographic round-trip, distinct salts/nonces, tamper detection, wrong password, legacy restore, and no partial database mutation on incorrect password. GitHub build check succeeded for commit `0575223f` (source including backup UI and responsive layout). Real device encrypted export/restore **NOT TESTED**.
- Live 42 authenticated `SECURITY DEFINER` function definitions screened: all contain a reference to `auth.uid()` or an admin/session/membership check, no dynamic SQL `EXECUTE` found, admin-prefixed funcs reference admin check. **Static screening only; requires user A/user B runtime permissions tests before a clean audit.**
- Supabase organization is on the **Free plan**. Supabase leaked-password protection is available only on Pro+; **not enabled** and **no billing upgrade requested or performed**. The app still enforces a minimum password length in the signup UI and uses Supabase Auth password hashing.
- Offline queue, workout drafts, and auth token storage remain unchanged to avoid losing unsynced training data. Android Keystore-backed encryption will require a versioned migration and verified device recovery tests.
- Work record: `docs/security-baseline.md`. Prior anonymous function permission hardening remains applied.

## No-cost security hardening follow-up — 2026-11-29
- **Free breached-password check added**: At create-account and password-reset submit, client hashes new password and checks the first five SHA-1 hex characters against HIBP Pwned Passwords k-anonymity API. If matched against a known compromised password, user must choose another. Existing sign-in unchanged; external service errors fail open to preserve functionality. No password or full hash sent to HIBP. File: `src/passwordExposure.js`; test: `tests/passwordExposure.test.js`. This is **not ongoing email/account breach monitoring** and is **not server-enforced**.
- **Program importer SSRF protections added**: Netlify import URL handler now validates every redirect (not only first URL), blocks private/reserved IPs/ports and URL credentials, limits page size, and bounds timeout. No deployment of the Netlify function itself was confirmed. File: `netlify/functions/import-program.mjs`; tests: `tests/importSecurity.test.js`.
- **Free dependency audit**: GitHub Actions `.github/workflows/dependency-security.yml` scans production npm dependencies weekly and after dependency edits. First main-branch scheduled/test run succeeded. It reports only and does not automatically upgrade dependencies. Dependabot broad version-update configuration was removed after it opened PRs #77-81 with major upgrades and failures; those five auto-generated PRs were closed without merging.
- **Progress photos verified private**: Supabase storage bucket `workoutboard-progress` is not public, capped at 10MB JPEG/PNG/WebP, and user-scoped storage policies restrict reads and modifications.
- **No paid upgrade**: Supabase Free maintained; leaked-password enforcement at Supabase platform level stays disabled per accepted risk.
- **Intentionally not changed**: Existing workout drafts/offline queue/session tokens, Android app signature, native Keystore. Do not claim device-side encryption or mobile installation testing is complete.
- **Full record**: `docs/security-baseline.md`. Check GitHub Actions for the latest build, Pages deploy and browser smoke status after the final documentation update.

## Android security and photos — 2026-11-29
- Browser regressions from the encrypted-backup UI were corrected. Build, Pages, and browser smoke tests all passed on commit `7049b2d6`.
- **Implemented** Android-only Supabase session storage through `src/androidAuthStorage.js` and `native/android/WorksetSecureSessionPlugin.java`. The plugin stores session values encrypted with AES-256-GCM and a device-held Android Keystore key in a non-backed-up atomic file; no keys or tokens in ordinary native WebView storage after verified migration. Legacy sessions are read from the original localStorage only once and removed **after** secure write + read-back verification. Web and iOS retain current behavior. `src/supabase.js` selects only installed Android; `scripts/prepare-android-native.mjs` stages and registers the plugin.
- **Tests**: `tests/androidAuthStorage.test.js` covers migration and failure safety; `tests/androidNativePackaging.test.js` updated. **PASS**: GitHub Actions `WorkSet Android Keystore Build Check` ran Node tests, generated wrapper, and compiled `assembleDebug` on commit `0ed08c3c`. It does not publish an APK to everyone; workflow has a test-only `WorkSet.apk` Actions artifact with 14-day retention on newer runs. **NOT TESTED on a real phone**: sign-in migration, token auto-refresh, logout, backup/restore, in-place APK upgrade. Debug signatures may differ between builds.
- **Progress photos**: `src/progressPhotoSecurity.js` verifies JPEG/PNG/WebP magic bytes + MIME and size, uses random file paths (original name not exposed). `src/advancedFeatures.jsx` confirms metadata insert, cleans up failed uploads and adds owner-scoped, confirmed deletion. `tests/progressPhotoSecurity.test.js` passes with build checks. No user photos were created or deleted in this task; live photo store was empty. Device validation pending.
- **Limited live RLS authorization check PASS**: Read-only production transactions simulated an authenticated non-admin who could see their own saved training session, not another owner's. A fake UUID could not read protected tables. A separate admin identity intentionally sees other user's training records under existing `is_workout_admin()` RLS policy. Full access-control / privileged function audit remains open.
- No new services or paid plans. Existing workout data, offline queue/drafts and stable signing configuration remain unchanged.
- Before releasing the new APK: verify latest build + mobile browser smoke, run Samsung native login migration/signout/relaunch/refresh tests, upload/download test if needed, and retain production keystore for upgradeable APK. Do not claim stable Android release is ready.

## Progress body/photo navigation cleanup — 2026-11-29
- User confirmed photo upload and deletion work, but image thumbnail could not be opened and Photo management under Progress → History → Photos was too buried.
- **Implemented in web source:** Progress top-level `Weight & Measurements` retains internal nav ID but displays as **Body & Photos**. That view renders the private photo gallery immediately after the saved-weight card. The duplicate nested `Photos` option was removed from History's secondary tabs. Other History, Records, Month, Milestones and Equipment tools remain.
- Each private photo now has a keyboard-accessible preview control that opens a larger authenticated signed-URL image through `DialogPortal` (Close/Escape/native Android Back); the **Delete photo** action is separate and styled. No photo is automatically published, deleted or shared by this navigation change.
- Regression checks added in `tests/progressPhotoSecurity.test.js`; existing signed-in browser tests updated to the new visible `Body & Photos` label. The source build/tests passed on the relevant commit; real Samsung tap-to-enlarge remains unverified and the old public preview APK does not automatically inherit web-source-only changes.

## Public Android APK refresh and permanent signing setup — 2026-11-29
- Public Android preview updated successfully: `android-preview-v166`, published Nov 29, `WorkSet.apk` with SHA-256 `0c27ded080396fbd3a576f4b8e3d1aff229e7a688419ad669f95322feceabebf`. [Release](https://github.com/aalbertsberg-dotcom/WorkoutBoard/releases/tag/android-preview-v166); [direct APK](https://github.com/aalbertsberg-dotcom/WorkoutBoard/releases/download/android-preview-v166/WorkSet.apk). GitHub Actions `Build WorkSet Android (testing)` run `46290625682` **SUCCESS**, source commit `b1be30ef`. Public `/WorkoutBoard/android/` page automatically selects the newest preview until a stable signed release exists. Old preview `android-preview-v90000001` still exists; previews are debug-signed and may not install over each other. Sync/back up before uninstalling, never imply seamless upgrade from debug to release.
- **Permanent key setup automated for Windows**: `scripts/setup-android-signing.ps1` is committed. It requires local `gh` and `keytool`, creates/reuses an off-repository PKCS12 signing key, prompts locally for password, pipes signing secrets to GitHub Actions without command-line or source exposure, requires an off-PC backup confirmation, then dispatches `android-release.yml`. The keystore and password must **not be pasted into ChatGPT or committed**. Current connected GitHub tools cannot configure Actions signing secrets or dispatch this workflow; owner must run script once. Docs: `docs/android-updates.md`.
- **Stable workflow hardening**: `.github/workflows/android-release.yml` checks all four secrets, builds/tests, verifies the signed APK is not Android Debug, verifies package ID and expected versionCode, publishes a stable `android-v...` GitHub release with exactly one `WorkSet.apk`, and verifies the release SHA-256 digest. `scripts/prepare-android-native.mjs` declares PKCS12 explicitly in Gradle.
- **CI verification PASSED**: `WorkSet Android Keystore Build Check` run `46290670613` (commit `9eebf1c5`) compiled `assembleDebug`, then `assembleRelease` with disposable test-only PKCS12 keystore and verified the release APK signature; **neither disposable key nor APK was published**. Windows PowerShell syntax validation also **PASS**. Latest build check, Pages deploy and browser smoke on `9eebf1c5` all **PASS**.
- **Blocker**: No official `android-v...` signed production GitHub Release yet; permanent signing secrets unverified/configuration outstanding. After the owner runs signing setup and production workflow publishes successfully, verify that public no-login download page prefers stable APK and test Samsung install, sign-in/migration, resume/refresh, workout sync, photo preview/delete and future in-place updates. Android device testing remains **NOT VERIFIED** for latest native build.

## First stable signed public Android APK — 2026-11-29
- User completed one-time Windows setup from `scripts/setup-android-signing.ps1`: generated and backed up an off-repository private PKCS12 signing key, set four GitHub Actions signing secrets, and dispatched signed release workflow run `46296908180`.
- **SUCCESS:** `Publish WorkSet Android (signed release)` run [46296908180](https://github.com/aalbertsberg-dotcom/WorkoutBoard/actions/runs/46296908180) passed all jobs: Gradle signed release build, apksigner verification, APK package/version identity, public GitHub Release and published digest verification.
- First stable tag `android-v100011`, published Nov 29, 2026; public APK [WorkSet.apk](https://github.com/aalbertsberg-dotcom/WorkoutBoard/releases/download/android-v100011/WorkSet.apk); SHA-256 `aa16ec105cff090231bc3d0b7a70d0bf6bbb1540fd9af495b4445ff9a555a7b1`. Repo's `/WorkoutBoard/android/` page prefers this stable release over old debug previews. Signed release source commit `d6869208` includes photo preview/navigation improvements and Android Keystore session implementation.
- **PHONE TEST PENDING:** Before switching from debug preview, ensure offline workouts/drafts synced to server and back up personal data; old debug APK signed by different certificate cannot be directly upgraded to stable APK (one-time uninstall/reinstall likely). Install stable release and verify account login, app restart persistence, completed workouts/history across web and APK, private photos upload/preview/delete, native navigation and signed in-app updates when a newer signed release exists. Do not ask for signing key or password in chat. All future stable APKs must use the same stored signer; no signing key in repo.
