# PR #170 — hardened feature reconciliation validation and activation boundary

December 21, 2026. No hosted database mutations or activation. Candidate baseline: 2.16.34, main fa9e34252de0da81db31c636ec475513fd2a5b40. The prior [read-only report](priority-1-schema-reconciliation.md) records the production catalog and exact dormant definition fingerprints.

## Exact SQL reviewed for approval

Two tracked migration inputs, in this order:
1. `supabase/batch-f/wod_approval.sql`: original #159 schema plus explicit transaction/timeouts; revoke all on both new public tables and both new moderation functions from PUBLIC, anon, authenticated, service_role before narrowly granting authenticated permissions in the existing source. No broad service-role access to WOD tables. Keep original 8 RLS policies, trigger and constraints.
2. `docs/username-friend-requests.sql`: original #166 schema/RPC plus transaction-local timeouts; revoke TRUNCATE, REFERENCES, TRIGGER on existing public.workset_friendships from PUBLIC, anon, authenticated, service_role, plus MAINTAIN when server_version_num >= 170000. This is the only existing friendship table in the audited catalog. Preserve its owner SELECT, RLS, existing rows and triggers; no TRUNCATE operation is executed. Explicitly revoke service_role alongside existing roles on new private schema, table, private helpers and public wrapper/replacement response RPC. Only the previously specified authenticated schema usage and function execution grants are restored. No global default-privilege change in production. No deletion SQL or lifecycle grants modified.

Resulting feature grant matrix (expected after the approved migrations, verified by isolated SQL tests):
| Object | PUBLIC / anon | authenticated | service_role |
| --- | --- | --- | --- |
| public.workset_wod_templates | None | SELECT, DELETE; INSERT(user_id,title,format,minutes,steps,status); UPDATE(status) subject to RLS and review trigger | None |
| public.workset_wod_reports | None | SELECT; INSERT(template_id,reporter_user_id,reason) subject to RLS | None |
| workset_moderation_private.wod_visible(uuid) | No EXECUTE | EXECUTE, checks active + verified and visible approved template | No EXECUTE |
| workset_moderation_private.guard_wod_template() | No EXECUTE | No direct EXECUTE; trigger executes on authorized writes | No EXECUTE |
| workset_username_private schema | No USAGE | USAGE only, not exposed as a Data API schema | No USAGE |
| workset_username_private.handles | None | None (RLS enabled, no policy) | None |
| workset_username_private.eligible(uuid) | No EXECUTE | No EXECUTE | No EXECUTE |
| workset_username_private.manage(text,text), respond(uuid,text) | No EXECUTE | EXECUTE through owner-bound checks; public invoker wrappers | No EXECUTE |
| public.workset_username_friend(text,text), respond_workset_friend_request(uuid,text) | No EXECUTE | EXECUTE; verified live session and action/pair/recipient checks | No EXECUTE |
| public.workset_friendships | Existing no row grant; non-row revoked | Existing SELECT only with owner+active+verified+block RLS; non-row revoked | Existing no row grant; non-row revoked |

Do not treat passing RLS fixtures as proof that all actual Auth/Storage behavior is tested. This fixture uses synthetic Auth rows and SQL role/JWT claims, not live account creation, real JWT issuance or provider deletion. It applies the canonical Phase 2, 3A, 3B and guest-gate SQL in a disposable database; production-equivalent subset, not a full production clone. Existing #159 moderation review findings remain Priority 2 scope.

## Dormant deletion matrix — exact present permissions and proposed call boundaries

For **every** function below, current effective EXECUTE for PUBLIC, anon, authenticated and service_role is DENIED; postgres is owner and search_path is empty. All definitions are unchanged from Phase 3B. The matrix identifies underlying operations and proposed caller boundaries only, not authorized future GRANT statements. A trusted server entry point must derive identity from verified Auth/session; no arbitrary user-supplied target or client service key. Never grant arbitrary lifecycle functions directly to client roles. Do not simply turn on all service-role EXECUTE or add broad underlying table access.

