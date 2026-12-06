# WorkSet 2.14 security and reliability review — December 5, 2026

## Live verification (read-only)
- 45 of 45 public tables have row-level security enabled.
- Zero publicly callable anonymous SECURITY DEFINER functions.
- An unrelated authenticated identity read zero rows from training_sessions, nutrition_entries, hydration_entries, progress_photos, workset_chat_messages, workset_notifications, workset_friendships, program_groups and program_group_member_status.
- Previous My Team migration passed owner-only write, member-only read and opt-out tests with all fixtures rolled back.
- 42 authenticated SECURITY DEFINER functions remain callable. All have an identity or admin predicate and a configured search path. These static checks do not prove every path is authorized. Review individual functions before changing grants.
- Supabase's built-in leaked password protection remains disabled. Existing app checks passwords using the Pwned Passwords k-anonymity API at signup/reset, which is not equivalent to server-enforced protection. No account plan changes made.

## Dependency and client review
Production dependency audit: 0 vulnerabilities. The initial build reported four development-dependency advisories (3 high, 1 moderate); investigate the full development toolchain and pin resolved dependencies before a separate upgrade. No new packages added.
Diagnostics are opt-in exports stored locally; event names/types are allowlisted, no exception text, user identifiers, content or session tokens. Unsent message drafts are per account/per tab and cleared on sign-out.
Service worker caches only app assets and the app shell, not APIs or version responses. Deferred screen assets are installed before claiming the app; previous asset cache retained for existing tabs. Verify built PWA offline behavior, not just dev fixtures.

## Remaining validation
Physical iPhone and installed Android testing; real offline finish/reconnect and duplicate prevention; full behavior-level privileged RPC review; dependency development advisories. These findings are not a blanket security certification. No production user records were modified.

References:
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
