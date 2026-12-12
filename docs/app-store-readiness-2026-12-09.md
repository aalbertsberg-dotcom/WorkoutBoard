# WorkSet public-release gate — December 9, 2026

## Current evidence
- Main 2.15.2 web deploy, build, smoke and signed Android release passed; APK android-v100020 is published. TestFlight 2.15.2 build 4 contains branded icon and passed 363 unit tests; owner screenshot shows Testing, 3 invited, 1 install, 3 sessions and no crash count reported. Real-device functionality not yet established.
- Native GPS PR #104 passed build, mobile-browser smoke, Android/iOS native compatibility and merged e3a12319. Actual locked-screen route measurement remains unverified. Next version 2.15.3 candidate includes support page and first-session focus regression; CI required. Web first.
- Read-only live database check 45/45 public tables RLS enabled. Prior reviews are not exhaustive authorization proof. No production database rows or settings changed.
- No committed package lockfile found; dependency reproducibility requires separate lockfile generation and review.

## Public-release blockers
- Apple requires in-app initiation of account deletion (5.1.1(v)). AccountSecurityPanel currently offers reset/confirmation only. Do not simply delete auth.users: direct cascade FKs exist for program_groups.owner_user_id, shared_sessions.host_user_id and workset_chats.created_by. Secondary cascades delete other members' group posts, memberships, shared session results and chat messages. Need explicit ownership-transfer or carefully defined preservation policy, private photo object cleanup, account-owned local queue/drafts cleanup, verified recent authentication and server-side authorization, retryable deletion, and two-account staging tests. No destructive production tests. Account deletion not implemented in this candidate.
- Crash-screen recovery privacy fix in development: current-account-only durable drafts and personal pending edits; excludes generic cache, social data, session credentials and ownerless legacy drafts without deleting them. Full CI and physical-device verification pending; not a privacy certification.
- Retention, backups, deletion timelines and actual third-party processing need owner confirmation; publish final privacy policy only after factual verification. App Store privacy declarations must match shipping behavior (including WebView, health/fitness, precise location, email, private messages/photos and user IDs). Confirm provider retention and map requests.
- Review social user-generated content moderation/reporting/blocking and age rating. Do not claim Apple Health/Health Connect or direct WHOOP synchronization until implemented and verified.
- Support candidate URL: https://aalbertsberg-dotcom.github.io/WorkoutBoard/support/ (not verified live until main deployment).
- Confirm France exclusion matching encryption questionnaire or revisit classification; confirm distribution territories, EU trader status if relevant, and future SDK requirements.

## Screenshot capture plan (real app, synthetic account only)
1. Today: Your training. Your way.
2. Active strength workout: Powerful workout tracking.
3. Plan preview: Follow your favorite programs.
4. Progress: See your strength improve.
5. Food & Water: Fuel your fitness.
6. Together: Train together.
Use genuine iPhone screens; no personal emails, private messages, photos or routes. Capture at supported Apple dimensions; overlay marketing headlines without obscuring actual UI. Do not substitute Android shots or fabricated screenshots.

## Physical acceptance
- iPhone and Samsung: new account confirmation, switch tabs/return, navigation and keyboard; complete a strength workout; compare history on web.
- GPS: short outdoor walk with precise location, verify nonzero distance and map, lock screen for 2 minutes, resume and finish; compare known distance. Never invent missing route.
- Offline: while signed in, airplane mode, record sets, close/reopen, finish, reconnect twice, verify one history record and exact sets; repeat food and water. Confirm no cross-account queue replay.
- Two users: invite/accept/decline, messages/read state, shared group permissions, account switching. Verify actual WHOOP paste if available.

References: https://developer.apple.com/app-store/review/guidelines/ ; https://developer.apple.com/go/?id=ar-ad-support ; https://developer.apple.com/app-store/app-privacy-details/ .
