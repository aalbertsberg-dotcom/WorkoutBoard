# WorkSet App Store privacy disclosure worksheet — release candidate

Status: candidate, not submitted. Review against the exact signed iOS release binary and service configuration before entering answers in App Store Connect.

Privacy policy URL after publication: https://aalbertsberg-dotcom.github.io/WorkoutBoard/privacy/
Privacy choices/support URL: https://aalbertsberg-dotcom.github.io/WorkoutBoard/support/
Confirmed existing public support contact: a.aalbertsberg@gmail.com.
In-app access: sign-in/create account; Me > Settings & Account > Account & Security; account recovery screen. Public page requires no account.

Apple references:
- https://developer.apple.com/app-store/app-privacy-details/
- https://developer.apple.com/app-store/review/guidelines/ (5.1.1 and 5.1.2)
- https://developer.apple.com/documentation/bundleresources/privacy_manifest_files

## Proposed disclosures

The following are the minimum supported data categories, subject to final binary/provider review. Data associated with a WorkSet account is linked to identity; use is primarily App Functionality. Do not mark any categories as advertising tracking unless the actual release changes. Apple requires partner collection to be considered, not just data in our own database.

| Apple data type | Candidate answer | Evidence and purpose |
| --- | --- | --- |
| Contact Info — Email Address, Name | Collected, linked, App Functionality | Auth email, profile/display name, support and invitation workflows |
| Health & Fitness — Health, Fitness | Collected, linked, App Functionality | Body measurements, nutrition/hydration, workout history, exercise metrics and user-entered/imported health-related records |
| Location — Precise Location | Collected, linked, App Functionality | Optional outdoor GPS routes saved with workouts; map tile service receives viewed area |
| User Content — Emails or Text Messages | Collected, linked, App Functionality | Messages, invitations and notifications |
| User Content — Photos or Videos | Collected, linked, App Functionality | Optional progress photos; barcode camera frames processed locally, not collected as video |
| User Content — Customer Support, Other User Content | Collected, linked, App Functionality | Feedback, report evidence, notes, posts, program/workout content |
| Identifiers — User ID | Collected, linked, App Functionality | Supabase Auth UUID and associated data |
| Identifiers — Device ID | Conservatively declare linked, App Functionality | Device-specific nutrition synchronization identifier; inspect final native SDKs for additional identifiers |
| Diagnostics — Other Diagnostic Data | Candidate: declare linked where server/account context exists | Server errors/security logs and voluntarily submitted feedback; local exported diagnostics alone do not establish off-device collection |
| Search History | Review before submission | Food query/barcode sent to server/provider, source sanitizes log messages; verify provider retention and Apple collection definition |
| Location — Coarse Location | Review before submission | IP/map requests may permit approximate location; verify service use and retention |
| Product Interaction, Other Usage Data, Crash/Performance Data | Review before submission | No dedicated analytics SDK in package.json; inspect native binary, hosting and service telemetry before deciding |

No payment, financial, address book, advertising, or data broker functionality identified in inspected candidate source. Do not infer absence solely from dependency names. App Store Connect labels must be checked against exact release artifact and third-party practices. No cross-app targeted advertising/tracking identified in inspected source; verify that no partner uses WorkSet data for these purposes.

## Provider/data flow audit

- Supabase: account, workout, nutrition summary, social records, private photos, authentication email and server logs. Check actual project backup/log retention and contract/data protection terms.
- FatSecret: food search, barcode and food identifier via server-side API; individual item history local-only; permitted summary metadata synced. USDA FoodData Central: search/details. No active Open Food Facts endpoint found in inspected nutrition-search function; do not claim it as a current provider without evidence.
- Pwned Passwords: first five characters of SHA-1 digest, not password/full digest. Direct request exposes normal network metadata.
- OpenStreetMap: map tile requests include viewed tile coordinates and network metadata; GPS routes separately stored in WorkSet workout records.
- Resend: configured transactional email; staging simulator accepted actual sender test. Public sender domain and live operational activation still required.
- GitHub Pages: website/release hosting. Apple/Google: distribution and OS permissions. Confirm their applicable practices and actual native SDK manifest declarations.
- Camera barcode processing uses on-device frames; progress photo upload is separate. Local diagnostics export is user initiated.
- Deletion receipt capability: random secret locally, digest server-side; candidate proof availability 90 days after verified deletion, 32 installations cap. Verify pruning/retention before production. Completion outbox removes recipient after terminal outcome; SQL retry bound 23 hours after first attempt or seven days before first attempt. Do not promise immediate purge of provider backups/logs.
- Account deletion supports 30-day recovery or immediate irreversible processing; explicit restore, independently owned shared records preserved. Actual staging Auth/Storage, Cron and mail simulator tested; public worker activation and physical acceptance remain gates.

## Approval checklist

- Owner approves policy, contact address and retention/rights handling. The date is a policy version date, not a claim that production is already updated.
- Confirm provider terms, retention/logging, backup retention, moderation evidence and any required legal disclosures; document actual periods and responsible operator.
- Audit actual iOS archive privacy manifests, required-reason API entries and usage strings, including third-party SDKs. Do not invent required-reason codes.
- Publish URL on official web release and verify anonymous HTTPS response and correct policy version.
- Confirm the App Store Connect form against the exact release and submit only with explicit owner approval. No listing changes in this priority.
- Physical-device policy visibility, deletion and permission tests remain part of consolidated acceptance.
