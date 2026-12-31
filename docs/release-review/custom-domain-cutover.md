# WorkSet custom domain cutover

Repository remains aalbertsberg-dotcom/WorkoutBoard. New website https://workset.aalbertsberg.us/. No database migration, application ID change, deletion worker change or signed upload.

## Before switching

- Owner screenshots show DNS TXT verification record installed and both exact Supabase redirect URLs present; verify domain in GitHub account Pages. Leave TXT permanently.
- Merge and deploy this compatibility change on existing URL; confirm old site and root-base automated tests pass. GitHub Pages configure-pages output determines web asset base. Native builds unchanged.
- Compare deployed nutrition-search source and JWT settings with repository; deploy only approved exact-origin addition, preserving original dependencies and authentication. Verify OPTIONS from both allowed origins, deny unapproved origins. Existing users must retain access.
- Warn users to sync all local/offline pending changes, finish active workouts and keep private backup if needed; origin-specific browser storage and installed PWA do not automatically migrate. Do not clear old site storage until successful verification. New domain requires fresh sign-in/reinstallation for existing web/PWA users.

## Switch (operator)

1. Repository Settings > Pages > Custom domain: workset.aalbertsberg.us. Save.
2. Squarespace DNS: CNAME host workset, target aalbertsberg-dotcom.github.io; leave other records alone.
3. Dispatch deploy-pages.yml on main after custom domain saved; verify output base_path and new root asset URLs, manifest, service worker, version.json, privacy/support/android pages.
4. Verify HTTPS and enforce it. Confirm old GitHub Pages URL redirects to new root, including public support/privacy paths. Roll back custom domain and redeploy old base if unexpected failures.
5. Supabase Auth Site URL change only after verified new website; keep both redirects. Change WORKSET_APP_URL invite-email secret to new address if configured, preserving other secrets. Validate fresh sign-in, email confirmation/password reset, invite links, nutrition, sync and deletion status. Verify old signed native builds still function.
6. Update canonical public links, native public URL settings, Apple privacy/support/marketing URLs in separate final release step; do not remove existing URLs until compatibility verified. No additional signed upload until approved.

No live configuration or Edge Function deployment performed by this PR. Public submission remains held.
