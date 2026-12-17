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

## December 17 provider retention verification

Project metadata and organization plan were inspected through Supabase management access, read-only. Production WorkoutBoard is in us-west-2 and WorkSet-Staging in us-west-1, both in the same Free organization. No plan or billing changes were made.

| Provider | Verified published behavior | Release implications |
| --- | --- | --- |
| Supabase | Free plan advertises one day of API/database log retention; automatic daily database backups are a paid-plan feature. | Do not claim daily managed backups or a guaranteed backup recovery window. Verify any separately maintained exports, storage versions, provider internal retention and deletion restore procedure. |
| Resend | Free/Pro/Scale retain sent email and logs for 30 days, with provider backups persisting seven days; Enterprise retention can differ. Individual erasure requests can be escalated to Resend support. | Staging sender accepted a simulator message. Account plan and public sender domain still need verification. Do not describe provider acceptance as inbox delivery. |
| OpenStreetMap Foundation | Tile requests expose IP and request details to the tile infrastructure. | Disclose map-area/network metadata; no unsupported universal purge deadline. Do not implement tile prefetch. |
| Pwned Passwords | k-anonymous password checks send a five-character SHA-1 prefix, not the full hash or password. | Do not send account identifiers to the password-check endpoint; no precise request-log retention asserted. |
| USDA FoodData Central | API is IP rate-limited; food queries go through the server-side API. | No precise query retention verified; disclose necessary lookup data and avoid claiming zero provider logging. |
| FatSecret | Platform API terms and storable-data rules apply to the actual integration. | Keep raw item values device-only as implemented; do not mistake API caching restrictions for provider retention. Confirm negotiated terms/processor data handling where applicable. |
| GitHub Pages | Visitor IP addresses are stored for security. | Disclose site hosting/network logs; no fixed log expiration asserted. |

References checked December 17, 2026:
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/kb/faqs/platform/free-plan-backups
- https://resend.com/security/gdpr/
- https://osmfoundation.org/wiki/Privacy_Policy
- https://operations.osmfoundation.org/policies/tiles/
- https://haveibeenpwned.com/api/v3
- https://fdc.nal.usda.gov/api-guide/
- https://platform.fatsecret.com/terms
- https://platform.fatsecret.com/docs/guides
- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

## Native manifest implementation

WorkSet's first-party manifest is now maintained at native/ios/PrivacyInfo.xcprivacy and inserted into the generated Capacitor App target's resource phase by scripts/install-ios-privacy.rb. The app-owned known collected types are declared linked, app functionality, no tracking. The app manifest deliberately does not invent required-reason API codes; SDK declarations remain separate. scripts/verify-ios-privacy.py checks the actual simulator app bundle and future signed archive for the manifest, identity, permission descriptions, background location mode and unexpected tracking declarations; it prints the complete bundled SDK manifest inventory. A simulator build is not a signed archive review. Review inventory and pinned SDK source/required-reason API usage before asserting completeness; App Store Connect validation is still required. The existing camera/motion/active GPS purposes are retained; the location description now mentions the explicit GPS check.

References: https://capacitorjs.com/docs/v7/ios/privacy-manifest and https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api and https://developer.apple.com/documentation/bundleresources/describing-data-use-in-privacy-manifests.

No production data, deployment, plan, signing credentials, or TestFlight release changed. Proposed retention policies and policy text remain subject to owner approval and final release configuration verification.

## Native privacy validation — actual simulator bundle, December 17

Commit 6672b450b500fd5623c843d348c4f2bb8a1875a0 native workflow 50109441272 succeeded on both Android and iOS. The iOS job 154502373433 confirmed the application bundle contains WorkSet's first-party manifest and two SDK manifests: Frameworks/Capacitor.framework/PrivacyInfo.xcprivacy and Frameworks/Cordova.framework/PrivacyInfo.xcprivacy. The SDK manifests reported no collected data, tracking or required-reason entries. The application manifest reported twelve collected data types and no tracking. Bundle ID and permission description verification passed. This is evidence of packaged resources, not evidence that no required-reason APIs exist.

Compared the twelve actual first-party data type identifiers and purpose with Apple's documented enumerations (https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacycollecteddatatypes/nsprivacycollecteddatatype and https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacycollecteddatatypes/nsprivacycollecteddatatypepurposes); all match, including the case-sensitive EmailsOrTextMessages and PhotosorVideos names. Hardened bundle verification to enforce this exact reviewed set. Added an inventory of candidate API uses in lockfile-pinned native SDK source to CI (scripts/audit-ios-required-reasons.py). It reports evidence only; it does not automatically invent reasons or replace SDK manifests. The exact background-geolocation v1.3.1 Swift source was reviewed at https://raw.githubusercontent.com/capacitor-community/background-geolocation/v1.3.1/ios/Plugin/Swift/Plugin.swift: it uses Core Location and device charging state to select location accuracy; no obvious required-reason API call in that file. Exact installed package source inventory and final signed archive privacy report remain necessary. Apple does not accept apps missing required-reason declarations (https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api).

Owner review: proposed policy at docs/privacy-policy-release-candidate.md, current policy version 1.0; public and bundled copies are consistency-tested. Approval should confirm support contact, no sale/advertising tracking, privacy-rights handling, retention and deletion commitments. Publication and actual App Store Connect responses are deferred to the approved consolidated release, not implied by the simulator build. No deployment or production changes.
