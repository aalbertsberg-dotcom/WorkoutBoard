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

## Next priority
Public signed-out download UI and public-preview publishing pipeline are implemented in source. **Next:** trigger and verify Android test workflow publishes public prerelease `WorkSet.apk`, confirm web deployment and anonymous download. **Production still blocked:** stable persistently signed APK requires retained release-keystore GitHub secrets and `Publish WorkSet Android (signed release)` workflow. Device installation and upgrade remain NOT TESTED; do not promote preview to stable. Then continue UX fixes and regression testing.
