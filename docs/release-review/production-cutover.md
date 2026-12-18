# Production cutover review — December 17, 2026

This is a preparation record, not approval to deploy. The intended single release is the normal WorkSet website, signed Android update and TestFlight. No separate staging installation is required of the owner.

## Verified baseline

- PR #144 exact tested implementation 45e3a1a66b143e25ad06ed9eb11f2bb72d2eec03: 551 unit tests, 505 browser tests, SQL and both native compile jobs passed. Review current head and rerun any changed code.
- Read-only metadata comparison of production lplybuzlgowxeszkvtqe and staging wcycxkncsnfitsgkaycq: 135 column definitions in the selected core workout, social, nutrition and photo tables match by name/type/nullability. This is not an exhaustive comparison of constraints, RLS, triggers, grants or RPC bodies.
- Production does not have canonical deletion, blocking, moderation or reporting schemas, or any of the five sampled release RPCs; staging has all five. Production has only workset-invite-email v11 and nutrition-search v20 deployed. Staging account-deletion v3 is active; staging worker remains test-only.
- Staging's ten deployed canonical lifecycle/gate/notice/authorization/receipt migration bodies are preserved verbatim in canonical-staging-migration-source.sql.txt with original version/name/MD5; deployed account-deletion v3 source preserved in deployed-account-deletion-v3.md. Neither is an executable deployment bundle. No secret values copied. Do not run the concatenated historical source.

## Ordered implementation and activation

1. Reconcile the exact staged canonical migration lineage with production baseline, including prerequisites and live RLS/constraints. Build and verify a clean reviewed migration set. Do not install the superseded alternate request/claim/drain architecture or staging fixture/ticket/dispatch functions. Include workout revision and atomic completion, strength/classic revision, canonical lifecycle/access/erasure/notice/session/receipt/final authorization, then community safety/access, erasure compatibility and content filter. Preserve existing data and owner constraints.
2. Resolve the outstanding live synthetic-account erasure acceptance through an authorized canonical worker; do not bypass the blocked invocation or delete Auth directly. Validate integration of worker, storage, shared ownership, notices and blocked chats. Confirm exact schema on a disposable representative database before production.
3. Prepare production-compatible account-deletion endpoint, strict server-side project and release authorization, leased scheduled worker and real Resend notice adapter. Keep disabled until reviewed; no production calls, scheduled jobs or email while preparing. Establish monitored retries and approved operator responsibility. The existing client account access flag and canonical adapter currently explicitly restrict operation to staging; a frontend merge cannot enable production account deletion. Do not remove these guards to simulate success.
4. Owner approves production rollout and operational recovery plan. Take a verified recoverable backup/export appropriate to the actual plan and storage; confirm migration rollback/forward-fix steps and preserve records. Verify actual production provider configuration; no secrets in Git. Apply only reviewed changes and verify with nondestructive health and permissions checks. Do not erase a production user's account for testing.
5. Enable the production-compatible client only after the backend and worker are ready. Reserve the next release version once, run all checks against that exact candidate, merge approved PR and verify web and signed Android deployment through existing workflows. Explicitly authorize TestFlight upload; validate the exact signed archive. Keep public release manual.
6. Owner performs one consolidated test of normal WorkSet web, Android and TestFlight. Use designated disposable account for deletion verification; do not use personal account. Collect actual screenshots, reviewer accounts and App Store Connect declarations for final approval.

## Unresolved

Live canonical erasure rerun remains blocked, production rollout prerequisites have not been applied, and actual physical acceptance is outstanding. Prior simulator/browser tests are not real iPhone acceptance. No production or public changes made. Avoid further unrelated features.

## Phase 1 — verified workout reliability migration inputs

The four files below match the actual deployed staging migration bodies after normalizing line endings and outer BEGIN/COMMIT wrappers. Do not run the historical deletion bundle. Apply these independent workout migrations in the documented order only after a verified backup and approval of the cutover. The current production UI does not use the new entry points yet. Recheck preflight immediately before rollout.

| Order | Repository source | Staging version | Git blob |
| --- | --- | --- | --- |
| 1 | docs/workout-correction-revision.sql | 20261217015606 | ef941a0bc0721a70bc66df5c380c7ce4b6f374a9 |
| 2 | docs/workout-atomic-completion.sql | 20261217015608 | 6ec81598e52a74667d66afbc88efe99c6afdfe51 |
| 3 | docs/strength-maxes-revision.sql | 20261217015611 | e3bd0db316f1ee98729952183aedaaad48259094 |
| 4 | docs/classic-workout-revision.sql | 20261217015613 | e49ef2dd37d18eca5567a2aacacbab98f047075c |

Read-only production preflight returned zero duplicate owner/plan groups, zero public tables without RLS, no existing pre-request hook, none of the four revision RPCs, no candidate unique index and neither scheduler extension installed. Existing audited workout edit function body matches staging after CRLF normalization. This is a positive prerequisite check, not proof that all backend changes can be deployed. Production scheduler configuration, live erasure acceptance, and a verified recoverable backup still need resolution. No data or schema modifications were performed.

