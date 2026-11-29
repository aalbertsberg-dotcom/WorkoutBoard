# WorkSet privacy and recovery verification — 2026-11-29

## Verified directly against live Supabase (read-only)

- 44/44 public tables have RLS enabled.
- No publicly callable `SECURITY DEFINER` functions for anonymous users.
- 42 callable privileged functions exist for authenticated accounts; each has
  either an `auth.uid()` reference or a `public.is_workout_admin()` check.
  This is **static triage, not proof that every branch is safe**. Keep
  authorizing users and groups inside each function.
- A synthetic unrelated authenticated identity sees 0 rows in:
  `training_sessions`, `nutrition_entries`, `hydration_entries`,
  `progress_photos`, `workset_chat_messages`, `workset_notifications`,
  `workset_friendships`, `program_groups`.
- An actual non-admin identity has 0 visible *other-owned* records in
  `training_sessions`, `nutrition_entries`, `hydration_entries`,
  `progress_photos`. Admins are intentionally authorized for cross-user
  training management; this exclusion does not weaken personal-data checks.
- The `workoutboard-progress` Storage bucket is private, limited to 10 MiB,
  and has per-user folder predicates for Select, Insert, Update and Delete.
- `send_workset_message` checks conversation membership, limits message
  length to 2,000 characters and throttles rapid repeated posts;
  `start_workset_direct_chat` checks accepted friendships;
  `mark_workset_chat_read` updates only the current member's read marker.
- Deployed `nutrition-search` Edge Function is active. It independently
  validates the caller's access token with Supabase Auth even though the Edge
  gateway's `verify_jwt` setting is off, uses bounded requests and a
  per-user rate limiter; provider keys remain server-side. No live secrets
  were requested or displayed.

These were inspection and read-only checks. **No production customer record,
training plan, photo, message or account was modified.**

## Reliability changes in this release

- The offline queue refuses a queued payload whose `user_id` does not
  match its declared owner; a same-ID food entry and workout no longer replace
  each other. The failed-sync queue is retried, not silently discarded.
- New legacy-format workout drafts record their account owner; another
  account cannot read or clear those drafts. Previously stored ownerless
  drafts are still recoverable for backward compatibility.
- Notification, group-list, and shared-workout recap fetches discard
  stale results after account or selected-group switches.
- History deletion must be confirmed by an owner-scoped returning database
  row before the UI removes the workout or displays a success message.
- USDA 100 g reference portions are labeled clearly; contradictory USDA
  calories/macros cannot be logged without choosing a verified alternative.
- Restaurant food search places usable verified results ahead of preview-only
  non-loggable items. Together uses the consistent native-capable WorkSet
  confirmation for leaving and deleting groups.

## Verification still needed

- Real two-account Android/web scenarios: A sends B a friend/group/workout
  invite; B accepts/declines, both see unread states and messages only
  where members; sign out of A and into B on the same device with requests
  still in flight.
- Phone in airplane mode: record a workout, kill/reopen app, ensure draft is
  intact, reconnect, verify one synced record with accurate sets and totals;
  repeat with Food & Water and a network interruption.
- Exercise name matching, uploaded program attribution and post-workout
  summary/back flow with real workout data (existing automated coverage passes
  but Samsung acceptance test remains).
- Full behavior-level review of all 42 authenticated privileged RPC
  functions and permission changes; a static `auth.uid()` check alone
  is not an authorization proof. Investigate any new Supabase Security
  Advisor findings before making schema changes.
- Native Android APK for these web source updates requires a new release;
  **do not** update the user's existing signed APK until regression tests
  and release packaging pass.

This document tracks findings accurately; it is not a blanket security
certification.
