# WorkSet community moderation — operator runbook

Release candidate; staging only until the release gate is approved.

## Daily operation

- Open Admin → Community reports → Pending review. Review oldest first; check all pages. Review at least daily and promptly when a safety concern is reported.
- Only use the report-scoped evidence. Do not browse unrelated private workouts or conversations. Never export reports to a public location or put evidence into ordinary support logs.
- Assess the context and reason: harassment, spam, inappropriate content, or other. If evidence is insufficient, use approved support channels to request clarification without exposing the reporter.
- Dismiss when removal is unwarranted. Remove only the reported content when the violation is established; the underlying fitness record must remain intact.
- For serious or repeated violations, consider the existing 1-, 7-, or 30-day posting restriction after removal. Verify the returned expiration; private training and nutrition must remain available. Lift an inappropriate restriction after review. Do not claim restrictions block all possible social interaction: the current restriction targets posting/messages.
- Use the support contact in the approved privacy policy for complaints and appeals. Do not promise a specific response time unless an operator can meet it. Escalate imminent credible threats through appropriate safety/emergency channels; do not investigate privately.

## Filter handling

The initial narrow phrase rules cover high-risk language, not all objectionable content. Shared titles, summaries, community labels and messages are checked on the server. Ordinary fitness language should remain usable. Reports and blocks are still necessary. Review false positives and newly identified abuse patterns; rule changes require review, regression tests and staging verification before release. Never scan private fitness or nutrition entries for community filtering.

## Acceptance gate

Before public submission:
- Real staging users: opt-in/out, profile privacy, visible-content reports, duplicate receipts, nonparticipant message denial, block/unblock, notification suppression and no blocked contact via legacy RPCs.
- Administrator: pending queue with more than one page, removal/dismissal, repeated decisions, restriction/lift, unauthorized access denial; confirm evidence is restricted.
- Filtering: each shared field, ordinary training terms, updates, and private training unaffected.
- Account erasure: canonical worker only; preserve surviving conversation history, retire direct chat, remove report/block references for departing account and preserve unrelated data. Reconcile existing synthetic retry jobs before a new clean test; never bypass leases or manually remove Auth rows.
- Verify staging data cleanup and final CI on the release commit; include real web/Android/iPhone UI checks in consolidated acceptance.
- Assign a real operator for daily review and support escalation before launch.

Do not activate production, merge the release candidate, or represent this checklist as completed without evidence.