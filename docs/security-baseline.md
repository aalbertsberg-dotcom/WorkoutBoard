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

## Remaining hardening priorities
1. **Authenticated SECURITY DEFINER review**: Supabase security advisor warns for 42 authenticated callable functions. Some require elevated database privileges, but every function must validate user/admin ownership and inputs. Narrow grants where unused; do not revoke legitimate permissions blindly.
2. **Enable leaked-password detection** when a Pro-or-higher Supabase plan is available (the currently connected organization is Free). Do not upgrade or change billing without explicit user approval. Review signup/recovery flow after enabling.
3. **Local session and workout cache protection**: consider a maintained native platform secure-storage provider for tokens and a separately designed encryption scheme for offline queues. Offline operation, data migrations, new-device login, sync, and recovery must be tested before changing storage. Browser web storage is fundamentally accessible to scripts in the app origin, so prioritize XSS defenses as well.
4. **Security tests**: encrypted-backup unit tests are in place. Still needed: RLS negative tests for user A vs user B, anonymous RPC rejection, sensitive Edge Function authorization, admin operations, session signout and password reset, actual encrypted backup/restore on Android, and Android package/download integrity.
5. **Future migrations**: default revoke public EXECUTE on new privileged functions; explicitly grant only necessary roles. Re-run security advisors after every schema change.

## Rollback / incident guidance
The permission change affects **grants only**; definitions and data were not changed. If a legitimate action breaks, diagnose the exact function and role, then restore **only the necessary** authenticated or internal grant. Do not re-grant all anonymous PUBLIC execution merely to fix one feature.

Sources:
- https://supabase.com/docs/guides/security/platform-security
- https://supabase.com/docs/guides/auth/password-security
- https://supabase.com/docs/guides/auth/sessions
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