| Public function signature | Mode | Actual caller / underlying dependency to design for future activation |
| --- | --- | --- |
| workset_deletion_request(uuid,text) | INVOKER | Called internally by request_for_session as postgres; SELECT/INSERT/UPDATE requests. Do not expose/grant directly; accepts arbitrary account UUID. |
| workset_deletion_claim() | INVOKER | Canonical worker claim: SELECT FOR UPDATE SKIP LOCKED and UPDATE requests. Owner-executed restricted wrapper preferred, no direct table grants. |
| workset_deletion_worker(uuid,uuid,text) | INVOKER | Canonical worker renewal/retry: SELECT FOR UPDATE, UPDATE requests; exact live lease. Owner-executed wrapper preferred. |
| workset_prepare_shared_erasure(uuid,uuid) | INVOKER | Canonical worker: SELECT/lock requests; SELECT/lock shared graph, UPDATE program_groups.owner_user_id/shared_sessions.host_user_id/workset_chats.created_by and direct_pair, DELETE actor notifications. Locks on listed shared tables; checks independent history. Restricted owner wrapper, not broad shared-table DML. |
| workset_scrub_erasure_actor_refs(uuid,uuid) | INVOKER | Canonical worker: SELECT/lock requests; UPDATE one_rep_max_history.changed_by only for other owners referencing departing actor. Restricted owner wrapper. |
| workset_deletion_session_valid(uuid,uuid) | DEFINER | Request adapter only; SELECT auth.sessions/auth.users; validate exact session ownership and expiry. Future guest/upgrade checks required. |
| workset_deletion_allow_attempt(uuid,uuid) | DEFINER | Request adapter only; nested session_valid; INSERT/UPDATE reauth_attempts. Persistent rate limit. |
| workset_deletion_request_for_session(uuid,uuid,text) | DEFINER | Request adapter only after Auth and reauthentication/approved guest confirmation; SELECT/lock auth.sessions, call internal request. This body alone does not prove password or guest challenge. |
| workset_capture_deletion_receipt(uuid,uuid) | DEFINER | Worker only; SELECT/lock requests, SELECT auth.users email/confirmation, SELECT/INSERT completion_notices. Guest null email is supported by receipt shape. |
| workset_complete_deletion_and_notice(uuid,uuid) | DEFINER | Worker only after authoritative verification; SELECT/lock requests, SELECT auth.users, UPDATE completion_notices/requests. No-email notice becomes not_applicable. |
| workset_claim_deletion_notice() | DEFINER | Separate authorized notice processor only; SELECT/lock + UPDATE completion_notices; can return recipient address. Never expose to clients. |
| workset_finish_deletion_notice(uuid,uuid,text) | DEFINER | Notice processor only; SELECT/lock + UPDATE completion_notices, exact lease; bounded retry. |
| workset_authorize_final_erasure(uuid,uuid) | DEFINER | Worker only; SELECT/lock requests, private final readiness helper, DELETE auth.sessions/progress_photos, INSERT/UPDATE final_erasure_authorizations. Actual Auth/Storage verification and detached trigger reviewed separately. |
| workset_erasure_inventory(uuid,uuid) | DEFINER | Worker only; SELECT/lock requests, SELECT auth.users/storage.objects; bounded owner paths, rejects ambiguity. |
| workset_verify_erasure_references(uuid,uuid) | DEFINER | Worker only; SELECT/lock requests, dynamic SELECT public UUID/JSON columns and direct_pair, auth.users/storage.objects. Extend coverage to new private handles, arrays and appropriate shared references later. |
| workset_register_device_erasure_receipt(text,uuid) | DEFINER | Future exact-owner device endpoint only: auth.uid + expected user, current active gate, SELECT/INSERT receipts, per-owner advisory lock/cap. Existing body does not require verified email; guest flow and pre-request allowlist must be reviewed. |
| workset_check_device_erasure_receipt(text) | DEFINER | Future narrowly scoped proof-only endpoint after Auth loss; SELECT receipts/requests, SHA-256 secret, boolean only, 90-day bound. Current client uses separate anonymous client; deliberate review of exposure/rate limit required. No anonymous grant now. |
| workset_prune_device_erasure_receipts() | DEFINER | Restricted maintenance only; DELETE expired device receipts joined to completed requests. Not guest account cleanup. No scheduler now. |

Five private helper signatures, also all four roles denied EXECUTE:
| Private function | Mode | Underlying dependency / caller |
| --- | --- | --- |
| workset_private.account_deletion_dependencies(uuid) | INVOKER | SELECT shared groups, members, invites, posts/results, sessions/participants/results/invites, chats/members/messages, community activity, workout audits; internal count-only. |
| workset_private.assert_no_shared_deletion_loss(uuid) | INVOKER | Calls dependency inventory, fails if peer records remain. Internal only. |
| workset_private.transfer_departing_group(uuid,uuid,uuid) | INVOKER | SELECT/lock existing group + successor membership, UPDATE group owner; separate internal helper, not a general operator endpoint. Not directly used by current canonical adapter's prepare function. |
| workset_deletion_private.assert_final_erasure_ready(uuid) | INVOKER | Calls shared-loss assertion; SELECT storage.objects/completion_notices/auth.users. Internal only. |
| workset_deletion_private.guard_canonical_hard_delete() | DEFINER | Future guarded Auth BEFORE DELETE trigger, locks request/authorization/notice/shared/media/Auth tables and checks live lease/approval/session absence. Currently not attached. No direct grant. |

