// Human-readable highlights maintained with user-facing changes.
export const WORKSET_UPDATE_NOTES=[
  {id:'2026-12-04-welcome-tour',date:'2026-12-04',version:'2.13.5',title:'Welcome tour and Help & Tips',items:[['New','Five short navigation screens for confirmed new signups, with Skip, Back and Next. Existing accounts never get an automatic tour.'],['New','Me → Help & Tips includes replay and quick guidance for training, teams, GPS, offline sync and nutrition.']]},
  {id:'2026-12-04-my-team',date:'2026-12-04',version:'2.13.5',title:'My Team program progress',items:[['Improvement','Together now has My Team for private program groups, separate from live workouts and Community.'],['Improvement','See teammates’ last completed workout and opt-in current week, day, next workout and overall progress. No private strength maxes or workout notes are shared by this status feature.']]},
  {id:'2026-12-04-coaching-admin',date:'2026-12-04',version:'2.13.5',title:'Together is for friends',items:[['Improvement','Moved optional coaching and managed athletes to Administration. Together emphasizes friends, program groups and live sessions.'],['Fix','Friend card heading and coaching name input spacing; recent archive sessions display the program name rather than its internal identifier.']]},
  {id:'2026-12-04-weight-basis',date:'2026-12-04',version:'2.13.5',title:'Know how your program calculates weights',items:[
    ['Improvement','Plan cards and previews show training max, full saved 1RM, mixed, manual or unconfirmed calculation basis.'],
    ['Improvement','Me clarifies that you enter your full actual or estimated 1RM, not an already reduced training max. No program weight formula changed.']
  ]},
  {id:'2026-12-02-layout',date:'2026-12-02',version:'2.13.4',title:'Cleaner spacing and consistent controls',items:[
    ['Improvement','Saved 1RM history lists actual changes only; starting snapshots are retained privately in the underlying history.'],
    ['Fix','Strength trend charts fit the screen, and the saved-max controls have consistent spacing and a larger history disclosure.'],
    ['Improvement','Shared page spacing, button sizing, compact mobile header and bottom navigation clearance apply across web and native layouts.']
  ]},
  {id:'2026-12-02-native-steps',date:'2026-12-02',version:'2.13.3',title:'Android step counting and GPS continuity',items:[
    ['Improvement','Installed Android uses the phone’s hardware step counter during walks and runs when Physical activity permission is granted. It starts automatically on subsequent activities.'],
    ['Improvement','GPS requests stationary location updates on Android and preserves route breaks rather than inventing missing distance.'],
    ['Fix','Workout step totals remain separate by account and activity; manual overrides are preserved. Screen-locked sensor behavior still needs real-device verification.']
  ]},
  {id:'2026-12-01-cardio-completion-time',date:'2026-12-01',version:'2.13.2',title:'Accurate activity time after finishing',items:[
    ['Fix','Walking, running and cycling summaries now use the actual finalized timer rather than the pre-finish duration.'],
    ['Fix','Pause and Finish calculate elapsed time from the saved timestamp, even if screen locking suspended the visible timer.'],
    ['Improvement','Interrupted GPS routes are clearly labeled without changing recorded distance or inventing pace.']
  ]},
  {id:'2026-11-29-offline-recovery-2131',date:'2026-11-29',version:'2.13.1',title:'More dependable offline saves and account switching',items:[
    ['Fix','A late Food & Water refresh no longer replaces a newer saved meal or water entry; offline entries remain available after reopening WorkSet.'],
    ['Fix','Signing out clears the cached offline session, and delayed startup checks cannot sign in a previous account again.'],
    ['Improvement','When an online sync needs attention, tap Retry in the small status bar instead of waiting for the next automatic attempt.'],
    ['Improvement','Additional browser and recovery checks protect in-progress workouts and account data.']
  ]},
  {id:'2026-11-29-reliability',date:'2026-11-29',title:'Safer sync, more useful food results and easier Together',items:[
    ['Fix','Queued offline food and workout edits no longer overwrite each other when their identifiers match; account-specific drafts and retries are more strongly protected.'],
    ['Fix','Delayed notification and program-group updates are kept with the correct signed-in account.'],
    ['Improvement','Verified restaurant foods appear ahead of preview-only suggestions; USDA entries based on 100 g are labeled as weight portions, not item counts.'],
    ['Fix','Inconsistent USDA calories cannot be logged until you choose a verified alternative. Together leave/delete actions use clear WorkSet confirmations.']
  ]},
  {id:'2026-11-29-signed-android',date:'2026-11-29',title:'Stable Android APK and progress photos',items:[
    ['New','WorkSet for Android has a single permanently signed APK download and an in-app update option.'],
    ['Fix','Samsung Android Back now asks before exiting from Today; workouts and in-app dialogs retain their own Back behavior.'],
    ['Improvement','Progress → Body & Photos has a private gallery with full-size viewing and separate Delete buttons.'],
    ['Improvement','Android sign-in tokens are protected by device-held encryption; backups can be password-encrypted.']
  ]},
  {id:'2026-11-28-web-apk-download',date:'2026-11-28',title:'Download Android from WorkSet',items:[
    ['New','Settings & Account can find and download a published signed Android APK, with a link to testing builds when no signed release is available.'],
    ['Fix','Corrected an automated test import that blocked the previous program-attribution deployment.']
  ]},
  {id:'2026-11-28-program-author',date:'2026-11-28',title:'Credit the author of an uploaded program',items:[
    ['New','New spreadsheet uploads include an editable program author, defaulting to your display name. Author credit stays with shared copies.'],
    ['Improvement','531 Original Challenge is credited to Nathan. All other existing programs remain unchanged.']
  ]},
  {id:'2026-11-28-summary-back',date:'2026-11-28',title:'Workout summary returns to the right screen',items:[
    ['Fix','Open a completed workout from Today, Me or Progress and Back returns to the original screen, including after refresh. Workouts opened within History return to the calendar or list.']
  ]},
  {id:'2026-11-28-summary-first',date:'2026-11-28',title:'Workout summaries first, editing only when requested',items:[
    ['Improvement','Open a completed workout to see its read-only Workout Summary at the top, with expandable exercise and set details.'],
    ['Improvement','Today and pinned shortcuts open summaries instead of editors. Edit is a separate action, and Done is the primary action after finishing.'],
    ['Fix','Give workout correction fields full-width exercise names, readable status controls, and room for weights and repetitions on phones.'],
    ['Fix','Treat the first recorded strength session as a baseline rather than automatically announcing its sets as new personal records.']
  ]},
  {id:'2026-11-28-finish-review',date:'2026-11-28',title:'A better finish to every workout',items:[
    ['New','A focused post-workout review appears immediately after finishing, including free workouts.'],
    ['Improvement','See completed exercises and sets, volume, per-exercise details, heaviest recorded sets, skipped sets and session notes.'],
    ['Improvement','Cardio and mobility show activity-specific results rather than strength statistics.'],
    ['Improvement','Review and correct a saved workout or return to Today without navigating through History.']
  ]},
  {id:'2026-11-28-review',date:'2026-11-28',title:'Review workouts and keep results consistent',items:[
    ['New','Review your latest workout directly from Today. Correct names, weights, repetitions and skipped sets; add missed sets.'],
    ['Improvement','Preview corrected volume and use a shared completed-set calculation for workout logging and review.'],
    ['Improvement','Keep a private local correction draft and verify the saved workout before reporting success.'],
    ['New','Pin up to two optional quick actions on Me from Settings & Account.'],
    ['Fix','Use actual completed sets for recent strength records, excluding drop stages and distance exercises.']
  ]},
  {id:'2026-11-28-journal',date:'2026-11-28',title:'Update history and release visibility',items:[
    ['New',"What's New in Settings & Account: dated highlights, current build and searchable source change history."],
    ['Improvement','Clearer navigation labels and regression checks for collapsible program previews.']
  ]},
  {id:'2026-11-28-navigation',date:'2026-11-28',title:'Workout totals and easier navigation',items:[
    ['Improvement','Five main destinations: Today, Together, Plan, Board and Me. Bell and messages remain in the header.'],
    ['Fix','Keep completed workout volume available on load and refresh; preserve History dates, filters and selected workout.'],
    ['Fix','Return to the originating screen from Food & Water and Progress training links; remove duplicate Back buttons.'],
    ['Improvement','Compact Back controls and collapsible exercise details in program previews.'],
    ['Improvement','Show version on Me and update controls in Settings. Stable, visible 1RM save feedback.']
  ]},
  {id:'2026-11-28-training',date:'2026-11-28',title:'More flexible workouts and private communication',items:[
    ['New','Finish an exercise early, remove individual sets and log weighted multi-stage drop sets.'],
    ['New','Search and manage user-confirmed exercise history links and preferred names, including from Me.'],
    ['Fix','Keep exercise suggestions above the keyboard. Count drop stages in volume without inflating PR estimates.'],
    ['New','Private notification previews, direct and program-group messages, invitation controls and optional email integration.']
  ]},
  {id:'2026-11-27-programs',date:'2026-11-27',title:'Programs and training together',items:[
    ['New','Review and import structured XLSX/CSV programs and track the 5/3/1 Original Challenge.'],
    ['Improvement','Preserve program starting baselines, training-max calculations and logged test results.'],
    ['New','Private program groups, shared workout recaps and opt-in strength summaries.'],
    ['Fix','Preserve the active added exercise and set through screen lock and reload.']
  ]},
  {id:'2026-11-25-nutrition',date:'2026-11-25',version:'2.8.0–2.12.0',title:'Food, water and mobile updates',items:[
    ['New','Food diary, hydration tracking, calorie or macro goals and nutrition goal estimates.'],
    ['Improvement','Food discovery, serving accuracy, search relevance and mobile logging.'],
    ['Improvement','Android system-navigation spacing, signed APK update verification and launcher branding.']
  ]},
  {id:'2026-11-22-23',date:'2026-11-22–23',version:'2.7.8–2.7.16',title:'Records, timers and cardio reliability',items:[
    ['Fix','Align Records and Progress with completed sets and distinguish new PR events from existing records.'],
    ['Improvement','Persistent Board drafts, workout timers and readable measurement and 1RM inputs.'],
    ['Fix','Restore overnight cardio sessions, reject stale GPS fixes and preserve manual duration and distance in History.']
  ]},
  {id:'2026-11-18-20',date:'2026-11-18–20',version:'2.7.3–2.7.7',title:'Recovery, GPS and Beats',items:[
    ['Improvement','Safer backup and restore, account isolation and durable 1RM saves.'],
    ['Fix','GPS acquisition, autosave responsiveness and cardio rendering.'],
    ['New','Optional audio and visual cadence beat timer for training and outdoor activity.']
  ]}
]
