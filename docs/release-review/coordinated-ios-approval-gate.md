# Single coordinated approval gate — PR #197
**REVIEW ONLY. Not authorization to activate or upload.**
Accepted production v2.16.43 build 7749de70. P2/P3 closed. Held TestFlight 2.16.27 (8). Proposed next iOS **2.16.44 (9)**, not reserved; signed workflow currently uses github.run_number, so verify availability and pin exact build before approval.

## Exact backend inputs
Pinned source commit 5a60a28dd6032682cb0ebebc90b646ee814d3fdc. See [machine-readable manifest](coordinated-ios-approval-manifest.json). The files are not an executable production activation batch by themselves. Staging/loopback modules deliberately refuse production. Do not remove their guards or deploy historical staging entry points.

- `f0ae415369b73c25121bd2dc70c9cb95b43a6926` — docs/release-review/guest-deletion-request-candidate.sql (review candidate; dormant until approved)
- `3edf8d8f5d0bebbfdc1090546b1e604ab182fb9d` — docs/release-review/erasure-reference-verification-candidate.sql (review candidate; dormant until approved)
- `5b9f43102e979b6744a8344d79001cccf3d2dfc0` — docs/release-review/erasure-worker-dispatch-candidate.sql (review candidate; dormant until approved)
- `ec258dc23fcf38e65979594b0a5c2fdc60336d42` — docs/release-review/deletion-request-notice-boundary-candidate.sql (review candidate; dormant until approved)
- `d05de0d72cae1612857983706c80a9b9b65415b1` — docs/release-review/device-receipt-access-candidate.sql (review candidate; dormant until approved)
- `c70cfe830df6aa32345615eea9ca0be4421f2663` — docs/release-review/detached-restriction-review-candidate.sql (review candidate; dormant until approved)
- `6e5ae8b2d8b1d0a4da3333114c0a3ee7023c9917` — docs/release-review/detached-restriction-review-preflight.sql (read-only)
- `be11bf2f9d9139197ed48e555f8e25789609f2c5` — docs/release-review/historical-backup-retirement-candidate.sql (destructive; separate recovery evidence and approval required)
- `fe98f3858629b6c131be5aae777356075bcba6be` — docs/release-review/historical-backup-retirement-preflight.sql (read-only)
- `f872cc16586847dad4d716fb66deff834303f22e` — supabase/staging/functions/account-deletion/accountDeletionRequest.mjs (tested core; not production Edge deployment)
- `5dd24e2173a228eee5a7f0a19d7cd1531bb6422f` — supabase/staging/functions/account-deletion/accountDeletionServiceAdapter.mjs (tested core; not production Edge deployment)
- `c3af6550fd41a40d06e95eff9572f3b7b78247d4` — supabase/staging/functions/account-deletion/guestDeletionRequest.mjs (tested core; not production Edge deployment)
- `70ea0347b5540c755c480e02eba437067fe46362` — supabase/functions/_shared/accountErasureWorker.mjs (tested core; not production Edge deployment)
- `cfec732876566bdd7c2e4925885080abf4f14ab4` — supabase/functions/_shared/restrictedErasureAdapter.mjs (tested core; not production Edge deployment)
- `207550b188226b6d271069b5baf72f016ca3c740` — supabase/functions/_shared/accountDeletionNotice.mjs (tested core; not production Edge deployment)

## Resolution and evidence
- Moderation: surviving restriction retains expiry after original report cascade; limited private definer/public invoker permits only active verified admin, exact caller, detached active restriction and matching observed expiry under same subject lock. No reporter identity/evidence retained, no account deletion or unrelated block/report changes. Read-only preflight passed. Real isolated Auth/PostgREST at 5a27852e passed nonadmin denial, attached no-op, stale expiry rejection and lift, peer evidence preserved.
- Backup: four-schema exact RESTRICT retirement candidate; read-only preflight passed. 135 tables and 69 indexes, no app role schema usage. See [retention/recovery protocol](historical-backup-retention.md). No production drop. Actual fresh encrypted database and Storage backup and isolated restore evidence outstanding; metadata-only synthetic test is not a restore. Owner must confirm no unique records/holds and approve disposition; proposed 30-day operator retention.
- Sync: main offlineDiaryRevision already supersedes #138 conditional replay concept; do not merge old draft blindly. Existing guarded CAS, conflict preservation, lost ACK, account switch, microsecond and FatSecret aggregate tests retained. Added real two-session PostgREST hydration/planned-workout CAS race, idempotency and foreign-owner denial; exact-head CI outstanding. Physical two-device reconnect remains part of consolidated acceptance.
- OCR: retain packaged Tesseract, explicit review/manual correction, no new engine or cloud upload. Issue #183 original 178917.jpg unavailable; screenshot-proxy scores and synthetic engine tests do not prove full-region real handwriting. Original or explicit revised acceptance scope required. No invented reference text or lowered thresholds.

## App Store package
[Privacy disclosures](../app-store-privacy-disclosures.md), [compliance questionnaire](../app-store-compliance-checklist.md), [metadata and review notes](../app-store-submission-draft.md), [review accounts and handoff](../app-store-release-handoff.md), [screenshot plan](../app-store-screenshot-capture.md). Current privacy v1.1 remains accurate until activation. Post-activation wording must describe actual member/guest deletion, processing timing, receipt/notice, retention, backup and offline limitations only after verified. Actual signed archive, genuine screenshots, dedicated verified review accounts, owner declarations/contact/rights/territories/price/export/age answers and physical iPhone acceptance remain mandatory. Apple currently requires Xcode 26+ with iOS 26 SDK and target iOS 13+; retain macos-15. Sources: https://developer.apple.com/support/upcoming-requirements/ and https://developer.apple.com/support/upcoming-requirements/requirement-20260909a.

## One approval decision, when evidence complete
1. Verify exact-head CI and production no-drift/full shared graph. Complete hosted request/worker endpoints and client capability gate: explicit DB readiness, verified session and guest confirmation, no legacy admin action, no privileged scheduler headers, scoped lease, pause intake and drain/recover. Verify disabled state. No activation by flag alone.
2. Verify actual fresh backup/restore and completion-mail mailbox. Present final exact deployment source/permission/trigger/rollback fingerprints; separately verify no unique backup records or legal hold. Narrow self-service paths only; no blanket grant of historical RPCs.
3. Resolve OCR and physical sync acceptance scope, validate store package. Confirm 2.16.44 (9) available and pin signed workflow. No intermediate upload.
4. A single owner authorization may then cover ordered production activation and one consolidated signed TestFlight build. Activation must pass before upload; abort on drift/failure. Public submission separate.

This is not a request to approve an incomplete release. Outstanding: actual recovery evidence, hosted adapter/capability implementation and exact activation grants, real completion email, original OCR/physical scope, exact-head CI and final build reservation. Historical drafts, production version, deletion 0/18, admin deletion/guest cleanup disabled, macos-15, held TestFlight, Simple View unchanged.
