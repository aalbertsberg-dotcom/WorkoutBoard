# Priority 7 — consolidated acceptance

Candidate is PR #144, not main or a publicly published release. Record the exact Git SHA in every test result. Do not test destructive scenarios on real user accounts.

## Build and environment

- Use WorkSet-Staging (wcycxkncsnfitsgkaycq), never the production project. The account-access/deletion staging flag must be true; do not disable it merely to get a passing offline test.
- The staging acceptance artifact workflow builds a web preview and a debug Android APK from the same exact PR head. Set GitHub repository Actions variable WORKSET_STAGING_PUBLISHABLE_KEY to the active public publishable key from the staging project's API Keys settings; no service-role key or production key. No key in source.
- Workflow artifact WorkSet-Staging-Acceptance contains web/, WorkSet-Staging.apk, SOURCE_SHA.txt and APK-SHA256.txt. Check SHA and app version. Web: serve web/ from a separate localhost port (e.g. python -m http.server 4173 --bind 127.0.0.1 from that directory). Do not use the production origin or sign in with a production account.
- APK is intentionally debug-signed and has separate application ID com.workset.mobile.staging and label WorkSet Staging. Do not uninstall or replace existing WorkSet. Production updater disabled in acceptance build. Never publish this artifact as a stable release.
- iPhone signed physical test requires separately approved TestFlight upload (Priority 8); current native CI compiles unsigned iOS simulator, not an installable iPhone build. Safari/WebKit browser acceptance is preliminary, not physical iOS verification.

## Required scenarios

| Scenario | Web | Android | iPhone | Expected result |
| --- | --- | --- | --- | --- |
| Sign-in, navigation, keyboard, back | Pending | Pending | Pending | Correct account and stable navigation |
| Strength workout start/finish, history, 1RMs | Pending | Pending | Pending | Exactly one completion and matching values |
| Offline active workout, close/reopen, finish, reconnect twice | Blocked | Blocked | Blocked | Local drafts available for verified owner; no replay without fresh online authorization |
| Offline nutrition/water, concurrent changes and account switch | Pending | Pending | Pending | No lost or cross-account records, conflicts surfaced; FatSecret item history remains device-local |
| GPS outdoor activity and locked screen | Browser as supported | Pending | Pending | Nonzero distance, actual route, pause/resume/finish and permission handling |
| Two members: friend, group, messages, report and block | Pending | Pending | Pending | Privacy boundaries, no blocked contact, correct notifications |
| Admin moderation | Pending live | N/A | N/A | Report-scoped review, decisions and restriction/lift |
| Account deletion and recovery (disposable synthetic account) | Pending | Pending | Pending | Recovery explicit; no remote or local replay for deleted identity, surviving member data preserved |
| Privacy/support, version and release screenshots | Pending | Pending | Pending | Accurate policy, public URLs, no real data in listing images |

## Known release-blocking integration findings

1. The deliberately fail-closed staging account-access gate currently routes even a previously verified active account to unavailable when offline (see accountAccessRules.js and useAccountAccess.js). App.jsx removes the effective session and hides the workout UI. Existing offline browser tests run without the staging gate and do not cover this combination. Preserve security: design local-only access for an already verified owner, keep suspended/deleted accounts locked, separate local owner from remote authorization, never replay until fresh verification, keep account changes and stale responses isolated. Do not turn off the gate or claim offline acceptance from separate tests. Add combined regression before handing devices to owner.
2. Staging canonical erasure rerun remains blocked by connector invocation; existing two synthetic accounts still pending. Do not bypass leases, manually delete Auth rows or substitute production. Carry forward as an explicit acceptance blocker.
3. No production activation, main merge, signed upload or public submission authorized. Physical tests have not started.

Record observed results with build SHA, device/OS, time and redacted screenshots. Failures must be resolved on the exact acceptance candidate; no silent data cleanup or fabricated results.
