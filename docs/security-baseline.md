# WorkSet security baseline and hardening plan

Last verified: 2026-11-29
Scope: live Supabase project `lplybuzlgowxeszkvtqe`, GitHub source, and official Supabase security documentation. This document contains **no credentials**.

## Current encryption and access controls
- **Cloud data at rest**: AES-256 (Supabase-managed database, backups and storage). This is infrastructure-level encryption, not end-to-end encryption.
- **In transit**: HTTPS/TLS 1.2 or 1.3 for Supabase API connections. Actual ciphers are negotiated by clients and the server.
- **Passwords**: bcrypt one-way hashes managed by Supabase Auth. The admin password-reset database function also writes a bcrypt hash. Original passwords are not retrievable from the database hash.
- **Database authorization**: 44 of 44 public tables have Row Level Security enabled. Policies must still be audited for their **contents**, not just whether RLS is on.
- **Local devices**: draft workouts and offline queues are JSON in browser/Android WebView localStorage/IndexedDB, not application-level encrypted. The web Supabase session persists tokens in browser storage. Passwords are not deliberately stored in localStorage.
- **Exports (updated 2026-11-29)**: New account-backup downloads are **AES-256-GCM encrypted** `.workset` JSON envelopes. Keys derive from a user-supplied, 12+-character passphrase via PBKDF2-HMAC-SHA256 (600,000 iterations, fresh 16-byte salt, fresh 12-byte nonce, 128-bit authentication tag). The passphrase is not saved or sent to Supabase. Existing **unencrypted** backup `.json` files remain compatible for import; old plaintext files are not automatically retroactively encrypted.

## Production hardening applied on 2026-11-29
A scoped Supabase migration `restrict_anon_exec_workset_security_definer`:
1. Identified the 12 existing publicly executable `SECURITY DEFINER` functions in `public`.
2. Revoked `EXECUTE` from `PUBLIC` and `anon` for those exact functions.
3. Preserved `authenticated` execution on the ten user-facing functions; the two internal trigger functions `handle_new_user` and `rls_auto_enable` do not need direct API execute rights.
4. Left function implementations, RLS policies, tables, data and application session code unchanged.

Verification via live SQL and Supabase security advisor:
- Anonymously executable public `SECURITY DEFINER` functions: **12 before, 0 after**.
- Authenticated `SECURITY DEFINER` functions: **42** still executable where required.
- 44/44 public tables retain RLS.
- Authenticated `is_workout_admin()` and `complete_program_tracking(uuid)` still executable; anonymous `complete_program_tracking(uuid)` not executable.
- The `handle_new_user` signup trigger remains attached.
- Security advisor now reports **no anonymous SECURITY DEFINER warning**.
- **Not yet verified end-to-end**: new account signup, existing sign-in, workout save/sync, Together, group invites, admin dashboard, native Android and offline recovery.