Repeatable query: production-preflight.sql (read-only). Keep the four revision SQL files separate from canonical deletion/community activation; no partial frontend deployment until its required backend interfaces and acceptance gates are satisfied.

## Phase 1 execution evidence — December 17, 2026 (CST)

Owner explicitly approved the four workout reliability migrations after the manual production database export. Applied the exact combined transaction from commit 623c7cdbefb4f8d0f9e773804315877840c9224a, blob 7632a35e9c06616f5b1b65b3843c5a830096f8ce. Production migration recorded as 20261218004919 workout_reliability_release_phase_1. Preflight passed (zero duplicate owner/plan groups, missing public RLS, existing target functions or index; zero Storage objects). Postflight confirmed the unique index is valid and all five function definitions match staging (normalized MD5); each is security invoker, anonymous execute denied and authenticated execute granted. Security advisors returned no findings on those five functions; two other findings remain for review. Database backup export is not a restore test. No production account deletion activation, community changes, frontend publication or TestFlight upload performed. Next: review remaining canonical deletion/community migration prerequisites and production backend activation, separately authorized.

## Phase 2 execution evidence — December 17, 2026 (CST)

Owner explicitly approved the passive Phase 2 database deployment. All five workflows passed at 8963ac51a9302e310766a00193a752f92d5f1a98, including all ten SQL jobs and the exact passive migration fixture (job 154860936273). Applied exact phase-2-passive-production.sql blob efee9a2b5bbaa87502eec89f0cfe2de8bb61e9d1 as production migration 20261218030501 community_access_release_phase_2. Postflight: all 49 protected tables have RLS and restrictive account gate; expected pre-request hook present; four community tables protected; 15 active safety triggers; Edge status RPC ready and no-session false; five workout RPCs unchanged with valid index. Zero lifecycle records, zero of 16 canonical execution RPCs, no service-role insert/update/delete on lifecycle relation, and zero scheduler extensions. Security advisor categories: informational RLS enabled with no policy, authenticated SECURITY DEFINER executable warning, and leaked-password protection warning. Review findings separately; do not claim full security audit pass. Phase 2 was database-only: modified nutrition and invite Edge functions have not been deployed, account deletion remains disabled, no application release or TestFlight upload. Live existing-client and integrated erasure acceptance remain outstanding.

## Production Edge security rollout — December 17, 2026 (CST)

At owner direction, deployed the previously tested nutrition-search and workset-invite-email updates from 8963ac51a9302e310766a00193a752f92d5f1a98 (all five workflows passed). Nutrition-search v21 -> v22, existing verify_jwt=false retained with explicit Auth getUser and caller-scoped active-session check; all six deployed files exactly match source. Invitation-email v12 -> v13, existing verify_jwt=true retained; deployed file exactly matches source. Both ACTIVE. Database status RPC verified no-session false, anonymous execute denied and authenticated execute allowed. No live authenticated provider or email smoke test performed; include in consolidated acceptance. No account deletion execution RPCs or scheduler installed; lifecycle remains empty. Existing app version unchanged. Next: account deletion integration and production operational readiness; do not bypass the unresolved staging invocation restriction or release gate.

## Phase 3A execution evidence — December 17, 2026 (CST)

Owner explicitly approved dormant storage only. All five workflows passed at c9849c7ae1a38f63df7d26bf6813511d68ee2958, including integrated SQL job 154889782737 and 561 unit tests. Applied exact phase-3a-dormant-storage.sql blob dedbfd2969c78c4c278be74cffb3eb582d92ecc2 as production migration 20261218041351 account_deletion_dormant_storage_phase_3a. All five private lifecycle tables exist with RLS; anon, authenticated, service_role have no table privileges. Zero rows across the five tables, zero sampled execution RPCs, zero scheduler extensions, no-session active check false. Advisor categories unchanged (informational RLS without policy, authenticated SECURITY DEFINER warning, leaked-password protection warning). No deletion or scheduler activation. Staging diagnostic worker v4 deployed and exact four files verified at c9849c7; no invocation performed. Two pending test erasures remain unresolved. No application release or TestFlight upload.

## Phase 3B execution evidence — December 17, 2026 (CST)

Owner approved dormant definitions only. Five workflows passed at 9931160531f75fbc635f6df953862f7432925c87, including all ten SQL jobs and integrated cutover job 154910622072. Applied exact phase-3b-dormant-functions.sql blob 1f914b5ef4fba61d81e6c14d6b8433945815deb0 as migration 20261218050733 account_deletion_dormant_functions_phase_3b. Postflight: 23/23 definitions installed and exact MD5 matches, zero executable by anon/authenticated/service_role, zero Auth deletion triggers, zero scheduler extensions, zero lifecycle rows, no-session active check false. Staging integrated erasure and production worker/scheduler remain outstanding. No activation or app publication.
