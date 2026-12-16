# WorkSet App Store submission — working copy

Status: internal draft, not submitted. Baseline 2.16.17. Final text and declarations must match the signed release candidate, not unreleased branches.

## Listing copy

Name: WorkSet
Subtitle candidate: Workout & training tracker
Promotional text candidate: Plan your training, log completed workouts, track your progress and train together.

Description:
WorkSet brings your training into one place. Follow a structured program or build your own workouts, record sets, reps and weights, and review your workout history and progress over time.

- Explore training programs and daily workouts, with options to scale the challenge.
- Track strength, personal records, cardio activities and body measurements.
- Record food, hydration and nutrition goals.
- Connect with friends and train together using WorkSet accounts.
- Keep logging while offline and synchronize supported records when you reconnect.

WorkSet is designed to support your training, whether you are starting a routine or working through an established program. WorkSet does not provide medical advice.

Do not advertise unshipped achievements, team competitions, account deletion, automatic WHOOP/Apple Health integration or guaranteed offline conflict resolution.

## Privacy-label inventory — verify against final app

| Data category to assess | Known processing / purpose | Remaining verification |
| --- | --- | --- |
| Contact information and identifiers | Email, display name, account ID; authentication and account functions | Actual identity/provider fields, reviewer account |
| Health and fitness | Workouts, 1RMs, nutrition, hydration, measurements; personal tracking | Final retention, optional sharing, exact label categories |
| Precise location | Routes during outdoor activities with permission | Actual native background behavior, map requests, storage and deletion |
| User content | Progress photos, messages, group activity, feedback, programs | Content reporting, moderation, storage, deletion, email processing |
| Diagnostics | Optional user-initiated diagnostics export and TestFlight feedback | Verify production telemetry, crash data, logs and retention |
| Third-party food lookup | USDA and FatSecret provider requests; FatSecret individual raw nutrition device-only, permitted food IDs and daily summaries synchronized | Verify provider data flow, attribution, server logs and backup exclusions |
| Other data | Local drafts, preferences, pending synchronization and exports | Verify final storage map and account-specific cleanup |

Determine linked-to-user and tracking answers only after audit of actual shipping SDKs and network requests. Do not infer that a privacy policy draft is a completed privacy declaration.

## Reviewer account and review notes

Create a dedicated non-admin review account only after release candidate verification. Use synthetic workout history, sample program, food diary and an opted-in synthetic friend. Do not include real users' names, photos, messages or precise routes. Provide working credentials directly in App Store Connect, not repository, screenshots or chat. Make all reviewable features accessible without relying on an unresponsive friend; supply second test account/instructions if required for the Together flow.

Reviewer walkthrough: sign in; Today > start and complete workout; Plan > preview program; Me > history/analytics; Food & Water > food lookup and logging; Together > friend invitation and messaging; Settings > privacy controls, report/block flow and account-deletion initiation when fully implemented. Use a separate disposable account for destructive deletion verification. Do not claim review readiness until tested.

## Screenshots

Use the existing six-screen plan in app-store-readiness-2026-12-09.md. Capture actual signed iPhone app with synthetic content after UI is frozen; no fabricated screenshots.

## Release gate

Issue #143 remains the controlling checklist. Public submission requires completed account deletion, finalized public privacy policy and privacy labels, moderation/reporting/blocking, offline integrity, real-device acceptance and owner approval. TestFlight is not public submission.
