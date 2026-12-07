# WorkSet polish and verification plan — 2026-12-07

Principle: track effortlessly, train your way, see your progress. Web first, Android second. Preserve all established functionality, data, navigation and signing.

| Workstream | Acceptance |
| --- | --- |
| Visual polish | Check Today, live workout, completion/History, Plan, Together/inbox, Board, Me/Progress, Food & Water on 320–430px phones and desktop; verify readable labels, consistent sibling card alignment, 44px primary controls, no clipping, sticky navigation and keyboard clearance. |
| Everyday workflow | Review start/resume, set entry, finish, edit, repeat meals, search/preview, messaging and Back. Remove duplicate controls, not features. |
| Reliability | Verify cold offline start, draft reopen, finish exactly once, reconnect retries, account switch, cross-tab/device conflicts and nutrition entries. Never delete queued data to fix a sync. |
| Guidance | Optional difficulty ratings, read-only suggestions, goal/history-based program recommendations, verified technique references. No prescription, progression, training max or 1RM mutation. Account sync requires separate owner-only storage and tested conflict handling. |
| Regression/release | Unit, cross-browser, production offline shell, dependency audit and targeted native checks before release. Real phone and two-account testing explicitly separate from synthetic CI. |

Current: 2.14.7 stable web, signed APK channel unchanged. 2.15.0 integrated candidate not released. No new user questionnaire, AI dependency, or paid service.
