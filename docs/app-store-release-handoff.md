# WorkSet release handoff — Priority 6

December 17, 2026. PR #144; issue #143 remains the release authority. This handoff separates the prepared submission material from actual acceptance evidence.

## Prepared package

- Product-page copy, keywords, category, URLs and review notes: app-store-submission-draft.md.
- Age rating, compliance and owner declarations: app-store-compliance-checklist.md.
- Privacy labels, provider inventory and native manifests: app-store-privacy-disclosures.md.
- Screenshot order, actual-device sizes and local validation: app-store-screenshot-capture.md.
- Public support and privacy candidate files: public/support/index.html and public/privacy/index.html.
- Moderation procedures: community-moderation-runbook.md.

## Reviewer setup (only after accepted backend and build)

1. Use ordinary WorkSet signup and email confirmation for three dedicated synthetic accounts on the backend actually used by the signed review build. No administrative role, real customer records, or bypass of authentication.
2. Main review account: choose an available program, complete several ordinary strength sessions, record a synthetic food/water entry, and enable optional community sharing.
3. Companion review account: accept a connection from the main account, send a benign sample message and share a sample workout. Confirm the main account can inspect the message, report it and block/unblock the companion. Reset test-only moderation state through supported controls before handing the accounts to Apple.
4. Separate disposable review account: confirm sign-in and account deletion controls; preserve the primary review account for other review tasks. Never delete a real account for review.
5. Test all accounts from the exact signed build. Enter the primary login and password in App Store Connect's review information; provide companion/disposable access through the secure review notes as needed. Never commit credentials. Avoid any requirement for the reviewer to receive an email or wait for a friend to respond.

## Consolidated acceptance record (Priority 7 onward)

| Gate | Required evidence | Status |
| --- | --- | --- |
| Candidate revision | Exact tested Git SHA, version, backend and schema inventory | Pending consolidated build |
| Community + erasure | All regression checks, live canonical deletion and cleanup of synthetic stage accounts, operator assigned | Live erasure retest outstanding |
| Public URLs | Anonymous HTTPS access to support and privacy policy v1.1, then accurately updated activation policy; correct contents and reciprocal links | Candidate source ready; live access not verified |
| Review accounts | Verified sign-in, sample data and accessible social/deletion flows | Provision after target backend approval |
| Screenshots | Genuine accepted iPhone captures and applicable iPad captures, asset validator and visual privacy review | Capture after acceptance |
| iOS archive | Signed archive, actual SDK, device family, bundle ID, icon, entitlements and privacy manifest verification | Signed build pending |
| Apple declarations | Actual App Store Connect questionnaire, data labels, encryption/export, medical-device status and age rating | Owner review and signed build required |
| Distribution | Confirm legal rights holder, rights/attribution for bundled assets and programs, territories, price, review contact and release method | Owner confirmation required |
| TestFlight | Accepted upload and physical iPhone pass | Priority 8 |
| Public submission | Issue #143 evidence complete and explicit owner approval | Priority 9 |

Do not mark Priority 6 production-ready or issue #143 complete just because this documentation exists. Preparation is complete once repository checks pass; actual release assets and declarations remain dependent on acceptance. No production rollout, uploads, account creation or App Store Connect writes are performed by this handoff.

## Coordinated reviewer provisioning (not provisioned)

Use dedicated non-admin synthetic identities: primary reviewer with sample workout/nutrition/history, companion for messaging and sharing, disposable deletion reviewer. No reuse of andy or existing testers. Provision only against final approved backend; verify access from signed candidate; credentials directly in App Store Connect only. Separate genuine anonymous account tests guest deletion. Preserve primary and companion while disposable account tests deletion. No real-user records in reviewer samples.