## Follow-up hardening — 2026-11-29
- **Encrypted backup feature committed**: `src/encryptedBackup.js` and `src/advancedFeatures.jsx`. The App & Data backup UI encrypts the full export *before* offering a download. There is no silent plaintext fallback. Restore authenticates/decrypts/validates before asking permission to merge records, and the legacy v2/v3 import path remains.
- **Security regression tests**: `tests/encryptedBackup.test.js` covers encryption/decryption, independent salt/nonce, tampering, wrong password, unsupported format, invalid input, and old backup imports. Automated GitHub build check passed on the relevant commit. **Real Android install/export/restore is not yet verified**.
- **Database function inventory**: Live read-only inspection of 42 authenticated-callable `SECURITY DEFINER` routines found an explicit admin, `auth.uid()`, session or membership check referenced in each function, and no dynamic `EXECUTE` in their definitions. This is **screening**, not formal security proof: test functions against two real user identities before declaring fully audited. The admin-prefixed functions inspected reference `is_workout_admin()` and all 42 specify a search_path.
- **Leaked-password setting**: Current Supabase organization plan is **Free**. Official Supabase documentation states leaked-password protection requires **Pro or higher**. No upgrade was initiated and no password configuration was changed. If moving to Pro, enable in [Auth settings](https://supabase.com/dashboard/project/lplybuzlgowxeszkvtqe/auth/providers?provider=Email) and test signup, password reset and existing login.
- **Device storage remains unchanged**: Offline drafts, sync queues and Supabase browser-session tokens have not been reencrypted or migrated. Do not claim that exports encrypt local workout caches or login tokens. Android Keystore-backed protection is a separate feature requiring tested key migration and offline recovery.

## Additional no-cost hardening — 2026-11-29
- **Free compromised-password screening (source deployed via GitHub Pages)**: `src/passwordExposure.js` checks new signup and password-reset passwords against Have I Been Pwned Pwned Passwords. It hashes client-side (SHA-1 for *lookup only*), sends only the first five hexadecimal hash characters to the free k-anonymity API with response padding, and matches the hash suffix locally. **Stored passwords still use bcrypt in Supabase Auth**, not SHA-1. A known compromised password is rejected on signup/reset. Login is unchanged. Service failures return `unavailable` and do not block signup/reset; this is a best-effort supplement, not server-enforced continuous breach monitoring. Tests: `tests/passwordExposure.test.js`.
- **Program URL import SSRF controls**: Netlify backend `netlify/functions/import-program.mjs` now refuses internal/reserved DNS/IP results, embedded URL credentials, nonstandard ports, and **unvalidated redirects**. Every redirect target is resolved and checked, response body is limited to 1.5 MB, and requests have a bounded timeout. Tests: `tests/importSecurity.test.js`. DNS rebinding / infrastructure-level egress controls remain a future defense; do not call this a perfect SSRF sandbox. The function's deployment outside GitHub Pages was not verified during this audit.
- **Dependency monitoring**: `.github/workflows/dependency-security.yml` runs a read-only production `npm audit --omit=dev --audit-level=high` after generating a temporary lockfile, weekly and when dependency/workflow files change, with no npm lifecycle scripts during the lockfile generation. It reports failures in GitHub Actions but **does not automatically modify packages**. Initial main-branch audit run passed. A briefly introduced Dependabot version-update configuration was removed after it generated major-version upgrade PRs with build failures. Those five PRs were closed; no upgrades were merged.
- **Private progress-photo storage**: Live `storage.buckets` query confirms `workoutboard-progress` is **not public**, limits uploads to 10 MB and JPEG/PNG/WebP; `storage.objects` RLS policies restrict SELECT/INSERT/UPDATE/DELETE to the signed-in user's path prefix.
- **No Supabase paid plan**: The Free plan is intentionally retained. Free password screening and GitHub audit do not require Supabase Pro. No third-party account breach monitoring or recurring credit card charge was enabled.
- **Safe boundaries**: No session-token storage migration, Android Keystore integration, or offline draft/queue encryption has been deployed. These require platform-specific tests and a rollback plan; the user has no known outstanding offline workout queue.

## Android Keystore, photo safety, access checks — 2026-11-29
- **Android native session encryption**: `src/androidAuthStorage.js` replaces Supabase browser token persistence *only in installed Android APKs* with a Capacitor `WorksetSecureSession` plugin. `native/android/WorksetSecureSessionPlugin.java` encrypts session values with Android Keystore AES-256-GCM (fresh IV, 128-bit tag, per-key authenticated associated data), stores ciphertext in `getNoBackupFilesDir()` using `AtomicFile`, and removes on sign-out. No backupable plaintext or stored AES key. Android remains signed in without biometric prompts needed for background refresh.
- **Legacy Android login migration**: On first native read, the adapter copies a legacy Supabase token from WebView localStorage into encrypted native storage, re-reads and verifies it, and *only then* deletes plaintext. Subsequent writes bypass localStorage entirely; read/write failures do **not** silently fall back to plaintext. A corrupted or lost Android Keystore key may require signing in again. Web browser/PWA and iOS authentication are unchanged. **Existing APK upgrades and native sign-in/refresh/logout are not yet device-tested**.
- **Automated verification**: `tests/androidAuthStorage.test.js` covers one-time migration, persistent secure reads/writes, signout, failures and plugin wiring. `tests/androidNativePackaging.test.js` confirms both native plugins are staged into Android. A dedicated GitHub Actions `WorkSet Android Keystore Build Check` successfully ran Node tests, generated the Capacitor wrapper and compiled a full debug APK. It **does not publish an unverified production APK**; a test-only `WorkSet.apk` can be retained as an Actions artifact. Debug builds may have incompatible signatures for existing installs.
- **Progress photo security**: `src/progressPhotoSecurity.js` checks allowed MIME, JPEG/PNG/WebP magic bytes, 1–10 MB size and signed-in UUID. New files use random storage names rather than the original potentially identifying filename. `src/advancedFeatures.jsx` verifies the metadata insert, removes uploaded bytes on DB failure and provides confirmed owner-scoped permanent deletion. `tests/progressPhotoSecurity.test.js` covers validation and wired UI checks. **Real photo upload/delete on a phone has not been tested**.
- **Runtime RLS negative tests**: In production, read-only transactions simulated a synthetic authenticated user and a real non-admin user's identity. Sensitive own-data queries did not expose other users' records; the non-admin could read their own training session but not another owner's. A separate admin account is intentionally allowed broader access under `is_workout_admin()`. This is a limited runtime validation, **not exhaustive coverage of the 42 privileged functions or every table/action**.
- **Free plan retained**: No Supabase Pro subscription, new server secrets, or paid services.

## Remaining hardening priorities
1. **Authenticated SECURITY DEFINER review**: Supabase security advisor warns for 42 authenticated callable functions. Some require elevated database privileges, but every function must validate user/admin ownership and inputs. Narrow grants where unused; do not revoke legitimate permissions blindly.
2. **Password breach protection**: no paid Supabase plan is planned. The added free client-side screening covers signup/password reset; review whether an optional server-side enforcement is warranted later. Existing-password breach monitoring is not enabled.
3. **Local storage follow-up**: Android Keystore-backed session persistence is implemented in source and native compilation passed. Device validation of migration, refresh, logout, update/reinstall is still mandatory before a stable APK. Offline workout queue/drafts remain plaintext JSON in localStorage/IndexedDB; browser localStorage remains the web session store. Prioritize XSS defenses and validate offline recovery before changing workout caches.
4. **Security tests**: encrypted-backup, native session, photo validation and read-only RLS isolation checks are in place. Still needed: thorough per-table/per-operation and 42 privileged-function owner/admin authorization tests, anonymous RPC rejection, sensitive Edge Function auth, real Android upgrade/signout/token refresh, encrypted backup/restore and real photo upload/deletion.
5. **Future migrations**: default revoke public EXECUTE on new privileged functions; explicitly grant only necessary roles. Re-run security advisors after every schema change.

## Rollback / incident guidance
The permission change affects **grants only**; definitions and data were not changed. If a legitimate action breaks, diagnose the exact function and role, then restore **only the necessary** authenticated or internal grant. Do not re-grant all anonymous PUBLIC execution merely to fix one feature.

Sources:
- https://supabase.com/docs/guides/security/platform-security
- https://supabase.com/docs/guides/auth/password-security
- https://supabase.com/docs/guides/auth/sessions
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
