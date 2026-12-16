# Account deletion and moderation fulfillment — release-blocking runbook draft

## Account deletion
Apple permits a deletion request that is fulfilled within a reasonable, disclosed period; the request must initiate deletion in-app and actually lead to completion. See https://developer.apple.com/go/?id=ar-ad-support. The current request candidate records consent and a recent live authenticated session and shows administrator requests. It is NOT a completed deletion service or permission to delete a real account.

Before production enablement:
1. Decide a processing deadline and support responsibility. Review the request queue regularly, provide the user an acknowledgement and completion notification, and handle failures and recovery.
2. Authenticate the operator and verify exact account ID. Do not process by display name or email substring. Never ask the requester to expose a password.
3. Resolve shared dependencies (group owner transfers require successor consent; shared sessions and direct/group/program chat preservation require explicit policies). Retain other users' independent records. Run the internal shared-dependency preflight; serialize final reconciliation and deletion so new dependent records cannot appear between check and deletion. Never run raw auth.users deletes against production to test. The staging-only `account-deletion-final-guard.sql` candidate adds a final hard-delete trigger that requires a processing request, locks known dependency tables with NOWAIT (busy transactions must be retried), rechecks shared dependencies, rejects remaining private photo metadata or owner/ownerless account-folder objects, and rejects active sessions. It is not deployed and must be exercised through the actual Auth admin API in an isolated environment; soft deletion does not invoke this trigger. A privileged fulfillment service must securely claim requests, stop new account access, resolve ownership with consent, and handle failures. The trigger is deliberately fail-closed for unrequested hard deletions; assess Auth maintenance compatibility and concurrent writes before any production deployment.
4. Remove account-owned data, private photo storage objects, and user-generated shared content as applicable. Revoke sessions and prevent stale-client writes; use supported Auth admin API. Verify actual deletion, handle storage/backup retention, and notify the user. Avoid recording unnecessary identifying details in completion audit.
5. Stop deleted-account writes across tabs/devices and run confirmed-owner cleanup of localStorage, IndexedDB and offline queues. Verify a second account's data remains intact. Already-offline devices cannot receive a deletion event immediately; define recovery upon reconnection.
6. Exercise complete lifecycle with synthetic users and actual private media and shared records in a nonproduction environment. Verify normal sign-out is nondestructive. Only then enable the in-app request in a production release.

## Content reporting
Candidate records reports about a visible community post or an actual message the reporter can access. Evidence is limited to the reported post title or message body, not unrelated messages or health metrics. Only designated administrators may query report evidence; clients cannot update/delete evidence. Duplicate report retries return the same receipt. The report itself is not a moderation decision.

Before public community enablement:
- Implement server-enforced blocking on friend requests, direct messages, group invitations and discovery; define behavior in shared groups and preserve unrelated members.
- Implement report resolution, targeted content removal, account restrictions, objectionable-content filtering, support contact and timely operational review. Cover notifications and cached content.
- Finalize evidence retention and deletion policy; current proposed report rows cascade when either associated account is deleted, so evidence retention requirements must be reviewed.
- Test two-account block/unblock and attempted bypass through legacy RPCs, membership changes and concurrent writes. Ensure non-admins cannot view reports, and moderators cannot read unreported private messages via the reporting feature.

References: Apple App Review Guidelines 1.2 and 5.1.1(v). No public submission until issue #143 gates are met.
