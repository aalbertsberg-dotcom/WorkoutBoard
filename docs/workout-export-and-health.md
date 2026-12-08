# Shared workout export and native health integration

The versioned single-workout JSON document, CSV projection and readable summary share WorkSet's existing completion metrics. It is generated locally from the selected completed workout; never fetch or expose unrelated account data. It excludes account identifiers, notes, GPS coordinates and biometrics. The existing full encrypted account backup and account CSV remain unchanged.

Web: download CSV/JSON or use system sharing where available. Native Android/iOS: Capacitor Share presents text/CSV/JSON data through the system share sheet. This is not a native file attachment, direct health import or WHOOP sync. Native validation must pass before distribution.

Next health integration: map the completed workout to platform-specific supported records only, with explicit opt-in and duplicate prevention. Apple HealthKit requires a signed iOS app with HealthKit capability/entitlements and user permission. Android Health Connect requires corresponding native permission and activity record handling. Existing recorded timestamps and trustworthy duration must be used; never invent a start time, calorie count or biometric measurement. Confirm WHOOP imports an eligible activity without duplicate records; exercise/rep/load transfer is not guaranteed. Do not request unrelated health permissions. No third-party bridge account required.

Apple developer enrollment, bundle identifier ownership, provisioning, GitHub encrypted signing secrets and TestFlight beta approval are separate prerequisites. Simulator builds do not prove HealthKit or real-device behavior. Android uses original signing certificate and package identity. Web remains primary, with shared UI and data model.

## WHOOP manual transfer
WorkSet formats completed strength sets as plain text with explicit pounds and no account IDs or notes. Open Export this workout → Export for WHOOP → Copy for WHOOP. In WHOOP Strength Trainer, use Generate with WHOOP AI if present, paste, review, and link to the existing activity. Official WHOOP Coach documentation describes the feature as coming soon, so actual availability must be verified on Nathan’s account. No claim of an official import format, direct integration or verified AI parsing. No other app required. Clipboard fallback provides selectable text. Recovered-only and non-strength workouts do not show this action.

2.15.2 candidate: Export workout near the summary heading opens a compact dialog with Copy for WHOOP immediately visible. Preview is optional and opens automatically if clipboard access fails. WHOOP import availability is unchanged; no external account connection. CSV/JSON and summary sharing are retained.
