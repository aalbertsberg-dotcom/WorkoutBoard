# Priority 3: startup and reconnect review

Baseline: v2.16.37 physical acceptance, PR #179 draft; Priority 2 green on 766f2f8. SQL candidate and rollback remain unchanged and unapplied.

Confirmed source-level defects: foreground program reads used null/error responses as empty tracking and history; foreground workout reads could replace an existing plan after failure. Offline-to-online recovery did not explicitly trigger the Today refresh, and tokenless initial recovery could miss a reconnect. Plan also used misleading migration messages and could erase cached tracking after failed reads.

Scoped changes:
- Require every read in a coherent program/workout group to succeed and return an array before updating data. A confirmed empty list is still valid. Abort bounded network batches and reject stale owner/token/request/snapshot results.
- Preserve the cache, durable recovery queue, completion history, current program and mounted workout editor. No automatic background maintenance writes or editor replacement while a workout is open.
- Reconnect, focus, pageshow, visibility and native app foreground trigger a debounced foreground refresh. Token recovery can retry an otherwise blocked no-cache start. No new auth bypass or session persistence changes.
- Cached Today renders the existing program hero. Unconfirmed empty caches show a checking/review state instead of asserting no program. Confirmed empty live results retain normal discovery.
- Avoid flashing a syncing toast for an empty queue. Plan retains last confirmed saved data, distinguishes unavailable calendar data from an empty week, and uses connection/retry text rather than migration advice.
- New tests cover failed and recovered tracked reads, same-owner offline reload, reconnect, actual confirmed empty program lists and editing a set while a failed foreground request is delayed. Existing recovery, account isolation, browser and native gates must pass again.

Validation limitations: native compatibility compiles the Android/iOS wrappers and checks installed debug APK OCR and secure storage; browser tests exercise the shared React startup/reconnect path with synthetic accounts. Physical signed APK and installed PWA cold/warm/offline timings, visual transitions and native resume remain pending final acceptance; no physical timing claim. Existing deletion/guest-cleanup controls, TestFlight hold, Simple View deferral and original 178917.jpg hold unchanged. No production SQL, migration, deployment or history backfill.