Current private deletion tables: requests, completion_notices, reauth_attempts, final_erasure_authorizations, device_erasure_receipts. All RLS enabled, not FORCE; only requests has service_role ALL policy, but service_role has no table privileges. Private schema USAGE service_role only (besides owner), no anon/authenticated USAGE. workset_private denies all three runtime roles USAGE. postgres and service_role BYPASSRLS; anon/authenticated do not. RLS is not an execution gate for SECURITY DEFINER; INVOKER functions need underlying permissions even for BYPASSRLS service_role. A narrow server-only entry point executing the trusted internal INVOKER bodies as owner (or a dedicated audited least-privilege role) is the recommended direction, not approved or implemented. Future worker also needs supported Auth admin ban/hard-delete, session revocation and Storage API remove/verify for exact owned paths; email processor uses existing Resend, separately authorized. No live worker activation in feature reconciliation.

## Isolated validation evidence

CI workflow `.github/workflows/schema-reconciliation.yml` has two independent jobs. The disposable PostgreSQL job uses the repo runner bootstrap and synthetic role/JWT fixtures; the local Supabase job initializes an unlinked local stack (CLI 2.75.0, PostgreSQL 17 configured) in runner temp with no hosted secrets, then applies the same SQL fixture and tests. No production connection, no project link, no production accounts/data or endpoint deployment. Both jobs explicitly use localhost. Stop the local stack without backup. Do not revive retired hosted staging.

At tested commit 663c3b778ae6041d78e491e25947fdb2febf67a8, [isolated PostgreSQL run 50881197965](https://github.com/aalbertsberg-dotcom/WorkoutBoard/actions/runs/50881197965) job 157052957289 completed SUCCESS, PostgreSQL 16.16. Actual output:
- Hardened feature migrations applied in disposable database
- PASS WOD grants, username registry isolation, friendship non-row revocations, 8 WOD policies
- PASS guest/private isolation, explicit review, reporting/blocking, exact usernames and stale sessions
- PASS dormant deletion: 18/18 RPCs (5 INVOKER, 13 DEFINER), five private helpers, empty lifecycle; no Auth deletion trigger

[Existing username SQL run 50881197943](https://github.com/aalbertsberg-dotcom/WorkoutBoard/actions/runs/50881197943) also passed. Earlier runs found generated dollar-quote syntax errors; corrected before this successful run. Local Supabase job 157052958196 still starting when this record was written. Do not treat PostgreSQL-only success as a Supabase environment pass; actual local Supabase job and PG17 MAINTAIN check must succeed or be explicitly resolved before production approval. No real Auth/Storage deletion acceptance claimed.

## Production application commands — REVIEW ONLY, DO NOT RUN NOW

Authorized execution mechanism after isolated gate and explicit approval: the Supabase tracked migration tool (not generic raw SQL, not a repo-wide db push; the historical migration directory and live ledger differ). Production project ref lplybuzlgowxeszkvtqe, existing Primary connection. Exact operations, each using complete reviewed file bytes at the approved commit:
1. Read-only preflight: confirm project/URL, latest migration ledger and object absence; legacy response function definition and grants, RLS/defaults, 18+5 dormant hashes/permissions, empty lifecycle/notice/authorization rows, no hard-delete trigger/scheduler/Edge deployment; confirm current backup/recovery availability. Verify all tests at the approved commit and no source drift.
2. `apply_migration(project_id="lplybuzlgowxeszkvtqe", name="workset_wod_approval_reconciliation", query=<entire supabase/batch-f/wod_approval.sql at approved SHA>)`
3. Verify actual WOD tables, constraints/indexes, 8 policies, two functions, trigger, exact effective privileges and migration record. Stop on failure; do not run the next migration if any mismatch.
4. `apply_migration(project_id="lplybuzlgowxeszkvtqe", name="workset_username_friend_requests_reconciliation", query=<entire docs/username-friend-requests.sql at approved SHA>)`
5. Verify username private schema not exposed, registry RLS/no direct access, exact RPC modes/grants, existing friend rows untouched, targeted non-row revocations, migration record, schema cache refresh and unchanged deletion invariants. Obtain read-only Supabase security advisors; no automatic fixes. Owner-approved smoke test existing feature functionality separately. Do not create or delete live accounts under reconciliation approval.

These are precise migration-tool actions, not a command to execute in PowerShell. The input files themselves contain transactional SQL; do not concatenate or reapply non-idempotent scripts, replay historical migrations, fake ledger entries, or drop tables as a rollback. If a step partially succeeds, reconcile actual catalog/ledger and request approval of any recovery action rather than blind retry. No deployment, schema grant changes, deletion activation, TestFlight, version bump, or LockStick work in this validation PR. User-initiated deletion, admin deletion and automatic guest cleanup remain disabled. Passwordless guest implementation still on hold.
