// Public release journal: describe benefits and changes users can experience.
// Technical and administrator history stays in repository commits and checkpoints.
// Only include features shipped in this build; label upcoming work separately if approved.
export const WORKSET_UPDATE_NOTES=[
  {id:'2.16.36',date:'2026-12-22',version:'2.16.36',title:'Connect directly from Community',items:[['Improved','See current public usernames where available, and send or respond to friend requests without leaving Community.'],['Fix','Community member actions reflect the current relationship.'],['Improved','Today shows saved workout information during startup checks instead of a blank loading screen.'],['Fix','Whiteboard scan results no longer replace manual edits made during recognition. Failed scans leave instructions unchanged.']]},
  {id:'2.16.35',date:'2026-12-21',version:'2.16.35',title:'Community and friend controls',items:[['Fix','Community waits for a confirmed feed before showing an empty state and rechecks the saved bodyweight sharing preference when you return.'],['Improved','Profile and friend controls fit smaller screens; exact username searches explain the difference between handles and display names.'],['Improved','Verified members can change their username without losing existing friends or workouts.']]},
  {id:'2.16.34',date:'2026-12-20',version:'2.16.34',title:'Clearer whiteboard scans',items:[['Improved','Whiteboard workout scans recognize more common format and time-cap notation, even when a title comes first.'],['New','Try Enhanced scan for faint or scattered writing. Review the editable instructions against your photo before saving or starting.']]},
  {id:'2.16.33',date:'2026-12-20',version:'2.16.33',title:'Build security maintenance',items:[['Improved','Updated the build tools to address security advisories. Existing workout and account features are unchanged.']]},
  {id:'2.16.32',date:'2026-12-20',version:'2.16.32',title:'Connect by username',items:[['New','Choose a unique username in Friends & Live, then find other verified members by their exact username without needing their email address.'],['Improved','Friend requests remain pending until accepted; existing friends and email invitations still work.']]},
  {id:'2.16.31',date:'2026-12-20',version:'2.16.31',title:'More reliable timer controls',items:[['Fix','Close the timer panel reliably without interrupting an active countdown.']]},
  {id:'2.16.30',date:'2026-12-20',version:'2.16.30',title:'Clearer progress and community updates',items:[['Fix','Recent personal bests have a readable heading on small screens.'],['Improved','Completed workouts, including cardio, can share a summary after their saved workout syncs when sharing is enabled. Route locations stay private.'],['Improved','Ended unfinished live workout recaps are grouped together, and bodyweight sharing changes show save confirmation.']]},
  {id:'2.16.29',date:'2026-12-20',version:'2.16.29',title:'Easier guest account setup',items:[['Improved','Guest accounts have a recognizable display label in Me.'],['Improved','Add an email to your existing guest account from Me to keep your workouts when you verify your email and set a password.'],['Improved','This update brings recent training trends, workout logging and timer improvements together for supported devices.']]},
  {id:'2.16.28',date:'2026-12-20',version:'2.16.28',title:'Training trends made clearer',items:[['Improved','Progress puts volume and weekly training consistency first, with selectable chart ranges and a clear current-week indicator.'],['Improved','Explore strength estimates by lift and switch cardio trends between route distance, recorded time and steps.'],['Improved','Open training trends directly from workout history. Saved maxes, records and body measurements remain accessible.']]},
  {id:'2.16.27',date:'2026-12-19',version:'2.16.27',title:'Workout reliability and a cleaner timer',items:[['Improved','Starting a timer minimizes it to the header, with controls one tap away.'],['Fix','Cancel unfinished workouts without waiting for a slow network; saved progress is protected if cancellation cannot be confirmed.'],['Improved','Today stays focused on the current workout experience, with more reliable session recovery after reconnecting.']]},
  {id:'2.16.25',date:'2026-12-19',version:'2.16.25',title:'A cleaner Today header',items:[['Improved','Open Timer, History, Notifications and Messages from the compact header. Tap Workset to return to Today.'],['Improved','Today shows completed workouts in a small inline status pill and quick sheet, only when you have a completion.'],['Improved','The program hero and taller daily workout choices lead into compact cardio and matching nutrition and weekly summary bars.']]},
  {id:'2.16.24',date:'2026-12-19',version:'2.16.24',title:'A clearer Today and exercise actions',items:[['Improved','Next Day Program leads Today with Start, Change day and Programs. Daily workout and cardio cards are more compact.'],['Improved','Exercise actions are grouped under the three-dot menu; superset badges stay visible. Swap unfinished sets without rewriting completed exercise history.'],['Improved','New workouts use one workout experience. Earlier saved drafts and older shared sessions remain recoverable.']]},
  {id:'2.16.23',date:'2026-12-19',version:'2.16.23',title:'A more balanced Today dashboard',items:[['Improved','Completed workouts collapse into a compact daily summary, with your expansion preference remembered for that day.'],['Improved','Daily and free workouts lead Today, followed by a larger program preview, paired cardio tiles and slim mobility strip.'],['Improved','Blue, rose, paused and completed cards have clearer full-card tints while active workouts remain green.']]},
  {id:'2.16.22',date:'2026-12-19',version:'2.16.22',title:'Linked superset exercise cards',items:[['New','Link two exercises in your current workout with matching superset badges, while keeping separate cards and set records.'],['New','After completing a set, automatically move to the partner’s next unfinished set. Unlink anytime.']]},
  {id:'2.16.21',date:'2026-12-19',version:'2.16.21',title:'Community privacy and easier daily workouts',items:[['Improved','Manage Community sharing from Account Settings or the compact Community toggle. Tap a member name for friendship and moderation actions.'],['New','Open the shared Workout of the Day from Today or Together.'],['New','Revisit all five daily random workouts after drawing them without using another draw.']]},
  {id:'2.16.20',date:'2026-12-19',version:'2.16.20',title:'Cleaner workout summaries and rest timers',items:[['Improved','Workout summaries and History show completed, skipped and unfinished sets within each exercise, without a duplicate warning.'],['Fix','Finishing a workout stops its rest countdown and clears the floating Rest control.']]},
  {id:'2.16.19',date:'2026-12-19',version:'2.16.19',title:'Simpler exercise actions and easier Together gestures',items:[['Improved','Use the top X to skip or remove an unstarted exercise, without a duplicate Skip button.'],['Improved','Swipe across empty space and padding in Together, while vertical scrolling remains available.']]},
  {id:'2.16.18',date:'2026-12-19',version:'2.16.18',title:'Easier workout navigation and clearer cards',items:[['Fix','Return from a random workout preview to Free Workout without leaving the app.'],['Improved','Blue and rose workout and program card accents make choices easier to distinguish, while active workouts remain green.'],['New','Swipe between Friends & Live, My Team and Community in Together.']]},
  {id:'2.16.17',date:'2026-12-15',version:'2.16.17',title:'FatSecret Premier food tracking',items:[['New','Log verified restaurant foods using provider serving information.'],['New','FatSecret barcode fallback and suggested searches.'],['Privacy','Individual FatSecret nutrition stays on your device; daily totals and food IDs sync separately.']]},
  {id:'2.16.16',date:'2026-12-15',version:'2.16.16',title:'Workout browsing and build reliability',items:[['Improved','Clear accessibility labels for workout search, filters and scaling controls.']]},
  {id:'2.16.15',date:'2026-12-14',version:'2.16.15',title:'Free Workout and daily challenges',items:[['New','Shared Workout of the Day, separate Generate and Build options, searchable whiteboard workouts and five nonrepeating random selections per device each day.'],['New','Workout instructions, equipment alternatives and elapsed timer stay available while training.']]},
  {id:'2.16.14',date:'2026-12-14',version:'2.16.14',title:'Safer serving sizes and barcode results',items:[['Improved','Conflicting package serving amounts require label verification before logging.'],['Fix','Barcode lookup checks that the returned product matches the requested code.']]},
  {id:'2.16.13',date:'2026-12-14',version:'2.16.13',title:'More dependable food searches',items:[['Improved','Changing a search cancels obsolete requests.'],['Fix','Leaving food search or dismissing a selection prevents late barcode and serving detail responses from reopening it.']]},
  {id:'2.16.12',date:'2026-12-14',version:'2.16.12',title:'Clearer restaurant food results',items:[['Improved','Restaurant names appear separately from food names and nutrition-source details, with shorter preview labels.']]},
  {id:'2.16.11',date:'2026-12-14',version:'2.16.11',title:'More accurate food and restaurant search',items:[['Improved','Common spelling and spacing variants find equivalent foods.'],['Improved','More restaurant names are recognized and exact dish names rank ahead of longer variants.']]},
  {id:'2.16.10',date:'2026-12-14',version:'2.16.10',title:'Clearer nutrition and conversation updates',items:[['Improved','Ordinary fresh ingredients rank ahead of industrial food preparations; explicitly requested frozen or packaged foods remain searchable.'],['Fix','Restaurant searches exclude retail mixes unless requested.'],['Fix','Unconfirmed nutrition totals no longer appear as zero while the diary loads.'],['Improved','Conversations preserve the visible message as new messages arrive.']]},
  {id:'2.16.9',date:'2026-12-12',version:'2.16.9',title:'More dependable searches and workout recovery',items:[['Improved','Food search returns available results even when another catalog is slow, with clearer restaurant coverage notices.'],['Improved','Startup falls back to saved workout information if a network read stalls.'],['Fix','Message composition adapts to the mobile keyboard and live GPS recovery waits for the saved workout draft.'],['Improved','Team progress and conversations avoid overlapping automatic refreshes; compact action rows fit narrow screens.'],['Added','Four archive exercise guides and clearer matching for imported workout names.']]},
  {id:'2.16.8',date:'2026-12-12',version:'2.16.8',title:'More responsive walking GPS',items:[['Fix','The live map marker follows location updates while distance is being confirmed.'],['Fix','Frequent walking fixes can accumulate movement instead of repeatedly restarting confirmation.'],['Improved','An interrupted native GPS watcher can reconnect when the app is visible, without inventing distance across missing fixes.']]},
  {id:'2.16.7',date:'December 2026',version:'2.16.7',title:'Easier navigation and reliable training',items:[['Improved','Scroll past route maps normally or choose Explore map to pan and zoom.'],['Improved','Sign out directly from your profile on Me.'],['Fixed','Food entry keyboards, barcode camera permission and message composer feedback.'],['Improved','Startup recovery, account-isolated offline sync and Together refresh.'],['Added','Four new illustrated exercise guides.']]},
  {id:'2026-12-11-reliable-workset',date:'2026-12-11',version:'2.16.6',title:'Reliable tracking, nutrition and teams',items:[['Fix','Recover saved workout sets after closing WorkSet offline, and keep completed workouts visible during reconnection.'],['Improved','Food and water edits stay with the correct diary day and account. Incomplete public nutrition records are now preview-only.'],['Improved','Unread badges refresh after confirmed reads, and unsent messages stay as drafts while offline.'],['Fix','My Team distinguishes completed and active workouts, with safer shared-status refreshes.'],['Improved','222 illustrated exercise guides and better matching for imported workout names.']]},
  {id:'2026-12-10-exercise-library-expansion',date:'2026-12-10',version:'2.16.5',title:'More exercise illustrations',items:[['Improved','Expanded the movement library to 214 illustrated guides, including strength, Olympic lifting, machine and conditioning movements.'],['Improved','More imported workout names now find the matching guide, with explicit choices when equipment or movement is ambiguous.'],['Improved','Illustrated steps are easier to read on narrow phones.'],['Fix','Phone Back now returns through exercise help and alternatives without attempting to cancel an active workout.']]},
  {id:'2026-12-10-exercise-help',date:'2026-12-10',version:'2.16.4',title:'Exercise help when you need it',items:[['New','Tap the question mark beside an exercise for technique, illustrated movement steps and alternative movements. Guides cover common movements and the Smart Program Builder catalog; more are being added.'],['New','Optional welcome setup and adjustable experience and explanation preferences in Workout Preferences. The beginner welcome cue pulses once, never during workouts.']]},
  {id:'2026-12-09-compact-workouts',date:'2026-12-09',version:'2.16.3',title:'More room for your workout',items:[['Improved','Compact set tiles share one border with a reserved delete control. Switching exercise cards gently brings the active exercise into view.'],['Improved','Notes and 1–10 RPE are clearly labeled near each exercise.'],['New','Pin up to four quick shortcuts on Me, without replacing your existing choices.'],['Fix','Program builder dropdowns have explicit accessible labels.']]},
  {id:'2026-12-09-mobile-polish',date:'2026-12-09',version:'2.16.2',title:'A cleaner workout and program builder',items:[['Fix','Set details and delete controls now have separate space, including on narrow screens.'],['Improved','Generated workouts and programs open in a dedicated review step with an easy return to settings.'],['Improved','Builder controls match the WorkSet theme, with better mobile spacing and readable labels.']]},
  {id:'2026-12-09-exercise-feedback',date:'2026-12-09',version:'2.16.1',title:'Make each exercise easier to follow',items:[['New','Alternating exercise accents help you distinguish adjacent movements while switching between sets.'],['New','Add optional notes and a 1–10 effort rating to individual exercises. Review them in your completed workout history.']]},
  {id:'2026-12-09-smart-builder',date:'2026-12-09',version:'2.16.0',title:'Build a workout around your equipment',items:[['New','Build a private, trackable program from your equipment, training goal, available time and schedule. Review and edit exercises, sets, reps and suggested weights before saving.'],['New','In Free workout, choose Add exercises myself or Build something for you. Generated sessions use the normal workout tracker and do not alter your existing program or maxes.'],['Fix','Sign-up catches common email domain typos before creating a new account.']]},
  {id:'2026-12-09-gps-support',date:'2026-12-09',version:'2.15.3',title:'Clearer location checks and help',items:[['Improvement','Native location checks use the same location service as workouts. Retry GPS after an error and open device location settings when permission is blocked.'],['New','Find the WorkSet support website from sign-in and Community & Support.']]},
  {id:'2026-12-07-settings-card-alignment',date:'2026-12-07',version:'2.15.2',title:'Easier settings navigation',items:[['Improvement','Opening a settings or training card brings it into view beneath the app header. Consistent card sizes, spacing and update buttons make the page easier to read.'],['Improvement','Export workouts near the top of the summary. Copy for WHOOP in two taps, with workout text available on demand.']]},
  {id:'2026-12-07-single-workout-export',date:'2026-12-07',version:'2.15.1',title:'Export a single workout',items:[['New','Export the selected workout from its summary or History, without exporting your whole account. Share a readable summary or use CSV and JSON data.'],['New','Copy completed strength sets for manual paste into WHOOP Coach where its workout import feature is available. No direct account connection.']]},
  {id:'2026-12-06-optional-guidance',date:'2026-12-06',version:'2.15.0',title:'Optional workout feedback and training guidance',items:[['New','Rate workout difficulty without changing your training record. Ratings are saved on this device and visible in History and Progress.'],['New','Optional program suggestions, performance reviews and illustrated exercise links. Enable these in Workout Preferences. Existing program rules remain unchanged.']]},
  {id:'2026-12-07-plan-preview-dialog',date:'2026-12-07',version:'2.14.7',title:'Open program previews without losing your place',items:[['Improvement','Preview a program in its own scrollable view. Close it to return to the same position in Plan.'],['Improvement','Program cards and preview details wrap to fit smaller screens.']]},
  {id:'2026-12-07-program-preview-readability',date:'2026-12-07',version:'2.14.6',title:'Clearer program previews',items:[['Improvement','Program previews have more readable exercise details, properly sized controls and a direct return to the selected program in the library.'],['Improvement','Today’s program preview shows full prescriptions without clipping, and lets you expand the remaining exercises.']]},
  {id:'2026-12-05-card-alignment',date:'2026-12-05',version:'2.14.5',title:'More consistent screen spacing',items:[['Improvement','Today activity cards have more readable descriptions, consistent spacing and larger utility buttons. Settings rows align with the same icon and text layout.']]},
  {id:'2026-12-05-me-polish',date:'2026-12-05',version:'2.14.4',title:'A smoother first visit and everyday tools',items:[['Improvement','New accounts have clearer signup and email-confirmation steps, optional password visibility, and a short welcome tour with an optional route to Plan.'],['Improvement','Me offers direct, customizable shortcuts to bodyweight and saved 1RMs. Keep, change or hide them.'],['Improvement','Help & Tips makes sharing and installation easier to find, with more readable menu labels.'],['Improvement','Today shows food and water progress without a separate water button. Log water in Food & Water using the existing amount shortcuts.']]},
  {id:'2026-12-05-quick-water',date:'2026-12-05',version:'2.14.3',title:'Log water without leaving Today',items:[['New','Add 8 oz of water directly from Today, using the same diary and offline save queue.'],['Improvement','Keep the latest available nutrition totals visible and reduce repeated refresh requests.']]},
  {id:'2026-12-05-calendar-food-team',date:'2026-12-05',version:'2.14.2',title:'Easier scheduling, meals and team conversations',items:[['Improvement','Browse different calendar weeks and choose a new date for an unstarted workout.'],['New','Repeat yesterday’s food into empty meal slots without changing existing meals or hydration.'],['Fix','Flag impossible public-food serving values, keep your reading position in conversations, and recover team loading when your connection returns.']]},
  {id:'2026-12-05-today-quick-weights',date:'2026-12-05',version:'2.14.1',title:'A more useful Today and quicker set entry',items:[['Improvement','See your next program day, this week’s recorded workouts, and today’s food and water progress without opening another screen.'],['Improvement','Adjust manual set weights in five-pound steps, or choose your previous workout’s weight when available.'],['Fix','A zero-second rest setting no longer starts a default rest timer.']]},
  {id:'2026-12-05-performance-reliability',date:'2026-12-05',version:'2.14.0',title:'Faster, more dependable everyday training',items:[['Improvement','Open training screens with less startup work and clearer save and sync messages.'],['Improvement','More readable phone inputs, conversation drafts and unread messages.'],['New','Repeat yesterday’s meal or reuse your last recorded food portion, with grams still available.']]},
  {id:'2026-12-05-mobile-review',date:'2026-12-05',version:'2.13.5',title:'More readable workout history and reliable messages',items:[['Fix','Recovered workout summaries display their recorded totals and readable exercise names.'],['Improvement','If Messages encounters an error, retry that screen without reloading the rest of WorkSet.']]},
  {id:'2026-12-05-portions-messages',date:'2026-12-05',version:'2.13.5',title:'Easier food logging and messages',items:[['Improvement','Choose verified household servings, ounces, pounds or grams, with nutrition recalculated for your portion.'],['Improvement','Keep conversations separate and avoid update notices interrupting messages.']]},
  {id:'2026-12-05-finish-save',date:'2026-12-05',version:'2.13.5',title:'Keep every finished workout easy to find',items:[['Improvement','Finish saves a completed workout before showing the summary. Workouts waiting to sync appear in History with a clear status.'],['Improvement','Open the saved workout directly from its summary or retry synchronization if needed.']]},
  {id:'2026-12-05-ios-install',date:'2026-12-05',version:'2.13.5',title:'Easier home-screen installation',items:[['Improvement','Clear iPhone and iPad installation steps in Settings & Account → App & Data and Help & Tips.'],['Improvement','Other supported browsers can show the install prompt or manual installation instructions.']]},
  {id:'2026-12-05-me-flow',date:'2026-12-05',version:'2.13.5',title:'Find your personal tools faster',items:[['Improvement','Me groups training and account tools. Open your 1RM calculator or baseline tests directly from Training & Goals.'],['Improvement','Settings groups preferences, account data, app updates and support.']]},
  {id:'2026-12-04-welcome-tour',date:'2026-12-04',version:'2.13.5',title:'Find your way around WorkSet',items:[
    ['New','New members can take a short welcome tour of the five main tabs. Skip it or replay it whenever you like.'],
    ['New','Open Me → Help & Tips for quick answers about workouts, programs, teams, nutrition and offline training.']
  ]},
  {id:'2026-12-04-my-team',date:'2026-12-04',version:'2.13.5',title:'Train together, even on different schedules',items:[
    ['New','Together → My Team lets you join a private program group with friends and follow their shared workout progress.'],
    ['New','Choose to share your current week, day, next workout and completion progress with teammates.'],
    ['Improvement','Find live workouts, team progress and Community achievements in separate sections.']
  ]},
  {id:'2026-12-04-weight-basis',date:'2026-12-04',version:'2.13.5',title:'Know how your program calculates weights',items:[
    ['Improvement','Program cards and previews tell you whether working weights are based on a training max or your full 1RM.'],
    ['Improvement','See clear guidance on entering your full actual or estimated 1RM in Me.']
  ]},
  {id:'2026-12-02-layout',date:'2026-12-02',version:'2.13.4',title:'Cleaner, easier-to-read screens',items:[
    ['Improvement','More consistent spacing, easier-to-tap buttons and strength charts that fit smaller screens.'],
    ['Improvement','Saved 1RM history focuses on actual changes.'],
    ['Fix','Recent shared workouts show readable program names.']
  ]},
  {id:'2026-12-02-native-steps',date:'2026-12-02',version:'2.13.3',title:'Android steps and outdoor routes',items:[
    ['Improvement','Supported Android phones can count steps during walks and runs when Physical activity permission is granted.'],
    ['Improvement','Interrupted GPS routes show gaps rather than estimated missing distance.']
  ]},
  {id:'2026-12-01-cardio-completion-time',date:'2026-12-01',version:'2.13.2',title:'More accurate activity time',items:[
    ['Fix','Walking, running and cycling summaries show the completed activity duration, including time spent with the screen locked.']
  ]},
  {id:'2026-11-29-offline-recovery-2131',date:'2026-11-29',version:'2.13.1',title:'More dependable offline saves',items:[
    ['Improvement','Saved meals, water and workout entries are more reliable when reopening the app or switching connections.'],
    ['Improvement','Use Retry in the sync status bar if a saved change needs help uploading.']
  ]},
  {id:'2026-11-29-reliability',date:'2026-11-29',title:'Better food search and Together',items:[
    ['Improvement','Verified restaurant foods are easier to find, and serving sizes are clearer.'],
    ['Improvement','Clearer confirmations when leaving or deleting a team.']
  ]},
  {id:'2026-11-29-signed-android',date:'2026-11-29',title:'Android updates and progress photos',items:[
    ['New','Download Android updates from Settings & Account without uninstalling WorkSet.'],
    ['Improvement','Android Back asks before exiting the app from Today.'],
    ['Improvement','View your private progress photos at full size in Progress → Body & Photos.'],
    ['Improvement','Password-protected backups are available.']
  ]},
  {id:'2026-11-28-program-author',date:'2026-11-28',title:'Credit your program creator',items:[
    ['New','Enter an author when uploading a spreadsheet program. The credit stays with shared copies.']
  ]},
  {id:'2026-11-28-summary-back',date:'2026-11-28',title:'Easier workout navigation',items:[
    ['Fix','Back from a completed workout returns you to the screen where you opened it.']
  ]},
  {id:'2026-11-28-summary-first',date:'2026-11-28',title:'Review your workouts at a glance',items:[
    ['Improvement','Open completed workouts to see a summary first, with expandable exercises and sets. Edit only when needed.'],
    ['Improvement','Clearer correction fields and more accurate personal-record announcements.']
  ]},
  {id:'2026-11-28-finish-review',date:'2026-11-28',title:'A better finish to every workout',items:[
    ['New','Review results immediately after finishing strength, cardio or mobility workouts.'],
    ['Improvement','See completed exercises, sets, volume, activity details and notes before returning to Today.']
  ]},
  {id:'2026-11-28-review',date:'2026-11-28',title:'Review and correct workouts',items:[
    ['New','Correct exercise names, weights, repetitions and skipped sets, or add a missed set.'],
    ['New','Pin up to two quick actions in Me.']
  ]},
  {id:'2026-11-28-journal',date:'2026-11-28',title:'See what’s new',items:[
    ['New','Read about new features and improvements in Me → Settings & Account → What’s New.']
  ]},
  {id:'2026-11-28-navigation',date:'2026-11-28',title:'Workout totals and easier navigation',items:[
    ['Improvement','Five main destinations: Today, Together, Plan, Board and Me. Notifications and messages are in the header.'],
    ['Improvement','Easier access to workout history, saved totals and strength settings.']
  ]},
  {id:'2026-11-28-training',date:'2026-11-28',title:'Flexible workouts and private messages',items:[
    ['New','Finish exercises early, remove sets and log drop sets.'],
    ['New','Manage exercise names and find related workout history.'],
    ['New','Send private messages and group invitations.']
  ]},
  {id:'2026-11-27-programs',date:'2026-11-27',title:'Programs and training together',items:[
    ['New','Import spreadsheet programs and track the 5/3/1 Original Challenge.'],
    ['New','Private program groups and shared workout summaries.'],
    ['Fix','Keep your active exercise and set when the screen locks or the app reloads.']
  ]},
  {id:'2026-11-25-nutrition',date:'2026-11-25',version:'2.8.0–2.12.0',title:'Food, water and mobile logging',items:[
    ['New','Food diary, hydration tracking and calorie or macro goals.'],
    ['Improvement','Better food search, serving sizes and mobile logging.']
  ]},
  {id:'2026-11-22-23',date:'2026-11-22–23',version:'2.7.8–2.7.16',title:'Records, timers and cardio',items:[
    ['Improvement','More accurate strength records, workout timers and measurement inputs.'],
    ['Fix','Resume overnight cardio and keep manually entered time and distance.']
  ]},
  {id:'2026-11-18-20',date:'2026-11-18–20',version:'2.7.3–2.7.7',title:'Workout recovery and cadence',items:[
    ['Improvement','More reliable backup, workout recovery and GPS tracking.'],
    ['New','Optional audio and visual cadence beats for training.']
  ]}
]
