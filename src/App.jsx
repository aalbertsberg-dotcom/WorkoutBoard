import {profilePublicName,socialDisplayName,secondaryPublicHandle} from './publicIdentity.js'
import {readFriendIdentities,friendIdentity} from './friendIdentities.js'
import {communityDiagnosticMessage,communityCompletionConsent} from './communityWorkoutShare.js'
import UsernameFriendPanel from './UsernameFriendPanel.jsx'
import {useInitialUsername} from './useInitialUsername.js'
import {clearLocalAccess,revokeRemoteAccess} from './localAccountAccess.js'
import PrivacyPolicyLink from './PrivacyPolicyLink.jsx'
import {erasedOnDevice} from './deviceErasure.js'
import {useAccountAccess,deletionPreviewEnabled} from './useAccountAccess.js'
import {useAdminAccess} from './useAdminAccess.js'
import AccountAccessScreen from './AccountAccessScreen.jsx'
import {createVisiblePoll,createRefreshGuard} from './visiblePoll.js'
import {readStartupBatch,confirmedReadRows} from './startupDeadline.js'
import {togetherReadFailure} from './togetherAvailability.js'
import {setRecoveryOwner} from './localRecovery.js'
import ExerciseFeedback from './ExerciseFeedback.jsx'
import {exerciseAccent,withoutExerciseFeedback} from './exerciseFeedback.js'
import SmartProgramBuilder from './SmartProgramBuilder.jsx'
import FreeWorkoutHub from './FreeWorkoutHub.jsx'
import GuestEmailBanner,{rememberGuest} from './GuestEmailBanner.jsx'
import {guestOnboardingEnabled,isGuestAccount,signupNextStep} from './guestOnboarding.js'
const guestEntryEnabled=guestOnboardingEnabled(import.meta.env.VITE_WORKSET_GUEST_ONBOARDING)
import {dailyWorkout,standaloneLibraryWorkout} from './whiteboardWorkouts.js'
import {standaloneReviewedWod,validateWod} from './reviewedWod.js'
import {standaloneSmartWorkout,likelyEmailTypo} from './smartProgramBuilder.js'
import { DialogPortal,OverlayPortal,confirmWorkset,noticeWorkset } from './worksetDialogs'
import {WelcomeTourController} from './WelcomeTour.jsx'
import {signupTourMetadata} from './welcomeTourRules.js'
import ProgramGroups from './ProgramGroups.jsx'
import {useTeamProgressPublisher} from './useTeamProgressPublisher.js'
import InboxBell from './InboxBell.jsx'
import MemberProfileSheet from './MemberProfileSheet.jsx'
import {attemptWorksetInviteEmail} from './inviteDelivery.js'
import LiveSessionRecaps from './LiveSessionRecaps.jsx'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {syncPresentation} from './syncPresentation.js'
import WorkoutConflictRecovery from './WorkoutConflictRecovery.jsx'
import {TodayNutritionSummary,WeeklyWorkoutSummary} from './TodayDashboard.jsx'
import {writeMessageDrafts} from './messagePresentation.js'
import {recordDiagnostic} from './diagnostics.js'
import { supabase } from './supabase'
import {screenCompromisedPassword} from './passwordExposure.js'
import { PlatformProgress, PlanPage, AdminPanel, FeedbackPanel } from './platform'
import { PlannedWorkoutRunner, ExerciseHistoryStrip, InstallAppButton, ExportDataButton, SharedTimer } from './productFeatures'
import { TrainingTimer } from './trainingTools'
import { WorkoutCoach, MetconTracker, AccountSecurityPanel, BackupRestorePanel, WorkoutSettingsPanel } from './advancedFeatures'
import { archiveProgramById, makePlannedFromArchive } from './archivePrograms'
import {importedProgramFromLibrary,makePlannedFromImported} from './importedPrograms.js'
import {ORIGINAL_CHALLENGE_ID,originalChallengeStartingMaxes} from './originalChallengeCycle.js'
import {classic531TrainingMaxOffset} from './classic531Cycles.js'
import { saveOfflineSession, readOfflineSession, clearOfflineSession, writeOfflineState, readOfflineState, getPendingOfflineCount, getPendingOfflineSummary, syncOfflineQueue, hydrateOfflineQueue, offlineUuid, upsertOfflineFirst, isOfflineError, reconcileCachedWorkouts, capturePendingWorkoutReads, mergePendingWorkoutReads, setOfflineSyncOwner, queueUpserts, readOwnedRecoveryQueue, pendingUpsertsForTable } from './offline'
import { RouteMap, formatPace, formatOutdoorDuration } from './outdoorTracking'
import CompletionReviewDetails from './CompletionReviewDetails.jsx'
import WorkoutExport from './WorkoutExport.jsx'
import {WorkoutFeeling,GuidanceProgress} from './TrainingGuidance.jsx'
import ExerciseHelp from './ExerciseHelp.jsx'
import {completionCounts} from './completionReview.js'
import MobilitySession from './mobilitySession'
import { outdoorDistancePresentation } from './trackingRules'
import { completedWorkoutSummary } from './workoutHistoryUtils'
import {createQueuedPatchSaver} from './reliableSaves.js'
import {diaryBaseRevision,sameReviewedDiaryRow} from './offlineDiaryRevision.js'
import {classicBase,classicDraft,classicDraftEnvelope} from './classicDraftRevision.js'
import { Capacitor } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'
import { androidBackAction } from './androidNavigation'
import { navigationTransition,clearNavigationMirror } from './navigationHistory'
import {importRouteFor,importNavigationState} from './importNavigation.js'
import { emailRedirectUrl } from './nativeAuth'
import {validFriendEmail,friendInviteMailto} from './inviteLinks'
import { getActiveWorkoutId,setActiveWorkoutId,clearActiveWorkoutId,cancelledWorkoutIds,getWorkoutCancellationBarrier,rememberWorkoutCancellation,isOpenWorkout,selectWorkoutToRestore,isOvernightCardioToResume } from './workoutLifecycle'
import './androidDownload.css'

// Update both crash recovery and the offline replay guard synchronously with auth.
const setWorksetAccountOwner=userId=>{setOfflineSyncOwner(userId);setRecoveryOwner(userId)}

const MePage=lazy(()=>import('./MePage.jsx'))
const NutritionPage=lazy(()=>import('./NutritionPage.jsx'))
const WorkoutHistory=lazy(()=>import('./workoutHistory.jsx'))
const WhiteboardPage=lazy(()=>import('./whiteboard.jsx').then(module=>({default:module.WhiteboardPage})))
const PastedWorkoutEditor=lazy(()=>import('./WhiteboardWorkoutStudio.jsx'))
const WORKSET_BUILD_ID = __WORKSET_BUILD_ID__

const previousLocalDateKey=()=>{const day=new Date();day.setDate(day.getDate()-1);return localDateKey(day)}
const localDateKey=(value=new Date())=>{
  const d=value instanceof Date ? value : new Date(value)
  if(Number.isNaN(d.getTime()))return ''
  const y=d.getFullYear()
  const m=String(d.getMonth()+1).padStart(2,'0')
  const day=String(d.getDate()).padStart(2,'0')
  return `${y}-${m}-${day}`
}

const lifts = ['Squat', 'Bench', 'Deadlift', 'Press']
const repeatSets = (count, pct, reps, pctLabel) =>
  Array.from({ length: count }, () => ({ pct, reps, pctLabel: pctLabel || (pct != null ? pct + '%' : '') }))

const dayNames = { Squat:'Mon', Bench:'Tue', Deadlift:'Thu', Press:'Fri' }

const programs = {
  'andy-hybrid-12': {
    name:'12 Week Hybrid',
    shortName:'12W Hybrid',
    dbName:'12 Week Andy Hybrid',
    weeksCount:12,
    basis:'tm',
    description:'Strength-first 5/3/1-style training, assistance, and conditioning. Best all-around starting point.',
    phases:{
      1:'Leader 1',2:'Leader 1',3:'Leader 1',4:'Leader 2',5:'Leader 2',6:'Leader 2',
      7:'Deload',8:'Anchor',9:'Anchor',10:'Anchor',11:'TM Test',12:'Deload / Rebase'
    },
    main:{
      1:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:5}],
      2:[{pct:70,reps:5},{pct:80,reps:5},{pct:90,reps:5}],
      3:[{pct:75,reps:5},{pct:85,reps:5},{pct:95,reps:5}],
      4:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:5}],
      5:[{pct:70,reps:5},{pct:80,reps:5},{pct:90,reps:5}],
      6:[{pct:75,reps:5},{pct:85,reps:5},{pct:95,reps:5}],
      7:[{pct:40,reps:5},{pct:50,reps:5},{pct:60,reps:5}],
      8:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:'5+'}],
      9:[{pct:70,reps:3},{pct:80,reps:3},{pct:90,reps:'3+'}],
      10:[{pct:75,reps:5},{pct:85,reps:3},{pct:95,reps:'1+'}],
      11:[{pct:70,reps:5},{pct:80,reps:5},{pct:90,reps:3}],
      12:[{pct:40,reps:5},{pct:50,reps:5},{pct:60,reps:5}],
    },
    secondary:{
      1:{label:'BACKOFF',title:'FSL 5x5 @ 65%',pct:65},
      2:{label:'BACKOFF',title:'FSL 5x5 @ 70%',pct:70},
      3:{label:'BACKOFF',title:'FSL 5x5 @ 75%',pct:75},
      4:{label:'BACKOFF',title:'BBB 5x10 @ 50%',pct:50},
      5:{label:'BACKOFF',title:'BBB 5x10 @ 55%',pct:55},
      6:{label:'BACKOFF',title:'BBB 5x10 @ 60%',pct:60},
      7:{label:'BACKOFF',title:'2x5 @ 50%',pct:50},
      8:{label:'BACKOFF',title:'FSL 3x5',pct:65},
      9:{label:'BACKOFF',title:'FSL 3x5',pct:70},
      10:{label:'BACKOFF',title:'FSL 3x5',pct:75},
      11:{label:'TM TEST',title:'100% TM x 3-5',pct:100},
      12:{label:'BACKOFF',title:'2x5 @ 50%',pct:50},
    },
    assistance:{
      Squat:['DB Split Squat','Row','Leg Raises'],
      Bench:['Incline DB / Dips','Pullups','Triceps'],
      Deadlift:['RDL / Back Raise','Row','Abs'],
      Press:['DB Press','Pullups','Curls / Face Pulls'],
    },
    conditioning:(week,lift) => {
      if (week <= 3) return 'Easy only'
      if (week <= 6) return lift === 'Press' ? '1 short moderate session' : 'None'
      if (week === 7) return 'None'
      if (week <= 10) return lift === 'Press' ? '1 hard + 1 easy' : 'None'
      if (week === 11) return 'Easy only'
      return 'Optional performance test'
    }
  },

  'powerbuilding-8': {
    name:'8 Week Powerbuilding',
    shortName:'8W Powerbuilding',
    dbName:'8 Week Powerbuilding',
    weeksCount:8,
    basis:'e1rm',
    description:'More muscle-building volume while keeping squat, bench, deadlift, and press moving.',
    phases:{1:'Volume',2:'Volume',3:'Volume',4:'Deload',5:'Strength',6:'Strength',7:'Strength',8:'Performance'},
    main:{
      1:repeatSets(4,70,6),
      2:repeatSets(4,72.5,6),
      3:repeatSets(4,75,6),
      4:repeatSets(3,60,5),
      5:repeatSets(5,75,5),
      6:repeatSets(5,80,4),
      7:repeatSets(6,82.5,3,'82.5–85%'),
      8:[{pct:null,reps:'3-5',pctLabel:'Top set @ RPE 8'}, ...repeatSets(2,70,5)],
    },
    assistance:{
      Squat:['RDL 3x8','Bulgarian Split Squat 3x10','Calf 3x15','Abs 3x12'],
      Bench:['Row 4x8','Strict Press 3x8','Pullups 4 sets','Triceps 3x12'],
      Deadlift:['Front Squat 3x8','Ham Curl 3x12','Reverse Lunge 3x10/leg','Carry 4x40 yd'],
      Press:['Incline DB 4x10','Pulldown 3x12','Chest-Supported Row 3x12','Lateral Raise 3x15','Curl + Pushdown 3x12'],
    },
    conditioning:(week,lift) => {
      if (lift === 'Squat') return 'Easy carry/sled 10 min'
      if (lift === 'Deadlift') return '20-30 min Zone 2 optional'
      if (lift === 'Press') return '8-12 min short metcon optional'
      return 'None'
    }
  },

  'strength-power-6': {
    name:'6 Week Strength + Power',
    shortName:'6W Strength + Power',
    dbName:'6 Week Strength-Power',
    weeksCount:6,
    basis:'e1rm',
    description:'Heavy strength with speed work, jumps, cleans, and short conditioning.',
    phases:{1:'Base',2:'Build',3:'Build',4:'Deload',5:'Heavy',6:'Peak'},
    main:{
      1:repeatSets(5,70,5),
      2:repeatSets(5,75,4),
      3:repeatSets(6,80,3),
      4:repeatSets(3,60,5),
      5:repeatSets(5,82.5,3,'82.5–85%'),
      6:[{pct:null,reps:3,pctLabel:'Top triple @ RPE 8'}, ...repeatSets(3,80,3)],
    },
    secondaryByLift:{
      Squat:{label:'POWER / SPEED',title:'Bench speed 6x2 @ 55-60% + Box Jump 3x3'},
      Bench:{label:'POWER / SPEED',title:'Push Press 5x3 @ RPE 6-7'},
      Deadlift:{label:'POWER / SPEED',title:'Squat speed 6x2 @ 55-60%'},
      Press:{label:'POWER / SPEED',title:'Power Clean 5x2 @ RPE 6-7'},
    },
    assistance:{
      Squat:['Split Squat 3x8','Abs 3x12'],
      Bench:['Row 4x8','Pullups 4 sets','Triceps 3x10'],
      Deadlift:['RDL 3x8','Ham Curl 3x12','Carry 4x40 yd'],
      Press:['Incline DB 3x10','Row 3x10','Curls 3x12'],
    },
    conditioning:(week,lift) => {
      if (lift === 'Squat') return 'Easy 10-15 min'
      if (lift === 'Press') return 'Short row/sled 8-10 min'
      return 'None'
    }
  },

  'andy-531-original-6': {
    name:'Original 5/3/1 + Jokers',
    shortName:'5/3/1 + Jokers',
    dbName:'Andy Original 5/3/1 + Jokers',
    weeksCount:6,
    basis:'tm',
    description:'From Andy_531 Spreadsheet.xlsx in your archive: three FSL weeks followed by three Joker-set weeks.',
    phases:{1:'FSL',2:'FSL',3:'FSL',4:'Jokers',5:'Jokers',6:'Jokers'},
    main:{
      1:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:'5+'}],
      2:[{pct:70,reps:3},{pct:80,reps:3},{pct:90,reps:'3+'}],
      3:[{pct:75,reps:5},{pct:85,reps:3},{pct:95,reps:'1+'}],
      4:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:'5+'}],
      5:[{pct:70,reps:3},{pct:80,reps:3},{pct:90,reps:'3+'}],
      6:[{pct:75,reps:5},{pct:85,reps:3},{pct:95,reps:'1+'}],
    },
    secondary:{
      1:{label:'FSL',title:'First Set Last 5x5',pct:65},
      2:{label:'FSL',title:'First Set Last 5x5',pct:70},
      3:{label:'FSL',title:'First Set Last 5x5',pct:75},
      4:{label:'BACKOFF',title:'First-set backoff 1x5',pct:65},
      5:{label:'BACKOFF',title:'First-set backoff 1x5',pct:70},
      6:{label:'BACKOFF',title:'First-set backoff 1x5',pct:75},
    },
    assistance:{
      Squat:['Leg / core assistance'],
      Bench:['Pull / triceps assistance'],
      Deadlift:['Back / core assistance'],
      Press:['Pull / arms assistance'],
    },
    conditioning:() => 'Optional / easy'
  },

  'new-531-leader-anchor-11': {
    name:'New 5/3/1 Leader + Anchor',
    shortName:'New 5/3/1',
    dbName:'New 5/3/1 Leader + Anchor',
    weeksCount:11,
    basis:'tm',
    description:'From NEW 531 PROGRAM.docx: two leader cycles, 7th-week deload, one anchor cycle, then a training-max test.',
    phases:{1:'Leader 1',2:'Leader 1',3:'Leader 1',4:'Leader 2',5:'Leader 2',6:'Leader 2',7:'7th Week Deload',8:'Anchor',9:'Anchor',10:'Anchor',11:'TM Test'},
    main:{
      1:[{pct:70,reps:3},{pct:80,reps:3},{pct:90,reps:3}],
      2:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:'5+'}],
      3:[{pct:75,reps:5},{pct:85,reps:3},{pct:95,reps:1}],
      4:[{pct:70,reps:3},{pct:80,reps:3},{pct:90,reps:3}],
      5:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:'5+'}],
      6:[{pct:75,reps:5},{pct:85,reps:3},{pct:95,reps:1}],
      7:[{pct:70,reps:5},{pct:80,reps:3},{pct:100,reps:1}],
      8:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:'5+'}],
      9:[{pct:70,reps:3},{pct:80,reps:3},{pct:90,reps:'3+'}],
      10:[{pct:75,reps:5},{pct:85,reps:3},{pct:95,reps:'1+'}],
      11:[{pct:70,reps:5},{pct:80,reps:5},{pct:90,reps:5},{pct:100,reps:'3-5'}],
    },
    secondary:{
      1:{label:'FSL',title:'FSL 5x5 @ 70%',pct:70},
      2:{label:'FSL',title:'FSL 5x5 @ 65%',pct:65},
      3:{label:'FSL',title:'FSL 5x5 @ 75%',pct:75},
      4:{label:'FSL',title:'FSL 5x5 @ 70%',pct:70},
      5:{label:'FSL',title:'FSL 5x5 @ 65%',pct:65},
      6:{label:'FSL',title:'FSL 5x5 @ 75%',pct:75},
      7:{label:'DELOAD',title:'Light assistance only',pct:null},
      8:{label:'WIDOWMAKER',title:'1x20 @ 65%',pct:65},
      9:{label:'WIDOWMAKER',title:'1x20 @ 70%',pct:70},
      10:{label:'WIDOWMAKER',title:'1x20 @ 75%',pct:75},
      11:{label:'TM TEST',title:'Fast, strong 3-5 reps at TM',pct:100},
    },
    assistance:{
      Squat:['Push 50-100 reps','Pull 50-100 reps','Single-leg / core 50-100 reps'],
      Bench:['Push 50-100 reps','Pull 50-100 reps','Single-leg / core 50-100 reps'],
      Deadlift:['Push 50-100 reps','Pull 50-100 reps','Single-leg / core 50-100 reps'],
      Press:['Push 50-100 reps','Pull 50-100 reps','Single-leg / core 50-100 reps'],
    },
    conditioning:(week) => week >= 8 && week <= 10 ? 'More hard conditioning allowed' : 'Easy / light conditioning'
  },

  'andy-bbb-jokers-11': {
    name:'5/3/1 BBB + Jokers',
    shortName:'BBB + Jokers',
    dbName:'Andy BBB + Jokers Archive',
    weeksCount:11,
    basis:'tm',
    description:'From ANDY 531-Boring But Big-Jokers.xlsx: two BBB leader cycles, deload, Joker/FSL anchor, and max test.',
    phases:{1:'BBB Leader 1',2:'BBB Leader 1',3:'BBB Leader 1',4:'BBB Leader 2',5:'BBB Leader 2',6:'BBB Leader 2',7:'7th Week Deload',8:'Joker Anchor',9:'Joker Anchor',10:'Joker Anchor',11:'Max Test'},
    main:{
      1:[{pct:70,reps:5},{pct:80,reps:5},{pct:90,reps:5}],
      2:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:5}],
      3:[{pct:75,reps:5},{pct:85,reps:5},{pct:95,reps:5}],
      4:[{pct:70,reps:5},{pct:80,reps:5},{pct:90,reps:5}],
      5:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:5}],
      6:[{pct:75,reps:5},{pct:85,reps:5},{pct:95,reps:5}],
      7:[{pct:50,reps:5},{pct:60,reps:5},{pct:70,reps:5},{pct:80,reps:3},{pct:90,reps:1},{pct:100,reps:1}],
      8:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:5}],
      9:[{pct:70,reps:5},{pct:80,reps:5},{pct:90,reps:5}],
      10:[{pct:75,reps:5},{pct:85,reps:5},{pct:95,reps:5}],
      11:[{pct:50,reps:5},{pct:60,reps:5},{pct:70,reps:5},{pct:80,reps:5},{pct:90,reps:5},{pct:100,reps:'3-5'}],
    },
    secondary:{
      1:{label:'BBB',title:'BBB 5x10 - source target',pct:null},
      2:{label:'BBB',title:'BBB 5x10 - source target',pct:null},
      3:{label:'BBB',title:'BBB 5x10 - source target',pct:null},
      4:{label:'BBB',title:'BBB 5x10 - source target',pct:null},
      5:{label:'BBB',title:'BBB 5x10 - source target',pct:null},
      6:{label:'BBB',title:'BBB 5x10 - source target',pct:null},
      7:{label:'DELOAD',title:'Assistance only after main work',pct:null},
      8:{label:'JOKERS + FSL',title:'Jokers 2x2 + FSL 5x5',pct:65},
      9:{label:'JOKERS + FSL',title:'Jokers 1x2 + 1x1 + FSL 5x5',pct:70},
      10:{label:'JOKERS + FSL',title:'Joker max-effort single + FSL',pct:75},
      11:{label:'MAX TEST',title:'Training max x 3-5',pct:100},
    },
    assistance:{
      Squat:['DB Front Squat','Single-leg Bulgarian Split Squat','Leg Raises'],
      Bench:['Dumbbell Rows','Pullups','Triceps / push assistance'],
      Deadlift:['Rows / posterior chain','Pullups','Core'],
      Press:['Rows / pullups','Arms','Core'],
    },
    conditioning:(week) => week === 7 || week === 11 ? 'Light / easy' : 'Easy conditioning'
  },

  'reset-4': {
    name:'4 Week Reset',
    shortName:'4W Reset',
    dbName:'4 Week Reset',
    weeksCount:4,
    basis:'tm',
    description:'Simple restart/rebuild when current strength is uncertain or you want an easier re-entry.',
    phases:{1:'Reset',2:'Build',3:'Build',4:'Deload'},
    main:{
      1:[{pct:65,reps:5},{pct:75,reps:5},{pct:85,reps:5}],
      2:[{pct:70,reps:3},{pct:80,reps:3},{pct:90,reps:3}],
      3:[{pct:75,reps:5},{pct:85,reps:3},{pct:95,reps:'1-3'}],
      4:[{pct:50,reps:5},{pct:60,reps:5},{pct:70,reps:5}],
    },
    secondary:{
      1:{label:'BACKOFF',title:'FSL 3x5 @ 65%',pct:65},
      2:{label:'BACKOFF',title:'FSL 3x5 @ 70%',pct:70},
      3:{label:'BACKOFF',title:'FSL 3x5 @ 75%',pct:75},
      4:{label:'BACKOFF',title:'2x5 @ 50%',pct:50},
    },
    rules:{1:'Cap RPE 7',2:'Cap RPE 8',3:'Cap RPE 8',4:'Deload'},
    assistance:{
      Squat:['DB Split Squat 3x8/leg','DB Row 4x10','Leg Raise 3x10'],
      Bench:['Incline DB Press 3x10','Pullups 4 sets','Triceps 3x12'],
      Deadlift:['RDL 3x8','Chest-Supported Row 3x10','Farmer Carry 4x40 yd'],
      Press:['DB Shoulder Press 3x10','Pullups 4 sets','Curls 3x12'],
    },
    conditioning:(week,lift) => {
      if (lift === 'Squat') return '10-15 min easy sled/carry or incline walk'
      if (lift === 'Press') return '8-12 min easy-moderate row/KB circuit'
      return 'None'
    }
  }
}

const programRestRules = {
  'andy-hybrid-12': {
    main:180,
    secondary:(week,secondary)=>{
      const title=String(secondary?.title||'')
      if(/BBB/i.test(title)) return 90
      if(/TM TEST|100%|test/i.test(title)) return 240
      return 120
    },
    assistance:75,
    conditioning:60,
  },
  'andy-531-original-6': {
    main:180,
    secondary:(week,secondary)=>/JOKER/i.test(String(secondary?.title||''))?180:120,
    assistance:(name)=>/Joker/i.test(name)?180:75,
    conditioning:60,
  },
  'new-531-leader-anchor-11': {
    main:(week)=>week===11?240:180,
    secondary:(week,secondary)=>{
      const title=String(secondary?.title||'')
      if(/TM TEST|training max/i.test(title)) return 240
      if(/WIDOWMAKER|1x20/i.test(title)) return 180
      if(/DELOAD|light/i.test(title)) return 60
      return 120
    },
    assistance:75,
    conditioning:60,
  },
  'andy-bbb-jokers-11': {
    main:(week)=>week===11?240:180,
    secondary:(week,secondary)=>{
      const title=String(secondary?.title||'')
      if(/BBB/i.test(title)) return 90
      if(/JOKER|max-effort|MAX TEST|Training max/i.test(title)) return 180
      if(/DELOAD|Assistance only/i.test(title)) return 60
      return 120
    },
    assistance:75,
    conditioning:60,
  },
  'powerbuilding-8': {
    main:(week)=>week===8?180:(week>=5?180:150),
    secondary:120,
    assistance:(name)=>/RDL|Front Squat|Strict Press|Incline DB|Bulgarian/i.test(name)?120:75,
    conditioning:60,
  },
  'strength-power-6': {
    main:(week)=>week===6?180:150,
    secondary:120,
    assistance:(name)=>/RDL|Incline DB|Row/i.test(name)?90:75,
    conditioning:60,
  },
  'reset-4': {
    main:(week)=>week===4?90:150,
    secondary:90,
    assistance:75,
    conditioning:60,
  },
}

function resolveRestValue(value,week,secondary,name) {
  return typeof value === 'function' ? value(week,secondary,name) : Number(value || 0)
}

function getProgramRest(programId,week,lift,secondary) {
  const rule=programRestRules[programId] || programRestRules['reset-4']
  return {
    main:resolveRestValue(rule.main,week,secondary,lift) || 150,
    secondary:resolveRestValue(rule.secondary,week,secondary,lift) || 90,
    assistance:(name)=>resolveRestValue(rule.assistance,week,secondary,name) || 75,
    conditioning:resolveRestValue(rule.conditioning,week,secondary,lift) || 60,
  }
}

const programOrder = ['andy-hybrid-12','andy-531-original-6','new-531-leader-anchor-11','andy-bbb-jokers-11','powerbuilding-8','strength-power-6','reset-4']
const dbNameToProgram = Object.fromEntries(Object.entries(programs).map(([id,p]) => [p.dbName,id]))
const defaultOneRms = { Squat:'', Bench:'', Deadlift:'', Press:'' }
const round5 = n => Math.round(n / 5) * 5
const appUrl = () => emailRedirectUrl({
  native:Capacitor.isNativePlatform(),
  publicWebUrl:import.meta.env.VITE_PUBLIC_APP_URL,
  baseUrl:import.meta.env.BASE_URL,
  origin:window.location.origin,
})

function targetWeight(oneRm, pct, basis, tmOffset=0) {
  if (!oneRm || pct == null) return null
  const base = basis === 'e1rm' ? oneRm : oneRm * 0.85 + Number(tmOffset||0)
  return round5(base * pct / 100)
}

function getProgramWeek(programId, week, lift) {
  const program = programs[programId] || programs['andy-hybrid-12']
  const secondary=program.secondary?.[week] || program.secondaryByLift?.[lift] || null
  const jokers=programId==='andy-531-original-6' && week>=4 && week<=6
    ? [{label:'Joker 1'},{label:'Joker 2'}]
    : []
  return {
    programId,
    phase:program.phases[week],
    main:program.main[week] || [],
    secondary,
    jokers,
    assistance:program.assistance[lift] || [],
    conditioning:program.conditioning(week,lift),
    rule:program.rules?.[week] || '',
    rest:getProgramRest(programId,week,lift,secondary),
  }
}

const classicLiftExerciseNames = {
  Squat:'Back Squat',
  Bench:'Bench Press',
  Deadlift:'Deadlift',
  Press:'Overhead Press',
}

function classicSetProgressFromPrescription(text) {
  const value=String(text||'').trim()
  const multi=value.match(/(\d+)\s*[x×]\s*(\d+)(?:\s*[-–]\s*(\d+))?([^,;]*)/i)
  if(multi){
    const sets=Math.max(1,Number(multi[1])||1)
    const reps=Math.max(1,Number(multi[2])||1)
    const upper=Number(multi[3]||0)
    const suffix=String(multi[4]||'').trim().replace(/^\s+/,'')
    const repLabel=upper ? reps+'-'+upper+(suffix?' '+suffix:'') : reps+(suffix?' '+suffix:'')
    return Array.from({length:sets},(_,i)=>({
      set:i+1,reps,label:repLabel,done:false,weight:'',
      editable_reps:Boolean(upper)||/amrap|max|rpe|as performed/i.test(value),
    }))
  }

  const setsOnly=value.match(/(\d+)\s*sets?/i)
  if(setsOnly){
    const sets=Math.max(1,Number(setsOnly[1])||1)
    return Array.from({length:sets},(_,i)=>({
      set:i+1,reps:null,label:'As performed',done:false,weight:'',editable_reps:true,
    }))
  }

  const repRange=value.match(/(\d+)\s*[-–]\s*(\d+)\s*reps?/i)
  if(repRange){
    return [{
      set:1,reps:Number(repRange[1]),label:repRange[1]+'-'+repRange[2]+' reps',
      done:false,weight:'',editable_reps:true,
    }]
  }

  const xRange=value.match(/(?:^|\s)x\s*(\d+)\s*[-–]\s*(\d+)/i)
  if(xRange){
    return [{
      set:1,reps:Number(xRange[1]),label:xRange[1]+'-'+xRange[2]+' reps',
      done:false,weight:'',editable_reps:true,
    }]
  }

  if(/single/i.test(value)){
    return [{set:1,reps:1,label:'1 rep',done:false,weight:'',editable_reps:false}]
  }

  return [{set:1,reps:null,label:'As performed',done:false,weight:'',editable_reps:true}]
}

function classicAssistanceExercise(text,restSeconds,index) {
  const value=String(text||'').trim()
  let name=value||'Assistance'
  let prescription='As performed'
  const scheme=value.match(/\b\d+\s*(?:[x×]|sets?\b)/i)
  const totalRange=value.match(/\b\d+\s*[-–]\s*\d+\s*reps?/i)
  const split=scheme||totalRange
  if(split&&split.index>0){
    name=value.slice(0,split.index).trim()
    prescription=value.slice(split.index).trim()
  }
  const setProgress=classicSetProgressFromPrescription(prescription)
  return {
    id:'assist-'+index,
    name:name||'Assistance',
    prescription,
    rest_seconds:Number(restSeconds||75),
    result:'',load:'',done:false,setProgress,
  }
}

function classicSecondaryExercises(programId,week,lift,oneRms,plan) {
  const secondary=plan.secondary
  if(!secondary?.title)return []
  const program=programs[programId]
  const mainName=classicLiftExerciseNames[lift]||lift
  const currentOneRm=Number(oneRms?.[lift]||0)
  const parts=String(secondary.title).split(/\s+\+\s+/).map(x=>x.trim()).filter(Boolean)
  const result=parts.map((part,index)=>{
    const lower=part.toLowerCase()
    let name
    if(/widowmaker/.test(lower)) name=mainName+' — Widowmaker'
    else if(/\bfsl\b|first[ -]?set/.test(lower)) name=mainName+' — FSL'
    else if(/\bbbb\b/.test(lower)) name=mainName+' — BBB'
    else if(/joker/.test(lower)) name=mainName+' — Joker'
    else if(/tm test|training max|100% tm/.test(lower)) name=mainName+' — TM Test'
    else if(/backoff|back-off/.test(lower)) name=mainName+' — Backoff'
    else {
      const movement=part.replace(/\s+\d+\s*[x×].*$/i,'').replace(/\s+@.*$/,'').trim()
      name=movement||secondary.label||'Supplemental'
    }

    const setProgress=classicSetProgressFromPrescription(part)
    const textLift=/bench/i.test(part)?'Bench'
      : /deadlift/i.test(part)?'Deadlift'
      : /squat/i.test(part)?'Squat'
      : /press/i.test(part)?'Press'
      : lift
    const explicitPct=part.match(/@\s*([0-9]+(?:\.[0-9]+)?)(?:\s*[-–]\s*([0-9]+(?:\.[0-9]+)?))?\s*%/i)
    const pct=explicitPct?Number(explicitPct[1]):secondary.pct
    const autoWeight=pct!=null && (
      Boolean(explicitPct) ||
      parts.length===1 ||
      /\bfsl\b|first[ -]?set|\bbbb\b|widowmaker|tm test|training max|100% tm|backoff|back-off/i.test(part)
    ) && !(parts.length>1&&/joker/i.test(part)&&!explicitPct)
    const sourceOneRm=Number(oneRms?.[textLift]||currentOneRm||0)
    const offset=classic531TrainingMaxOffset(programId,week,textLift)
    const prescribedWeight=autoWeight ? targetWeight(sourceOneRm,pct,program.basis,offset) : ''
    if(autoWeight)setProgress.forEach(set=>{
      set.weight=prescribedWeight||''
      set.weight_lift=textLift
      set.weight_basis=program.basis
      set.pct=pct!=null?Number(pct):null
      if(program.basis==='tm')set.tm_offset=offset
    })
    if(explicitPct?.[2]&&sourceOneRm){
      const upper=targetWeight(sourceOneRm,Number(explicitPct[2]),program.basis,offset)
      setProgress.forEach(set=>{set.target_weight_range=prescribedWeight+'-'+upper+' lb'})
    }

    return {
      id:'secondary-'+index,
      name,
      prescription:part,
      note:secondary.label||'Supplemental work',
      rest_seconds:Number(plan.rest?.secondary||120),
      result:'',load:'',done:false,setProgress,
    }
  })

  if((plan.jokers||[]).length && !result.some(item=>/joker/i.test(item.name))){
    result.unshift({
      id:'joker-sets',
      name:mainName+' — Joker Sets',
      prescription:(plan.jokers||[]).length+' sets · choose load and reps as performed',
      note:'Optional heavier work. Stop before a grinder.',
      rest_seconds:Number(plan.rest?.secondary||180),
      result:'',load:'',done:false,
      setProgress:(plan.jokers||[]).map((item,index)=>({
        set:index+1,reps:null,label:item.label||('Joker '+(index+1)),
        done:false,weight:'',editable_reps:true,
      })),
    })
  }
  return result
}

function makePlannedFromClassic(programId,week,lift,scheduledDate,oneRms,trackingProgramKey='',trackingWorkoutKey='') {
  const program=programs[programId] || programs['andy-hybrid-12']
  const plan=getProgramWeek(programId,week,lift)
  const mainName=classicLiftExerciseNames[lift]||lift
  const oneRm=Number(oneRms?.[lift]||0)
  const tmOffset=classic531TrainingMaxOffset(programId,week,lift)
  const mainSets=(plan.main||[]).map((set,index)=>{
    const repsText=String(set.reps??'')
    const reps=Math.max(1,Number.parseInt(repsText,10)||1)
    const pctText=set.pctLabel || (set.pct!=null?set.pct+'%':'RPE / manual load')
    return {
      set:index+1,
      reps,
      label:pctText+' × '+repsText,
      done:false,
      weight:set.pct!=null ? (targetWeight(oneRm,set.pct,program.basis,tmOffset)||'') : '',
      weight_lift:lift,
      weight_basis:program.basis,
      ...(program.basis==='tm'?{tm_offset:tmOffset}:{}),
      pct:set.pct!=null?Number(set.pct):null,
      editable_reps:/[+]|[-–]|rpe|amrap|max/i.test(repsText+' '+pctText),
    }
  })
  const mainPrescription=(plan.main||[]).map(set=>{
    const pctText=set.pctLabel || (set.pct!=null?set.pct+'%':'RPE / manual')
    return pctText+' × '+set.reps
  }).join(' · ')

  const exercises=[
    {
      id:'main',
      name:mainName,
      prescription:mainPrescription||'Main work',
      note:[plan.phase,plan.rule].filter(Boolean).join(' · '),
      rest_seconds:Number(plan.rest?.main||180),
      result:'',load:'',done:false,setProgress:mainSets,
      primary_lift:lift,
    },
    ...classicSecondaryExercises(programId,week,lift,oneRms,plan),
    ...(plan.assistance||[]).map((item,index)=>classicAssistanceExercise(
      item,
      typeof plan.rest?.assistance==='function' ? plan.rest.assistance(item) : plan.rest?.assistance,
      index
    )),
  ]

  const conditioning=String(plan.conditioning||'').trim()
  const hasConditioning=Boolean(conditioning&&conditioning!=='None')
  const conditioningPrescribed=Boolean(hasConditioning&&!/^optional\b/i.test(conditioning))

  return {
    scheduled_date:scheduledDate,
    title:lift+' Day',
    source_program_name:program.name,
    source_week:Number(week),
    source_day:lift,
    workout:{
      version:2,
      type:'flexible',
      classic_program_id:programId,
      tracking_program_key:trackingProgramKey||undefined,
      tracking_workout_key:trackingWorkoutKey||undefined,
      started_explicitly:true,
      source:'Workset built-in',
      phase:plan.phase||'',
      rule:plan.rule||'',
      exercises,
      conditioning_plan:hasConditioning?conditioning:'',
      conditioningEnabled:conditioningPrescribed,
      conditioning_prescribed:conditioningPrescribed,
      metcon:{name:hasConditioning?conditioning:'',format:'',activity:'',duration:'',workTime:'',restTime:'',interval:'',rounds:'',reps:'',time:'',distance:'',calories:'',scale:'Rx',intensity:'Easy'},
      sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:'',
    },
    status:'started',
  }
}

function personalizeWorkoutLoads(workout,maxes={}) {
  return {
    ...workout,
    exercises:(workout?.exercises||[]).map(item=>({
      ...item,
      setProgress:(item.setProgress||[]).map(set=>{
        const targetLift=set.weight_lift
        const pct=set.pct
        if(!targetLift||pct==null)return {...set}
        // Imported source programs may advance their training max per cycle.
        // A 5/10 lb TM offset must survive later 1RM recalculation.
        const targetOneRm=Number(maxes?.[targetLift]||0)
        const tmOffset=Number(set.tm_offset||0)
        const base=targetOneRm&&set.weight_basis==='tm'
          ? targetOneRm*.85+tmOffset : targetOneRm
        const basis=set.weight_basis==='tm'?'e1rm':(set.weight_basis||'e1rm')
        const low=targetWeight(base,Number(pct),basis)
        const high=set.pct_high!=null
          ? targetWeight(base,Number(set.pct_high),basis)
          : null
        return {
          ...set,
          weight:low||'',
          target_weight_range:high&&high!==low?low+'-'+high+' lb':set.target_weight_range||'',
        }
      })
    }))
  }
}

function makeLog(programId, week, lift, tm) {
  const program = programs[programId]
  const plan = getProgramWeek(programId,week,lift)
  const secondaryTarget = plan.secondary?.pct != null ? targetWeight(tm,plan.secondary.pct,program.basis,classic531TrainingMaxOffset(programId,week,lift)) : ''

  return {
    version:8,
    main:plan.main.map(set => ({
      ...set,
      weight:set.pct != null ? targetWeight(tm,set.pct,program.basis,classic531TrainingMaxOffset(programId,week,lift)) : '',
      actualReps:Number.parseInt(String(set.reps),10) || '',
      done:false,
    })),
    backoffWeight:secondaryTarget || '',
    backoffNote:'',
    backoffSets:prescribedSetProgress(plan.secondary?.title),
    jokerSets:(plan.jokers||[]).map((item,i)=>({...item,index:i,weight:'',reps:'',done:false})),
    assistance:plan.assistance.map(name => ({name,result:'',setProgress:prescribedSetProgress(name)})),
    conditioning:'',
    conditioningEnabled:false,
    metcon:{name:'',format:'',activity:'',duration:'',workTime:'',restTime:'',interval:'',rounds:'',reps:'',time:'',distance:'',calories:'',scale:'Rx',intensity:'Easy'},
    sleep:'',
    energy:'',
    pain:'',
    rpe:'',
    bodyweight:'',
    note:'',
    complete:false,
  }
}

function normalizeLog(saved, programId, week, lift, tm) {
  const base = makeLog(programId,week,lift,tm)
  if (!saved) return base
  return {
    ...base,
    ...saved,
    version:8,
    main:base.main.map((item,i) => ({...item,...(saved.main?.[i] || {})})),
    backoffSets:base.backoffSets.map((item,i)=>({...item,...(saved.backoffSets?.[i]||{})})),
    jokerSets:base.jokerSets.map((item,i)=>({...item,...(saved.jokerSets?.[i]||{}),label:item.label,index:i})),
    assistance:base.assistance.map(item => {
      const prior=(saved.assistance||[]).find(x=>x?.name===item.name) || {}
      return {
        ...item,
        ...prior,
        name:item.name,
        setProgress:item.setProgress.map((set,j)=>({...set,...(prior.setProgress?.[j]||{})}))
      }
    }),
  }
}

function e1rm(weight, reps) {
  const w = Number(weight || 0)
  const r = Number(reps || 0)
  if (!w || !r) return 0
  return w * (1 + r / 30)
}

const round2 = value => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100

function canonicalMainLift(name) {
  const value=String(name||'').trim().toLowerCase()
  if(/^(back\s+)?squat$/.test(value)) return 'Squat'
  if(/^(barbell\s+)?bench(\s+press)?$/.test(value)) return 'Bench'
  if(/^(conventional\s+|sumo\s+)?deadlift$/.test(value)) return 'Deadlift'
  if(/^(overhead\s+|strict\s+|military\s+)?press$/.test(value)) return 'Press'
  return null
}

function calculatedOneRmsFromWorkouts(sessions=[],legacyRows=[]) {
  const best=Object.fromEntries(lifts.map(name=>[name,null]))
  const consider=(lift,weight,reps,source='Workout')=>{
    const w=Number(weight||0),r=Number(reps||0)
    if(!lift||!w||!r||r>15)return
    const estimate=round2(e1rm(w,r))
    if(!best[lift]||estimate>best[lift].value)best[lift]={value:estimate,weight:w,reps:r,source}
  }
  for(const row of sessions||[]){
    const workout=row.workout||{}
    for(const item of workout.exercises||[]){
      const lift=canonicalMainLift(item.name)
      if(!lift)continue
      const prescriptionReps=Number(String(item.prescription||'').match(/\d+\s*[x×]\s*(\d+(?:\.\d+)?)/i)?.[1]||0)
      for(const set of item.setProgress||[]){
        if(set.done===false)continue
        const weight=Number(set.weight!==undefined&&set.weight!==''?set.weight:item.load||0)
        consider(lift,weight,Number(set.reps||prescriptionReps),row.title||item.name)
      }
    }
    const legacyLift=lifts.includes(row.primary_lift)?row.primary_lift:null
    if(legacyLift){
      for(const set of workout.main||[])consider(legacyLift,set.weight,set.actualReps||set.reps,row.title||legacyLift)
    }
  }
  for(const row of legacyRows||[]){
    if(!row.completed_at||!lifts.includes(row.lift))continue
    for(const set of row.workout?.main||[])consider(row.lift,set.weight,set.actualReps||set.reps,row.program||row.lift)
  }
  return best
}

function parseLoggedVolume(value) {
  if (!value) return 0
  const text = String(value).replace(/,/g,'').replace(/[×X]/g,'x')
  const match = text.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/i)
  if (!match) return 0
  const weight = Number(match[1])
  const reps = Number(match[2])
  const sets = match[3] ? Number(match[3]) : 1
  return weight * reps * sets
}

function secondarySetsReps(title) {
  const match = String(title || '').match(/(\d+)\s*x\s*(\d+)/i)
  return match ? {sets:Number(match[1]),reps:Number(match[2])} : null
}

function prescribedSetProgress(text) {
  const value=String(text || '')
  const rx=value.match(/(\d+)\s*[x×]\s*(\d+)/i)
  if (rx) {
    const sets=Number(rx[1]),reps=Number(rx[2])
    return Array.from({length:sets},(_,i)=>({set:i+1,reps,done:false}))
  }
  const setsOnly=value.match(/(\d+)\s*sets?/i)
  if (setsOnly) {
    const sets=Number(setsOnly[1])
    return Array.from({length:sets},(_,i)=>({set:i+1,reps:null,done:false}))
  }
  return []
}

function metricsForWorkout(workout, programId, week, lift) {
  if (!workout) return {volume:0,estimated1rm:0,bestSet:null}
  const plan = getProgramWeek(programId,week,lift)
  let volume = 0
  let estimated1rm = 0
  let bestSet = null

  ;(workout.main || []).forEach(set => {
    const weight = Number(set.weight || 0)
    const reps = Number(set.actualReps || 0)
    if (weight && reps) {
      volume += weight * reps
      const estimate = e1rm(weight,reps)
      if (estimate > estimated1rm) {
        estimated1rm = estimate
        bestSet = {weight,reps}
      }
    }
  })

  const secondaryRx = secondarySetsReps(plan.secondary?.title)
  if (secondaryRx && Number(workout.backoffWeight || 0)) {
    const tracked=Array.isArray(workout.backoffSets)&&workout.backoffSets.length
    const completedSets=tracked ? workout.backoffSets.filter(x=>x.done).length : secondaryRx.sets
    volume += Number(workout.backoffWeight) * secondaryRx.reps * completedSets
  } else {
    volume += parseLoggedVolume(workout.backoffNote)
  }

  ;(workout.jokerSets || []).forEach(set => {
    const weight=Number(set.weight||0),reps=Number(set.reps||0)
    if(weight&&reps){
      volume+=weight*reps
      const estimate=e1rm(weight,reps)
      if(estimate>estimated1rm){estimated1rm=estimate;bestSet={weight,reps}}
    }
  })

  ;(workout.assistance || []).forEach(item => {
    volume += parseLoggedVolume(item.result)
  })

  return {volume,estimated1rm,bestSet}
}

function metricsForRow(row) {
  const programId = dbNameToProgram[row.program] || 'andy-hybrid-12'
  return metricsForWorkout(row.workout,programId,row.week,row.lift)
}

function formatWeight(value) {
  return Math.round(Number(value || 0)).toLocaleString()
}

function buildProgress(history) {
  const completed = history
    .filter(row => row.completed_at)
    .sort((a,b) => new Date(a.completed_at) - new Date(b.completed_at))
    .map(row => ({...row,_metrics:metricsForRow(row)}))

  const now = Date.now()
  const withinDays = (row,days) => now - new Date(row.completed_at).getTime() <= days * 86400000
  const totalVolume = completed.reduce((sum,row) => sum + row._metrics.volume,0)
  const volume7 = completed.filter(r => withinDays(r,7)).reduce((sum,row) => sum + row._metrics.volume,0)
  const volume30 = completed.filter(r => withinDays(r,30)).reduce((sum,row) => sum + row._metrics.volume,0)

  const bodyRows = completed.filter(row => Number(row.workout?.bodyweight || 0))
  const latestBodyweight = bodyRows.at(-1)?.workout?.bodyweight || null

  const strength = {}
  lifts.forEach(lift => {
    const rows = completed.filter(row => row.lift === lift && row._metrics.estimated1rm > 0)
    if (!rows.length) {
      strength[lift] = null
      return
    }
    const first = rows[0]._metrics.estimated1rm
    const latest = rows.at(-1)._metrics.estimated1rm
    const best = Math.max(...rows.map(row => row._metrics.estimated1rm))
    const bestRow = rows.find(row => row._metrics.estimated1rm === best)
    strength[lift] = {
      first,
      latest,
      best,
      delta:latest-first,
      bestSet:bestRow?._metrics.bestSet || null,
    }
  })

  const weekly = Array.from({length:8},(_,i) => {
    const end = now - (7-i) * 7 * 86400000
    const start = end - 7 * 86400000
    const volume = completed
      .filter(row => {
        const t = new Date(row.completed_at).getTime()
        return t > start && t <= end
      })
      .reduce((sum,row) => sum + row._metrics.volume,0)
    return {label:i === 7 ? 'This week' : (7-i) + 'w ago',volume}
  })

  return {
    completed,
    totalVolume,
    volume7,
    volume30,
    latestBodyweight,
    strength,
    weekly,
  }
}

function randomJoinCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i=0;i<6;i++) code += chars[Math.floor(Math.random()*chars.length)]
  return code
}

function movementAlternativesFor(name) {
  const value=String(name||'').toLowerCase()
  if(value==='squat' || /\bsquat\b/.test(value)) return ['Front Squat','Safety-Bar Squat','Goblet Squat','Leg Press']
  if(value==='bench' || /bench/.test(value)) return ['DB Bench Press','Incline DB Press','Pushup','Machine Chest Press']
  if(value==='deadlift' || /deadlift/.test(value)) return ['Trap-Bar Deadlift','Romanian Deadlift','Rack Pull','Kettlebell Deadlift']
  if(value==='press' || /strict press|overhead|shoulder press/.test(value)) return ['DB Shoulder Press','Landmine Press','Machine Shoulder Press','Incline DB Press']
  if(/leg.*core|core.*leg/.test(value)) return ['Bulgarian Split Squat','Reverse Lunge','Pallof Press','Dead Bug']
  if(/pull.*triceps/.test(value)) return ['Chest-Supported DB Row','Lat Pulldown','Cable Row','Triceps Pushdown']
  if(/back.*core/.test(value)) return ['Chest-Supported DB Row','Ring Row','Dead Bug','Side Plank']
  if(/pull.*arms/.test(value)) return ['Pullup / Assisted Pullup','Lat Pulldown','One-Arm DB Row','DB Curl']
  if(/row/.test(value)) return ['Chest-Supported DB Row','Cable Row','Ring Row','Lat Pulldown']
  if(/lunge|split squat/.test(value)) return ['Reverse Lunge','Step-Up','Goblet Split Squat','Single-Leg Press']
  return []
}

function NumericInput({value,onChange,placeholder,step=1}) {
  const adjust = delta => onChange(Math.max(0,Number(value || 0)+delta))
  return (
    <div className="numeric">
      <button type="button" onClick={() => adjust(-step)}>−{step}</button>
      <input
        type="number"
        inputMode="decimal"
        enterKeyHint="done"
        value={value}
        placeholder={placeholder || '0'}
        onFocus={e => e.currentTarget.select()}
        onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
      />
      <button type="button" onClick={() => adjust(step)}>+{step}</button>
    </div>
  )
}

function AuthScreen() {
  const [mode,setMode]=useState('signin')
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [showPassword,setShowPassword]=useState(false)
  const [confirmationEmail,setConfirmationEmail]=useState('')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false),[slow,setSlow]=useState(false),[busyAction,setBusyAction]=useState('')
  const lock=useRef(false)
  useEffect(()=>{if(!busy){setSlow(false);return}const timer=setTimeout(()=>setSlow(true),4000);return()=>clearTimeout(timer)},[busy])
  const changeMode=next=>{
    if(lock.current)return
    setMode(next);setMessage('');setConfirmationEmail('');setPassword('');setShowPassword(false)
  }
  const request=async(task,action='request')=>{
    if(lock.current)return
    lock.current=true;setBusy(true);setBusyAction(action);setMessage('')
    try{await task()}catch(error){setMessage(error?.message||'Could not connect. Please try again.')}
    finally{lock.current=false;setBusy(false);setBusyAction('')}
  }
  const submit=e=>{
    e.preventDefault()
    const cleanEmail=email.trim()
    return request(async()=>{
      if(mode==='signup'){
        const typo=likelyEmailTypo(cleanEmail)
        if(typo){setMessage('Check your email address. Did you mean @'+typo+'?');return}
        const passwordScreen=await screenCompromisedPassword(password)
        if(passwordScreen.status==='compromised'){setMessage('This password has appeared in a known data breach. Choose a different password.');return}
        const {data,error}=await supabase.auth.signUp({email:cleanEmail,password,options:{emailRedirectTo:appUrl(),data:{active_program:'andy-hybrid-12',...signupTourMetadata()}}})
        const next=signupNextStep(data,error)
        if(next==='existing'){setMessage('Try signing in with this email, or request a password reset.');return}
        if(next==='error'){setMessage(error.message);return}
        setPassword('');setShowPassword(false)
        if(next==='check-email')setConfirmationEmail(cleanEmail)
      }else{
        const {error}=await supabase.auth.signInWithPassword({email:cleanEmail,password})
        if(error)setMessage(isOfflineError(error)||error.name==='AuthRetryableFetchError'?'Sign-in could not connect. Check your connection and try again.':error.message)
      }
    },mode)
  }
  const startGuest=()=>request(async()=>{
    if(!guestEntryEnabled)return
    const {data,error}=await supabase.auth.signInAnonymously({options:{data:signupTourMetadata()}})
    if(error||!data?.session||!isGuestAccount(data.session.user)){setMessage('Could not start guest training. Please try again.');return}
    rememberGuest(data.session.user.id)
  })
  const forgotPassword=()=>{
    if(!email.trim()){setMessage('Enter the account email first.');return}
    return request(async()=>{
      const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:appUrl()})
      setMessage(error?error.message:'Password reset requested. Check the inbox or spam folder for that account.')
    })
  }
  const resendConfirmation=()=>{
    const recipient=confirmationEmail||email.trim()
    if(!recipient){setMessage('Enter the account email first.');return}
    return request(async()=>{
      const {error}=await supabase.auth.resend({type:'signup',email:recipient,options:{emailRedirectTo:appUrl()}})
      setMessage(error?error.message:'Confirmation email requested. Check your inbox or spam folder.')
    })
  }
  return <main className="auth-shell"><section className="auth-card">
    <div className="brand-lockup"><img src={import.meta.env.BASE_URL+'icon.svg'} alt=""/><span>Work<b>Set</b></span></div>
    {confirmationEmail?<section className="auth-confirmation" aria-labelledby="auth-confirmation-title">
      <span className="card-label">ONE LAST STEP</span>
      <h1 id="auth-confirmation-title">Check your email</h1>
      <p>If confirmation is required, open the newest email for <strong>{confirmationEmail}</strong>. If you already registered, try signing in instead.</p>
      <p className="helper-text">Can't find it? Check your spam folder, or request another email.</p>
      <button type="button" className="primary" disabled={busy} onClick={()=>changeMode('signin')}>Back to sign in</button>
      <button type="button" className="forgot-button visible-forgot" disabled={busy} onClick={resendConfirmation}>Resend confirmation email</button>
      <button type="button" className="forgot-button visible-forgot" disabled={busy} onClick={()=>changeMode('signup')}>Use a different email</button>
    </section>:<>
      <h1>{mode==='signin'?'Sign in':'Create account'}</h1>
      <p className="auth-sub">{mode==='signin'?'Welcome back. Your workouts and progress are here.':'Track workouts, food and progress. Train on your own or with friends.'}</p>
      <div className="auth-tabs">
        <button type="button" aria-pressed={mode==='signin'} disabled={busy} className={mode==='signin'?'active':''} onClick={()=>changeMode('signin')}>Sign in</button>
        <button type="button" aria-pressed={mode==='signup'} disabled={busy} className={mode==='signup'?'active':''} onClick={()=>changeMode('signup')}>Create account</button>
      </div>
      <form onSubmit={submit} aria-label={mode==='signin'?'Sign in form':'Create account form'}>
        <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" spellCheck={false} disabled={busy} required/></label>
        <label htmlFor="workset-auth-password">Password</label>
        <div className="auth-password-row"><input id="workset-auth-password" type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='signin'?'current-password':'new-password'} minLength={mode==='signup'?10:undefined} aria-describedby={mode==='signup'?'auth-password-hint':undefined} disabled={busy} required/><button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} disabled={busy} onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></div>
        {mode==='signup'&&<small id="auth-password-hint">Use at least 10 characters. You'll confirm your email before getting started.</small>}
        <button type="submit" className="primary" disabled={busy}>{busy?(busyAction==='signin'?'Signing in…':busyAction==='signup'?'Creating account…':'Working…'):mode==='signin'?'Sign in':'Create account'}</button>
      </form>
      {guestEntryEnabled&&<button type="button" className="wide-button" disabled={busy} onClick={startGuest}>Start training without verifying yet</button>}
      {mode==='signin'&&<button className="forgot-button visible-forgot" type="button" onClick={forgotPassword} disabled={busy}>Forgot password?</button>}
      <button className="forgot-button visible-forgot" type="button" onClick={resendConfirmation} disabled={busy}>Resend confirmation email</button>
    </>}
    {busy&&slow&&<p className="helper-text" role="status">This is taking longer than expected. Check your connection. WorkSet is still waiting for the current request; do not submit again.</p>}
    {message&&<div className="auth-message" role="status">{message}</div>}
    {!Capacitor.isNativePlatform()&&<p className="auth-android-download"><a href={import.meta.env.BASE_URL+'android/'}>Download WorkSet for Android (.apk)</a><small>No WorkSet account required to download.</small></p>}
    <div className="auth-provider-attribution"><PrivacyPolicyLink/></div>
    <p className="auth-provider-attribution"><a href="https://aalbertsberg-dotcom.github.io/WorkoutBoard/support/" target="_blank" rel="noopener noreferrer">WorkSet support</a></p>
    <p className="auth-provider-attribution"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a></p>
  </section></main>
}

function RecoveryScreen({onDone}) {
  const [password,setPassword] = useState('')
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)

  const save = async e => {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    const passwordScreen=await screenCompromisedPassword(password)
    if(passwordScreen.status==='compromised'){
      setMessage('This password has appeared in a known data breach. Choose a different password.')
      setBusy(false)
      return
    }
    const {error} = await supabase.auth.updateUser({password})
    if (error) {
      setMessage(error.message)
      setBusy(false)
      return
    }
    setMessage('Password updated. You can sign in now.')
    await supabase.auth.signOut()
    onDone()
    setBusy(false)
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="brand-lockup"><img src={import.meta.env.BASE_URL+'icon.svg'} alt="" /><span>Work<b>Set</b></span></div>
        <h1>Set new password</h1>
        <p className="auth-sub">Choose a new password for this account.</p>
        <form onSubmit={save}>
          <label>New password<input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength="10" required /></label>
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        </form>
        {message && <div className="auth-message">{message}</div>}
      </section>
    </main>
  )
}

function TodayCompletionPill({rows:allRows=[],onOpen,onReview}){
  const [day,setDay]=useState(()=>localDateKey())
  const [open,setOpen]=useState(false)
  useEffect(()=>{
    const refresh=()=>setDay(localDateKey())
    const timer=setInterval(refresh,30000)
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',refresh)
    return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[])
  const rows=allRows.filter(row=>(row.session_date||localDateKey(row.completed_at))===day)
  useEffect(()=>{if(!rows.length)setOpen(false)},[day,rows.length])
  if(!rows.length)return null
  const go=action=>{setOpen(false);action()}
  return <>
    <button type="button" className="today-completion-pill" aria-label={rows.length+' completed today'} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}>✓ {rows.length} completed <span aria-hidden="true">›</span></button>
    {open&&<DialogPortal role="dialog" label="Today's completed workouts" onDismiss={()=>setOpen(false)}>
      <section className="today-completion-sheet">
        <div className="today-completion-sheet-head"><h3>{rows.length} completed today</h3><button type="button" className="header-sheet-close" aria-label="Close completed workouts" onClick={()=>setOpen(false)}>×</button></div>
        {onReview&&rows[0]?.id&&<button type="button" className="primary-action" onClick={()=>go(()=>onReview(rows[0].training_session_id||rows[0].id))}>View latest workout summary</button>}
        <button type="button" className="secondary-action" onClick={()=>go(()=>onOpen())}>Open history &amp; calendar</button>
        <div className="today-completed-list">
          {rows.map(row=><button type="button" className="today-completed-entry" key={row.id}
            onClick={()=>go(()=>onOpen(row.training_session_id||row.id))}
            aria-label={'View completed '+(row.title||'workout')}>
            <span className="today-completed-info">
              <strong>{row.title||'Workout'}</strong>
              <small>{row.program||'Standalone workout'}{row.completed_at?' · '+new Date(row.completed_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):''}</small>
            </span>
            <span className="today-completed-stats"><b>{completedWorkoutSummary(row)}</b><small>View ›</small></span>
          </button>)}
        </div>
      </section>
    </DialogPortal>}
  </>
}

function TodayProgramHero({tracks=[],onStart,onChangeDay,onPrograms,readOnly=false,checking=false}){
  const track=tracks.find(info=>!info.complete&&info.upcoming?.length)
  const next=track?.upcoming?.[0]
  const [starting,setStarting]=useState(false)
  if(!next)return <button type="button" className="today-choice-program today-choice-program-discovery today-program-hero" disabled={readOnly} onClick={onPrograms}>
    <span className="quick-start-icon">▦</span><strong>{checking?(readOnly?'Checking saved programs…':'Check your programs'):'Choose a program'}</strong><small>{checking?(readOnly?'Your program status is not confirmed yet':'Open Plan to review your saved program status'):'Start or track a training plan'}</small>
  </button>
  const preview=(next.exercises||[]).map(item=>item.name).filter(Boolean)
  const summary=preview.slice(0,3).join(' · ')+(preview.length>3?' +'+(preview.length-3)+' more':'')
  return <section className="today-choice-program today-program-hero today-next-program-preview" aria-label="Next Day Program">
    <div className="today-hero-heading"><span className="card-label">NEXT DAY PROGRAM</span><small>Week {next.week} · Day {Number(next.dayIndex||0)+1}</small></div>
    <h3>{track.name}</h3>
    <strong>{next.title}</strong>
    <p className="today-hero-preview" title={summary||next.title}>{summary||'View workout details'}</p>
    <div className="today-hero-actions">
      <button type="button" className="primary-action" disabled={starting||readOnly} onClick={async()=>{setStarting(true);try{await onStart(track,{selectedWorkout:next})}finally{setStarting(false)}}}>{starting?'Starting…':'Start'}</button>
      <button type="button" className="today-hero-link" disabled={readOnly} onClick={onChangeDay}>Change day</button>
      <button type="button" className="today-hero-link" disabled={readOnly} onClick={onPrograms}>Programs</button>
    </div>
  </section>
}

// Same-owner, read-only startup snapshot. Do not mount a mutable runner or
// overwrite its cache before pending edits and authoritative revisions merge.
function StartupTodayShell({userId}){
  const [snapshot]=useState(()=>{
    const cached=readOfflineState(userId,'app-core',null)
    const recovered=reconcileCachedWorkouts(userId,cached||{},localDateKey(),{
      preferredId:getActiveWorkoutId(userId),cancelledIds:cancelledWorkoutIds(userId),
      cancelledBefore:getWorkoutCancellationBarrier(userId)
    })
    const own=row=>row&&(row.user_id==null||row.user_id===userId)
    const active=own(recovered.plannedToday)?recovered.plannedToday:own(recovered.resumeStandalonePlan)?recovered.resumeStandalonePlan:null
    return {active,completed:recovered.todayCompletedWorkouts.filter(own),
      tracks:cached?.trackedProgramsInfo||[],hasCache:Boolean(cached||active||recovered.todayCompletedWorkouts.length)}
  })
  const [online,setOnline]=useState(()=>navigator.onLine!==false)
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine!==false)
    window.addEventListener('online',update);window.addEventListener('offline',update)
    return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
  },[])
  return <>
    <main className="app startup-today-shell">
      <header className="app-header compact-app-header header-today"><div><div className="brand-lockup"><img src={import.meta.env.BASE_URL+'icon.svg'} alt=""/><span>Work<b>Set</b></span></div><h1>Today</h1></div><div className="ws-header-actions startup-header-placeholder" aria-hidden="true">{['◷','▦','♧','▤'].map((icon,i)=><span key={i}>{icon}</span>)}</div></header>
      <nav className="primary-nav">{[['●','Today'],['⇄','Together'],['▦','Plan'],['□','Board'],['♙','Me']].map(([icon,label])=><button key={label} type="button" disabled className={label==='Today'?'active':''} aria-current={label==='Today'?'page':undefined}><b>{icon}</b><span>{label}</span></button>)}</nav>
      <section className="page-section tracked-today-state" aria-label="Saved Today preview" aria-busy="true">
        <section className="today-choice-screen">
          <div className="today-choice-heading"><div className="today-heading-row"><h2>What are we doing today?</h2>{snapshot.completed.length>0&&<span className="today-completion-pill">✓ {snapshot.completed.length} completed</span>}</div>
            <p role="status">{snapshot.hasCache?(online?'Checking saved workouts…':'Opening saved workouts offline…'):'Opening your workouts…'}</p>
          </div>
          {snapshot.hasCache&&<div className="today-choice-grid batch-c-today-grid batch-d-today-grid batch-e-today-grid startup-today-grid">
            {snapshot.active&&<button type="button" disabled className="today-choice-resume"><span className="quick-start-icon">↻</span><strong>Resume {snapshot.active.title||'workout'}</strong><small>Saved workout</small></button>}
            <TodayProgramHero tracks={snapshot.tracks} readOnly checking/>
            {[
              ['wod','★','Workout of the Day',"Today's shared workout"],
              ['free','＋','Free workout','Build or add exercises yourself'],
              ['run','🏃','Run','Easy run or any distance'],
              ['bike','🚴','Bike','Outdoor or stationary'],
              ['walk','🚶','Walk','Time, distance or both'],
              ['conditioning','◇','Other cardio','Row, elliptical, sled, intervals'],
              ['mobility','◌','Warm-up / Cool-down','Agile 8 mobility · recovery'],
              ['nutrition','◈','Food & Water','Log meals and hydration']
            ].map(([key,icon,title,description])=><button key={key} type="button" className={'today-choice-'+key} disabled><span className="quick-start-icon">{icon}</span><strong>{title}</strong><small>{description}</small></button>)}
          </div>}
        </section>
      </section>
      <div className="bottom-space"/>
    </main>
    <nav className="mobile-bottom-nav app-level-mobile-nav" aria-label="Workset mobile navigation">{[['●','Today'],['⇄','Together'],['▦','Plan'],['□','Board'],['♙','Me']].map(([icon,label])=><button key={label} type="button" disabled className={label==='Today'?'active':''} aria-current={label==='Today'?'page':undefined}><b>{icon}</b><span>{label}</span></button>)}</nav>
  </>
}
function App() {
  const [rawSession,setSession] = useState(null)
  const rawSessionRef=useRef(rawSession)
  rawSessionRef.current=rawSession
  const accountAccess=useAccountAccess(rawSession)
  const localOnly=accountAccess.route==='local-only'
  const session=accountAccess.route==='active'||localOnly?rawSession:null
  useInitialUsername(session,{enabled:accountAccess.route==='active',client:supabase})
  // Local draft recovery has an owner even offline; remote replay does not.
  const verifiedTokenRef=useRef(null)
  useLayoutEffect(()=>{
    const active=accountAccess.route==='active'&&Boolean(session?.access_token)
    verifiedTokenRef.current=active?session.access_token:null
    setOfflineSyncOwner(active?session?.user?.id||null:null)
    setRecoveryOwner(session?.user?.id||null)
  },[session?.user?.id,session?.access_token,accountAccess.route])
  const workoutReadOwnerRef=useRef(null)
  workoutReadOwnerRef.current=session?.user?.id||null
  const [authLoading,setAuthLoading] = useState(true)
  const [authSlow,setAuthSlow]=useState(false)
  useEffect(()=>{if(!authLoading){setAuthSlow(false);return}const timer=setTimeout(()=>setAuthSlow(true),8000);return()=>clearTimeout(timer)},[authLoading])
  const [tourReplayFor,setTourReplayFor]=useState(null)
  const [passwordRecovery,setPasswordRecovery] = useState(false)
  const [dataLoadingState,setDataLoading] = useState(true)
  const [loadedDataOwner,setLoadedDataOwner]=useState(null)
  const [startupError,setStartupError]=useState('')
  const [startupRetry,setStartupRetry]=useState(0)
  // React effects run after render. Never expose or cache the previous owner's state.
  const dataLoading=dataLoadingState||loadedDataOwner!==session?.user?.id
  const [activeTab,setActiveTab] = useState(() => {
    const params=new URLSearchParams(window.location.search)
    return params.has('join') ? 'together' : params.has('program') ? 'program' : 'today'
  })
  const [nutritionStartView,setNutritionStartView]=useState('log')
  const [profile,setProfile] = useState(null)
  const [communityShareResult,setCommunityShareResult]=useState(null)
  const [sharedTextNotice,setSharedTextNotice]=useState(null)
  useEffect(()=>{
    const owner=session?.user?.id
    const listener=e=>{if(owner&&e.detail?.userId===owner)setSharedTextNotice(e.detail)}
    window.addEventListener('workset:shared-text-withheld',listener)
    return()=>window.removeEventListener('workset:shared-text-withheld',listener)
  },[session?.user?.id])
  useEffect(()=>{
    const owner=session?.user?.id
    const listener=e=>{if(owner&&e.detail?.userId===owner)setCommunityShareResult(e.detail)}
    window.addEventListener('workset:community-share-result',listener)
    return()=>window.removeEventListener('workset:community-share-result',listener)
  },[session?.user?.id])
  const communitySharingLock=useRef(null)
  const [communitySharingState,setCommunitySharingState]=useState({owner:null,busy:false,message:''})
  const communitySharing=communitySharingState.owner===session?.user?.id?communitySharingState:{busy:false,message:''}
  const changeCommunitySharing=async enabled=>{
    const owner=session?.user?.id
    if(!owner||isGuestAccount(session.user)||communitySharingLock.current===owner||typeof enabled!=='boolean')return
    communitySharingLock.current=owner
    const status=(busy,message)=>{if(workoutReadOwnerRef.current===owner)setCommunitySharingState({owner,busy,message})}
    status(true,'Saving…')
    try{
      const {data,error}=await supabase.from('profiles').update({community_opt_in:enabled,updated_at:new Date().toISOString()}).eq('id',owner).select('id,community_opt_in').maybeSingle()
      if(error||data?.id!==owner||data.community_opt_in!==enabled)throw error||Error('Preference not confirmed')
      if(workoutReadOwnerRef.current!==owner)return
      setProfile(v=>v?{...v,community_opt_in:enabled}:v)
      if(!enabled){
        const {error:removeError}=await supabase.from('community_activity').delete().eq('user_id',owner)
        status(false,removeError?'Sharing is off. Removing old posts could not be confirmed; contact support if needed.':'Sharing is off and your community posts were removed.')
      }else status(false,'Sharing is on for future completed workouts.')
    }catch{status(false,'Could not confirm your sharing change. Reconnect and try again.')}
    finally{if(communitySharingLock.current===owner)communitySharingLock.current=null}
  }
  const [activeProgram,setActiveProgram] = useState('andy-hybrid-12')
  const [week,setWeek] = useState(1)
  const [lift,setLift] = useState('Squat')
  const [oneRepMaxes,setOneRepMaxes] = useState(defaultOneRms)
  const latestOneRmsRef=useRef(null)
  const oneRmSaveCoordinatorsRef=useRef(new Map())
  const strengthBasesRef=useRef(new Map())
  const activeOneRmUserRef=useRef(null)
  activeOneRmUserRef.current=session?.user?.id||null
  const [oneRmWeight,setOneRmWeight] = useState('')
  const [oneRmReps,setOneRmReps] = useState(5)
  const [oneRmLift,setOneRmLift] = useState('')
  const [baselineTestChoice,setBaselineTestChoice] = useState('')
  const [history,setHistory] = useState([])
  const [saveState,setSaveState] = useState('Saved')
  const [inviteState,setInviteState] = useState('')
  const [log,setLog] = useState(() => makeLog('andy-hybrid-12',1,'Squat',0))
  const classicDraftRef=useRef(null)
  const latestClassicLogRef=useRef(log)
  latestClassicLogRef.current=log
  const classicSaveLock=useRef(false)
  const classicHistoryKnownRef=useRef(false)
  const [classicReview,setClassicReview]=useState(null)

  const [inboxRequest,setInboxRequest] = useState({id:0,view:'notifications',chatId:null,groupId:null})
  const [togetherReady,setTogetherReady] = useState(null)
  const [activeSession,setActiveSessionState] = useState(null)
  const selectedSharedSessionRef=useRef(null)
  const sharedRefreshGuard=useRef(null)
  const lobbyRefreshGuard=useRef(null)
  const friendsRefreshGuard=useRef(null)
  if(!sharedRefreshGuard.current)sharedRefreshGuard.current=createRefreshGuard()
  if(!lobbyRefreshGuard.current)lobbyRefreshGuard.current=createRefreshGuard()
  if(!friendsRefreshGuard.current)friendsRefreshGuard.current=createRefreshGuard()
  const setActiveSession=row=>{
    if(selectedSharedSessionRef.current?.id!==row?.id)sharedRefreshGuard.current.invalidate()
    selectedSharedSessionRef.current=row
    setActiveSessionState(row)
  }
  const [participants,setParticipants] = useState([])
  const [sessionResults,setSessionResults] = useState([])
  const [sessionOneRms,setSessionOneRms] = useState({})
  const [friends,setFriends] = useState([])
  const [incomingFriendRequests,setIncomingFriendRequests] = useState([])
  const [outgoingFriendRequests,setOutgoingFriendRequests] = useState([])
  const [selectedFriendIds,setSelectedFriendIds] = useState([])
  const [friendAddOpen,setFriendAddOpen] = useState(false)
  const [friendEmail,setFriendEmail] = useState('')
  const [friendMessage,setFriendMessage] = useState('')
  const [friendInviteAddress,setFriendInviteAddress] = useState('')
  const [friendManageOpen,setFriendManageOpen] = useState(false)
  const [friendProfile,setFriendProfile]=useState(null)
  useEffect(()=>setFriendProfile(null),[session?.user?.id])
  const [managedAthletes,setManagedAthletes] = useState([])
  const [selectedManagedAthleteIds,setSelectedManagedAthleteIds] = useState([])
  const [managedAthleteEditorOpen,setManagedAthleteEditorOpen] = useState(false)
  const [managedAthleteMessage,setManagedAthleteMessage] = useState('')
  const [managedAthleteDraft,setManagedAthleteDraft] = useState({id:null,display_name:'',Squat:'',Bench:'',Deadlift:'',Press:''})
  const [joinCode,setJoinCode] = useState('')
  const [togetherMessage,setTogetherMessage] = useState('')
  const [togetherAction,setTogetherAction] = useState('')
  const [incomingTogetherInvites,setIncomingTogetherInvites] = useState([])
  const [recentTogetherSessions,setRecentTogetherSessions] = useState([])
  const [inviteEmail,setInviteEmail] = useState('')
  const [invitePanelOpen,setInvitePanelOpen] = useState(false)
  const [sessionQr,setSessionQr] = useState('')
  const [showSessionQr,setShowSessionQr] = useState(false)
  const [qrScanning,setQrScanning] = useState(false)
  const [qrScanMessage,setQrScanMessage] = useState('')
  const qrVideoRef=useRef(null)
  const [sharedWorkoutActive,setSharedWorkoutActive] = useState(false)
  const {isAdmin,status:adminAccessStatus,retry:retryAdminAccess}=useAdminAccess(session,{client:supabase,enabled:accountAccess.route==='active'&&!isGuestAccount(session?.user)})
  const adminIdentityRef=useRef(null)
  adminIdentityRef.current=isAdmin?session?.user?.id:null
  const [plannedToday,setPlannedToday] = useState(null)
  const importedProgramsRef=useRef({})
  const [importedProgramRows,setImportedProgramRows]=useState([])
  const updateImportedPrograms=rows=>{
    const mine=(rows||[]).filter(row=>row.status==='active')
    importedProgramsRef.current=Object.fromEntries(mine.map(importedProgramFromLibrary)
      .filter(Boolean).map(p=>[p.key,p]))
    setImportedProgramRows(mine)
  }
  const [resumeStandalonePlan,setResumeStandalonePlan] = useState(null)
  const [togetherTracking,setTogetherTracking] = useState([])
  const [togetherProgramKey,setTogetherProgramKey] = useState('')
  const [togetherWeek,setTogetherWeek] = useState(1)
  const [togetherWorkoutIndex,setTogetherWorkoutIndex] = useState(0)
  const [trackedTodayInfo,setTrackedTodayInfo] = useState(null)
  const [trackedProgramsInfo,setTrackedProgramsInfo] = useState([])
  const [programListConfirmed,setProgramListConfirmed]=useState(false)
  const [togetherView,setTogetherView] = useState('live')
  const togetherTouch=useRef(null)
  const togetherSuppressClick=useRef(false)
  const clearTogetherSwipe=()=>{togetherTouch.current=null}
  const startTogetherSwipe=(e,point,kind,id)=>{
    clearTogetherSwipe()
    togetherSuppressClick.current=false
    if(activeTab!=='together'||!e.currentTarget.contains(e.target))return
    const target=e.target
    if(target.closest?.('input,textarea,select,[contenteditable="true"],[role="slider"],[data-no-tab-swipe],.app-header,.primary-nav,[role="dialog"],[role="alertdialog"]'))return
    // Preserve horizontal child rails, native controls, and OS edge gestures.
    for(let node=target;node&&node!==e.currentTarget;node=node.parentElement){
      if(node.scrollWidth>node.clientWidth+4&&/auto|scroll/.test(getComputedStyle(node).overflowX))return
    }
    const {clientX:x,clientY:y}=point
    if(x<24||x>window.innerWidth-24)return
    togetherTouch.current={x,y,view:togetherView,kind,id}
  }
  const finishTogetherSwipe=(point,kind,id)=>{
    const start=togetherTouch.current
    if(!start||start.kind!==kind||start.id!==id)return
    clearTogetherSwipe()
    if(activeTab!=='together'||start.view!==togetherView)return
    const dx=point.clientX-start.x,dy=point.clientY-start.y
    if(Math.abs(dx)<65||Math.abs(dx)<1.6*Math.abs(dy))return
    togetherSuppressClick.current=true
    const tabs=['live','community','feed']
    const index=tabs.indexOf(start.view)+(dx<0?1:-1)
    if(index>=0&&index<tabs.length)setTogetherView(tabs[index])
  }
  // Touch events cover mobile Safari/Chromium and Capacitor WebViews.
  // Pointer events cover mouse/pen without processing the same touch twice.
  const togetherSwipeHandlers=activeTab==='together'?{
    onTouchStartCapture:e=>{if(e.touches.length===1)startTogetherSwipe(e,e.touches[0],'touch',e.touches[0].identifier);else clearTogetherSwipe()},
    onTouchEndCapture:e=>{if(e.touches.length===0&&e.changedTouches.length===1)finishTogetherSwipe(e.changedTouches[0],'touch',e.changedTouches[0].identifier);else clearTogetherSwipe()},
    onTouchCancelCapture:clearTogetherSwipe,
    onPointerDownCapture:e=>{if(e.pointerType!=='touch'&&e.isPrimary&&e.button===0)startTogetherSwipe(e,e,'pointer',e.pointerId)},
    onPointerUpCapture:e=>{if(e.pointerType!=='touch')finishTogetherSwipe(e,'pointer',e.pointerId)},
    onPointerCancelCapture:e=>{if(e.pointerType!=='touch')clearTogetherSwipe()},
    onPointerLeave:e=>{if(e.pointerType!=='touch')clearTogetherSwipe()},
    onClickCapture:e=>{if(togetherSuppressClick.current&&e.detail!==0){togetherSuppressClick.current=false;e.preventDefault();e.stopPropagation()}},
  }:{}
  useEffect(()=>{clearTogetherSwipe();togetherSuppressClick.current=false},[activeTab])
  useEffect(()=>{
    sharedRefreshGuard.current.invalidate();lobbyRefreshGuard.current.invalidate();friendsRefreshGuard.current.invalidate()
    setActiveSession(null);setParticipants([]);setSessionResults([]);setSessionOneRms({});setFriends([]);setIncomingFriendRequests([]);setOutgoingFriendRequests([]);setSelectedFriendIds([]);setIncomingTogetherInvites([]);setRecentTogetherSessions([]);setTogetherReady(null);setSharedWorkoutActive(false)
  },[session?.user?.id])
  const [conditioningOpen,setConditioningOpen] = useState(false)
  const [completionSummary,setCompletionSummary] = useState(null)
  const completionBackRef=useRef(false)
  completionBackRef.current=activeTab==='today'&&Boolean(completionSummary)
  useEffect(()=>{if(completionSummary&&activeTab==='today')window.scrollTo({top:0,behavior:'auto'})},[completionSummary,activeTab])
  const [baselineFinishReview,setBaselineFinishReview] = useState(null)
  const [extraWorkoutOpen,setExtraWorkoutOpen] = useState(false)
  const extraWorkoutOpenRef=useRef(false)
  extraWorkoutOpenRef.current=extraWorkoutOpen
  const [nextDayPreviewOpen,setNextDayPreviewOpen] = useState(false)
  const [programPreviewChoiceKey,setProgramPreviewChoiceKey] = useState('')
  const nextDayPreviewRef=useRef(false)
  nextDayPreviewRef.current=nextDayPreviewOpen
  const [plannedBackCancelRequest,setPlannedBackCancelRequest] = useState(0)
  const plannedTodayRef=useRef(null)
  plannedTodayRef.current=plannedToday
  const visibleWorkoutRef=useRef(false)
  visibleWorkoutRef.current=Boolean(activeTab==='today'&&!dataLoading&&!completionSummary&&plannedToday)
  const [pendingWorkoutStart,setPendingWorkoutStart] = useState(null)
  const [whiteboardWorkoutSection,setWhiteboardWorkoutSection]=useState(null)
  const [,setImportRoute]=useState(()=>importRouteFor(window.history.state,session?.user?.id))
  const importOwnerRef=useRef(session?.user?.id);importOwnerRef.current=session?.user?.id
  const currentImportRoute=importRouteFor(window.history.state,session?.user?.id)
  // Every Free Workout screen gets a real, user-initiated history entry.
  // Never recreate an entry from popstate: Android Chromium may skip entries
  // created without a user gesture when handling its system Back button.
  const [freeRoute,setFreeRoute]=useState(null)
  const freeRouteRef=useRef(null)
  const freeHubClosingRef=useRef(null)
  const freeHubBackPendingRef=useRef(false)
  const freeHubBusyRef=useRef(false)
  const freeImportReturnRef=useRef(null)
  const freeImportRestoredRef=useRef(null)
  const setFreeWorkoutRoute=route=>{freeRouteRef.current=route;setFreeRoute(route)}
  const openFreeWorkoutRoute=initial=>{
    if(freeHubClosingRef.current||freeRouteRef.current||freeHubBackPendingRef.current)return
    const {worksetFreeWorkout,worksetFreeRoute,...state}=window.history.state||{}
    if(worksetFreeWorkout)window.history.replaceState(state,'',window.location.href)
    const route={...initial,token:Date.now()+':'+Math.random(),depth:1}
    window.history.pushState({...state,worksetFreeWorkout:true,worksetFreeRoute:route},'',window.location.href)
    setFreeWorkoutRoute(route)
  }
  const openFreeWorkout=()=>openFreeWorkoutRoute({view:'home'})
  const openDailyWorkout=()=>openFreeWorkoutRoute({view:'detail',workoutId:dailyWorkout().id,origin:'entry'})
  const navigateFreeWorkout=(view,details={})=>{
    const current=freeRouteRef.current
    if(!current||freeHubBackPendingRef.current||freeHubClosingRef.current)return
    const state=window.history.state||{}
    if(state.worksetFreeRoute?.token!==current.token)return
    const route={...details,token:current.token,depth:current.depth+1,view}
    window.history.pushState({...state,worksetFreeWorkout:true,worksetFreeRoute:route},'',window.location.href)
    setFreeWorkoutRoute(route)
  }
  const closeFreeWorkout=(afterClose)=>{
    const current=freeRouteRef.current
    if(!current||freeHubClosingRef.current||freeHubBackPendingRef.current)return
    setFreeWorkoutRoute(null)
    if(window.history.state?.worksetFreeRoute?.token===current.token){
      freeHubClosingRef.current={afterClose:typeof afterClose==='function'?afterClose:null}
      window.history.go(-current.depth)
    }else if(typeof afterClose==='function')afterClose()
  }
  const backFreeWorkout=()=>{
    const current=freeRouteRef.current
    if(!current||freeHubBusyRef.current||freeHubBackPendingRef.current)return
    if(current.depth===1){closeFreeWorkout();return}
    // Only traverse entries that we own. A missing marker must not send
    // an installed app to the launcher.
    if(window.history.state?.worksetFreeRoute?.token===current.token&&window.history.state.worksetFreeRoute.depth===current.depth){
      freeHubBackPendingRef.current=true
      window.history.back()
    }else{
      const view=current.view==='import'?'build':current.view==='detail'&&['browse','replay'].includes(current.origin)?current.origin:'home'
      setFreeWorkoutRoute({token:current.token,depth:view==='home'?1:2,view})
    }
  }
  const smartStarting=useRef(false)
  useEffect(()=>{
    const restored=freeImportRestoredRef.current
    freeImportRestoredRef.current=null
    if(freeImportReturnRef.current?.owner!==session?.user?.id)freeImportReturnRef.current=null
    if(!restored||restored.owner!==session?.user?.id||restored.token!==freeRouteRef.current?.token||activeTab!=='today')setFreeWorkoutRoute(null)
    freeHubBackPendingRef.current=false
  },[session?.user?.id,activeTab])
  const [todayCompletedWorkouts,setTodayCompletedWorkouts] = useState([])
  const [completedDeletePrompt,setCompletedDeletePrompt] = useState(null)
  const [historyWorkoutId,setHistoryWorkoutId] = useState(null)
  const [historyOpenedFromProgress,setHistoryOpenedFromProgress]=useState(false)
  const [mobilityMode,setMobilityMode] = useState('warmup')
  const [deletingCompletedWorkout,setDeletingCompletedWorkout] = useState(false)
  const [workoutStartError,setWorkoutStartError] = useState('')
  const [classicCancelConfirm,setClassicCancelConfirm] = useState(false)
  const [classicCancelling,setClassicCancelling] = useState(false)
  const [feedbackUnread,setFeedbackUnread] = useState(0)
  const [feedbackToast,setFeedbackToast] = useState(null)
  const [progressStartSection,setProgressStartSection] = useState('Overview')
  const [trackFocus,setTrackFocus] = useState(null)
  const [appNavDepth,setAppNavDepth] = useState(()=>Number(window.history.state?.worksetDepth||0))
  const androidBackHandlerRef=useRef(null)
  const androidExitPromptOpenRef=useRef(false)
  const [completedTrainingSessions,setCompletedTrainingSessions] = useState([])
  const [programCompletionPrompt,setProgramCompletionPrompt] = useState(null)
  const [oneRmNotice,setOneRmNotice] = useState(null)
  const [releaseUpdate,setReleaseUpdate] = useState(null)
  const [offlineStatus,setOfflineStatus] = useState(()=>({online:navigator.onLine!==false,pending:0,syncing:false,error:null,ready:false}))
  const [syncReviewOwner,setSyncReviewOwner]=useState(null)
  const todayRefreshRef=useRef(null)
  todayRefreshRef.current={owner:session?.user?.id,token:session?.access_token,localOnly,dataLoading,plannedToday,trackedProgramsInfo,todayCompletedWorkouts,completedTrainingSessions,sharedWorkoutActive,completionSummary}
  const trackingReadGuard=useRef(0),plannedReadGuard=useRef(0)
  const recoveredStartupOwner=useRef(null)
  const tokenlessStartupOwner=useRef(null)

  const navigateTo = (tab,{progressSection=null,replace=false}={}) => {
    if(isGuestAccount(session?.user)&&['together','admin'].includes(tab))return
    if(tab==='admin'&&!isAdmin)return
    const section=progressSection || (tab==='progress'?progressStartSection:'Overview')
    const depth=Number(window.history.state?.worksetDepth??appNavDepth??0)
    const transition=navigationTransition({
      fromTab:activeTab,toTab:tab,
      currentSection:progressStartSection,targetSection:section,
      depth,replace,
    })
    if(transition.action==='none')return
    // Section switches stay on the same page; root navigation starts a fresh
    // location. Only opening a detail screen adds a Back step.
    const {worksetImportRoute,...rootState}=window.history.state||{}
    setImportRoute(null)
    const state={...rootState,worksetApp:true,tab,progressSection:section,
      worksetDepth:transition.depth,
      ...(tab!==activeTab?{meView:'home',meTrack:null,meParent:false,meSettingsParent:false,meUpdatesParent:false,meFromProgress:false,meInbox:null,historyView:null,historyDetailParent:false}:{} )}
    if(transition.action==='replace')window.history.replaceState(state,'',window.location.href)
    else window.history.pushState(state,'',window.location.href)
    setAppNavDepth(transition.depth)
    if(tab==='progress')setProgressStartSection(section)
    setActiveTab(tab)
  }

  const openImportDestination=(target,origin=null)=>{
    if(!session?.user?.id||freeRouteRef.current)return
    let previous=window.history.state||{}
    // Returning from More import options reopens the actual source view.
    if(origin){
      previous={...previous,worksetImportRoute:{owner:session.user.id,target:origin}}
      window.history.replaceState(previous,'',window.location.href)
    }
    const next=importNavigationState(previous,session.user.id,target)
    window.history.pushState(next,'',window.location.href)
    setImportRoute(target);setAppNavDepth(next.worksetDepth)
    setTrackFocus(null);setHistoryWorkoutId(null);setHistoryOpenedFromProgress(false)
    setWorkoutStartError('');setActiveTab(next.tab)
    window.scrollTo({top:0,left:0,behavior:'auto'})
  }
  const openMoreFreeImportOptions=()=>{
    const route=freeRouteRef.current,state=window.history.state||{},owner=session?.user?.id
    if(!owner||route?.view!=='import'||activeTab==='me'||freeHubBusyRef.current||state.worksetFreeRoute?.token!==route.token)return
    // Keep the actual overlay entry immediately below Settings Import.
    // Only this live account/session may reopen that exact entry on Back.
    freeImportReturnRef.current={owner,token:route.token,depth:route.depth}
    const next=importNavigationState(state,owner,'options')
    window.history.pushState(next,'',window.location.href)
    setFreeWorkoutRoute(null);setImportRoute('options');setAppNavDepth(next.worksetDepth);setTrackFocus(null);setActiveTab('me')
    window.scrollTo({top:0,left:0,behavior:'auto'})
  }
  const navigateBack = () => {
    if(activeTab==='admin'&&!window.dispatchEvent(new Event('workset-admin-back',{cancelable:true})))return
    if(activeTab==='today'&&completionSummary){openToday();return}
    const depth=Number(window.history.state?.worksetDepth??appNavDepth??0)
    if(depth>0){
      window.history.back()
      return
    }
    if(activeTab!=='me'&&activeTab!=='today'){
      const state={...(window.history.state||{}),worksetApp:true,tab:'me',progressSection:'Overview',worksetDepth:0}
      window.history.replaceState(state,'',window.location.href)
      setProgressStartSection('Overview')
      setActiveTab('me')
      setAppNavDepth(0)
    }
  }

  // Android hardware/system Back has its own lifecycle. Web browser history
  // remains unchanged; nested pages may consume this cancelable event first.
  androidBackHandlerRef.current=()=>{
    const nestedBack=new Event('workset-native-back',{cancelable:true})
    if(!window.dispatchEvent(nestedBack))return
    const action=androidBackAction({
      activeWorkout:visibleWorkoutRef.current,
      deleteDialog:Boolean(completedDeletePrompt),
      completion:Boolean(completionSummary),
      overlay:Boolean(extraWorkoutOpen),
      preview:Boolean(nextDayPreviewOpen),
      depth:Number(window.history.state?.worksetDepth??appNavDepth??0),
      tab:activeTab,
    })
    switch(action){
      case 'close-delete-dialog':
        setCompletedDeletePrompt(null)
        break
      case 'confirm-workout-exit':
        // This activates the existing Cancel/Stay confirmation, never
        // destroys a running or partially completed workout automatically.
        setPlannedBackCancelRequest(v=>v+1)
        break
      case 'close-completion':
        openToday()
        break
      case 'close-overlay':
        setExtraWorkoutOpen(false)
        break
      case 'close-preview':
        setNextDayPreviewOpen(false)
        setProgramPreviewChoiceKey('')
        break
      case 'history-back':
        window.history.back()
        break
      case 'go-today':
        navigateTo('today',{replace:true})
        break
      case 'confirm-app-exit':
        // Only the Today root may close the app. Nested screens, dialogs,
        // in-progress workouts and secondary tabs retain their Back behavior.
        if(androidExitPromptOpenRef.current)break
        androidExitPromptOpenRef.current=true
        void confirmWorkset('Are you sure you want to exit WorkSet?',{
          title:'Exit WorkSet?',
          confirmLabel:'Exit WorkSet',
          cancelLabel:'Stay',
          danger:false,
        }).then(confirmed=>{
          if(confirmed)return NativeApp.exitApp()
        }).catch(()=>{}).finally(()=>{androidExitPromptOpenRef.current=false})
        break
      default:
        break
    }
  }
  useEffect(()=>{
    if(!Capacitor.isNativePlatform()||Capacitor.getPlatform()!=='android')return
    let closed=false,listener=null
    NativeApp.addListener('backButton',()=>androidBackHandlerRef.current?.())
      .then(handle=>{
        if(closed)handle.remove()
        else listener=handle
      }).catch(()=>{})
    return()=>{closed=true;listener?.remove()}
  },[])

  const openNutrition=(screen='log')=>{
    const initialView=screen==='goals'?'goals':'log'
    setNutritionStartView(initialView)
    navigateTo('nutrition')
    window.history.replaceState({...window.history.state,nutritionFrom:activeTab,nutritionStartView:initialView},'',window.location.href)
  }
  const openProgress = (section='Overview') => navigateTo('progress',{progressSection:section})
  const openTrack = (section='strength') => {
    setTrackFocus(section)
    if(activeTab==='progress'){
      const state=window.history.state||{}
      const depth=Number(state.worksetDepth||0)+1
      window.history.pushState({...state,worksetApp:true,tab:'me',meView:'training',
        meTrack:section,meParent:true,meFromProgress:true,meInbox:null,worksetDepth:depth},'',window.location.href)
      setAppNavDepth(depth)
      setActiveTab('me')
    }else navigateTo('me')
  }
  const openHistory = (id=null,review=false,fromCompletion=false) => {
    const fromProgress=activeTab==='progress'
    setHistoryWorkoutId(id)
    setHistoryOpenedFromProgress(fromProgress)
    navigateTo('history')
    window.history.replaceState({...window.history.state,historyView:null,historyDetailParent:false,workoutId:id,historyReview:review,historyFromCompletion:fromCompletion,historyFromProgress:fromProgress,historyOrigin:id?activeTab:null},'',window.location.href)
  }
  const openMobility = mode => {setMobilityMode(mode);navigateTo('mobility')}

  useEffect(()=>{
    const state={...(window.history.state||{})}
    if(state.worksetFreeWorkout){delete state.worksetFreeWorkout;delete state.worksetFreeRoute;window.history.replaceState(state,'',window.location.href)}
    if(state.worksetApp&&state.tab){
      const openingWorkout=Boolean(state.worksetWorkout)
      const openingToday=state.tab==='today'
      if(openingToday&&!openingWorkout){
        const cleanUrl=new URL(window.location.href)
        cleanUrl.hash=''
        window.history.replaceState({...state,todayView:'chooser',todayOverlay:null},'',cleanUrl.toString())
        setNextDayPreviewOpen(false)
        setExtraWorkoutOpen(false)
      }
      setActiveTab(state.tab)
      setImportRoute(importRouteFor(state,importOwnerRef.current))
      if(state.tab==='nutrition')setNutritionStartView(state.nutritionStartView||'log')
      setTrackFocus(state.tab==='me'?state.meTrack||null:null)
      if(state.tab==='history'){
        setHistoryWorkoutId(state.workoutId||null)
        setHistoryOpenedFromProgress(Boolean(state.historyFromProgress))
      }
      setProgressStartSection(state.progressSection||'Overview')
      setAppNavDepth(Number(state.worksetDepth||0))
    }else{
      window.history.replaceState({...state,worksetApp:true,tab:activeTab,progressSection:progressStartSection,worksetDepth:0,todayView:'chooser'},'',window.location.href)
      setAppNavDepth(0)
    }
    const onPopState=e=>{
      let next=e.state
      freeHubBackPendingRef.current=false
      if(freeHubClosingRef.current){
        const {afterClose}=freeHubClosingRef.current
        freeHubClosingRef.current=null
        afterClose?.()
        return
      }
      const freeCurrent=freeRouteRef.current
      if(freeCurrent){
        const route=next?.worksetFreeRoute
        setFreeWorkoutRoute(route?.token===freeCurrent.token?route:null)
        if(route?.token===freeCurrent.token||!next?.worksetFreeWorkout)return
      }
      const returning=freeImportReturnRef.current,returnRoute=next?.worksetFreeRoute
      if(returning&&returning.owner===importOwnerRef.current&&next?.worksetFreeWorkout&&returnRoute?.token===returning.token&&returnRoute.depth===returning.depth&&returnRoute.view==='import'&&next.tab==='today'&&!visibleWorkoutRef.current){
        freeImportReturnRef.current=null;freeImportRestoredRef.current=returning;setActiveTab(next.tab);setAppNavDepth(Number(next.worksetDepth||0));setImportRoute(importRouteFor(next,importOwnerRef.current));setFreeWorkoutRoute(returnRoute);return
      }
      // Old forward entries or entries left under an activated workout
      // cannot reopen a closed hub or bypass the active-workout guard.
      if(next?.worksetFreeWorkout){
        const {worksetFreeWorkout,worksetFreeRoute,...clean}=next
        window.history.replaceState(clean,'',window.location.href)
        next=clean
      }
      // A stale forward entry must never trigger a workout-exit prompt.
      if(next?.worksetExerciseHelp)return
      if(extraWorkoutOpenRef.current && next?.todayOverlay!=='baseline'){
        setExtraWorkoutOpen(false)
        return
      }
      if(visibleWorkoutRef.current&&plannedTodayRef.current&&(!next?.worksetWorkout||next.workoutId!==plannedTodayRef.current.id)){
        const url=new URL(window.location.href)
        url.hash='workout-'+plannedTodayRef.current.id
        const current={...(next||{}),worksetApp:true,tab:'today',progressSection:'Overview',worksetDepth:Number(next?.worksetDepth||0),worksetWorkout:true,workoutId:plannedTodayRef.current.id}
        window.history.pushState(current,'',url.toString())
        setActiveTab('today')
        setPlannedBackCancelRequest(v=>v+1)
        return
      }
      if(nextDayPreviewRef.current && next?.todayView!=='program'){
        setNextDayPreviewOpen(false)
      }
      if(completionBackRef.current){
        setCompletionSummary(null);setBaselineFinishReview(null)
        const url=new URL(window.location.href);url.hash=''
        window.history.replaceState({...next,worksetApp:true,tab:'today',worksetWorkout:false,workoutId:null,todayView:'chooser',todayOverlay:null},'',url.toString())
        setActiveTab('today');setAppNavDepth(Number(next?.worksetDepth||0));window.scrollTo({top:0,left:0,behavior:'auto'});return
      }
      if(!next?.worksetApp)return
      setActiveTab(next.tab||'today')
      setImportRoute(importRouteFor(next,importOwnerRef.current))
      if(next.tab==='nutrition')setNutritionStartView(next.nutritionStartView||'log')
      setTrackFocus(next.tab==='me'?next.meTrack||null:null)
      if(next.tab==='history'){
        setHistoryWorkoutId(next.workoutId||null)
        setHistoryOpenedFromProgress(Boolean(next.historyFromProgress))
      }
      setProgressStartSection(next.progressSection||'Overview')
      setAppNavDepth(Number(next.worksetDepth||0))
    }
    window.addEventListener('popstate',onPopState)
    return()=>window.removeEventListener('popstate',onPopState)
  },[])

  useEffect(()=>{
    if(!import.meta.env.PROD||Capacitor.isNativePlatform())return
    let cancelled=false
    let timer=null
    const checkRelease=async()=>{
      try{
        const res=await fetch(import.meta.env.BASE_URL+'version.json?ts='+Date.now(),{cache:'no-store'})
        if(!res.ok)return
        const info=await res.json()
        if(!cancelled&&info?.buildId){
          setReleaseUpdate(info.buildId!==WORKSET_BUILD_ID?info:null)
        }
      }catch{}
    }
    const refresh=()=>{
      if(document.visibilityState==='hidden')return
      clearTimeout(timer)
      timer=setTimeout(checkRelease,350)
    }
    checkRelease()
    const interval=setInterval(checkRelease,5*60*1000)
    window.addEventListener('focus',refresh)
    window.addEventListener('pageshow',refresh)
    document.addEventListener('visibilitychange',refresh)
    return()=>{
      cancelled=true
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('focus',refresh)
      window.removeEventListener('pageshow',refresh)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[])

  const applyReleaseUpdate=()=>{
    if(Capacitor.isNativePlatform()||!releaseUpdate?.buildId||updateBlocked)return
    refreshWorkset()
  }

  const personalProgram = programs[activeProgram]
  const sharedProgramId = activeSession ? (dbNameToProgram[activeSession.program] || activeProgram) : activeProgram
  const workoutProgramId = sharedWorkoutActive && activeSession ? sharedProgramId : activeProgram
  const workoutProgram = programs[workoutProgramId]
  const plan = getProgramWeek(workoutProgramId,week,lift)
  const tm = Number(oneRepMaxes[lift] || 0)

  const oneRmEstimate = useMemo(() => {
    const weight=Number(oneRmWeight)
    const reps=Math.max(1,Math.min(15,Number(oneRmReps)||1))
    if(!weight)return 0
    return reps===1 ? weight : weight*(1+reps/30)
  },[oneRmWeight,oneRmReps])
  const oneRmRounded = oneRmEstimate ? round2(oneRmEstimate) : 0
  const oneRmTrainingMax = oneRmEstimate ? round2(oneRmRounded*.85) : 0
  const calculatedOneRms = useMemo(
    () => calculatedOneRmsFromWorkouts(completedTrainingSessions,history),
    [completedTrainingSessions,history]
  )

  const buildTrackedProgramInfo = (track,completedRows,today) => {
    const key=String(track?.program_key||'')
    const afterStart=(completedRows||[]).filter(row=>
      row.completed_at && new Date(row.completed_at).getTime()>=new Date(track.started_at).getTime()
    )
    const trackRows=afterStart.filter(row=>{
      if(row.workout?.tracking_program_key===key)return true
      if(key.startsWith('archive:')||key.startsWith('custom:')){
        const program=key.startsWith('custom:')?importedProgramsRef.current[key]:archiveProgramById[key.slice(8)]
        return Boolean(program&&row.program===program.name)
      }
      if(key.startsWith('classic:')){
        const program=programs[key.slice(8)]
        return Boolean(program&&row.program===program.dbName)
      }
      return false
    })
    const workoutsToday=trackRows.filter(row=>(row.session_date||localDateKey(row.completed_at))===today).length

    const rowMatchesSlot=(row,slot)=>{
      if(row.workout?.tracking_workout_key && row.workout.tracking_workout_key===slot.trackingWorkoutKey)return true
      if(Number(row.week)!==Number(slot.week))return false
      const rowDay=String(row.primary_lift||row.title||'').trim().toLowerCase()
      return rowDay===String(slot.matchDay||slot.title||'').trim().toLowerCase()
    }

    if(key.startsWith('archive:')||key.startsWith('custom:')){
      const imported=key.startsWith('custom:')
      const archiveId=imported?key.slice(7):key.slice(8)
      const program=imported?importedProgramsRef.current[key]:archiveProgramById[archiveId]
      if(!program?.getWeek||!program.weeksCount||!program.daysPerWeek)return null
      const slots=[]
      for(let programWeek=1;programWeek<=Number(program.weeksCount);programWeek++){
        const days=program.getWeek(programWeek)||[]
        days.forEach((workoutDay,dayIndex)=>{
          const slot={
            week:programWeek,dayIndex,
            title:workoutDay.title,
            matchDay:workoutDay.title,
            note:workoutDay.note||'',
            exercises:workoutDay.exercises||[],
            trackingWorkoutKey:`${key}|w${programWeek}|d${dayIndex}`,
          }
          slot.completed=trackRows.some(row=>rowMatchesSlot(row,slot))
          slots.push(slot)
        })
      }
      const incomplete=slots.filter(slot=>!slot.completed)
      const completedCount=slots.length-incomplete.length
      const currentWeek=incomplete[0]?.week||Number(program.weeksCount)
      const weekChoices=slots.filter(slot=>slot.week===currentWeek)
      const upcoming=incomplete.slice(0,3)
      return {
        kind:imported?'imported':'archive',key,ownerUserId:track.user_id,trackingId:track.id,startedAt:track.started_at,archiveId,name:program.name,
        category:program.category||'Program',durationLabel:program.durationLabel||'',
        completed:completedCount,total:slots.length,
        completedToday:workoutsToday>0,workoutsToday,
        nextWeek:upcoming[0]?.week||currentWeek,nextDayIndex:upcoming[0]?.dayIndex||0,
        nextTitle:upcoming[0]?.title||'',upcoming,weekChoices,currentWeek,
        complete:incomplete.length===0,
      }
    }

    if(key.startsWith('classic:')){
      const programId=key.slice(8)
      const program=programs[programId]
      if(!program?.weeksCount)return null
      const slots=[]
      for(let programWeek=1;programWeek<=Number(program.weeksCount);programWeek++){
        lifts.forEach((liftName,dayIndex)=>{
          const workoutPlan=getProgramWeek(programId,programWeek,liftName)
          const mainPrescription=(workoutPlan.main||[]).map(set=>(set.pctLabel||set.pct+'%')+' × '+set.reps).join(', ')
          const exercises=[{name:liftName,prescription:mainPrescription||'Main work'}]
          if(workoutPlan.secondary?.title)exercises.push({name:workoutPlan.secondary.label||'Supplemental',prescription:workoutPlan.secondary.title})
          const slot={
            week:programWeek,dayIndex,lift:liftName,title:liftName+' Day',matchDay:liftName,
            note:workoutPlan.phase||'',exercises,
            trackingWorkoutKey:`${key}|w${programWeek}|${liftName.toLowerCase()}`,
          }
          slot.completed=trackRows.some(row=>rowMatchesSlot(row,slot))
          slots.push(slot)
        })
      }
      const incomplete=slots.filter(slot=>!slot.completed)
      const completedCount=slots.length-incomplete.length
      const currentWeek=incomplete[0]?.week||Number(program.weeksCount)
      const weekChoices=slots.filter(slot=>slot.week===currentWeek)
      const upcoming=incomplete.slice(0,3)
      return {
        kind:'classic',key,ownerUserId:track.user_id,trackingId:track.id,startedAt:track.started_at,programId,name:program.name,
        category:'Strength',durationLabel:'',
        completed:completedCount,total:slots.length,
        completedToday:workoutsToday>0,workoutsToday,
        nextWeek:upcoming[0]?.week||currentWeek,nextDayIndex:upcoming[0]?.dayIndex||0,
        nextLift:upcoming[0]?.lift||lifts[0],nextTitle:upcoming[0]?.title||'',
        upcoming,weekChoices,currentWeek,complete:incomplete.length===0,
      }
    }

    return null
  }

  useEffect(() => {
    const dismissKeyboard = event => {
      const target=event.target
      if(!(target instanceof Element))return
      if(target.closest('input, textarea, select, button, a, label, [contenteditable="true"]'))return
      const active=document.activeElement
      if(active && ['INPUT','TEXTAREA','SELECT'].includes(active.tagName))active.blur()
    }
    document.addEventListener('pointerdown',dismissKeyboard)
    return ()=>document.removeEventListener('pointerdown',dismissKeyboard)
  },[])

  useEffect(() => {
    const prescribed=Boolean(plan.conditioning && plan.conditioning !== 'None' && !/^optional\b/i.test(String(plan.conditioning).trim()))
    setConditioningOpen(prescribed)
  },[workoutProgramId,week,lift])

  useEffect(() => {
    let mounted=true
    let authRevision=0
    // A delayed getSession result must never restore a user who just signed
    // out or switched accounts while the initial session read was in flight.
    supabase.auth.getSession().then(({data,error}) => {
      if(!mounted||authRevision!==0)return
      let nextSession=data?.session||null
      if(nextSession)saveOfflineSession(nextSession)
      else if(navigator.onLine===false||isOfflineError(error))nextSession=readOfflineSession()
      setWorksetAccountOwner(!nextSession?.access_token||(deletionPreviewEnabled&&nextSession.access_token!==verifiedTokenRef.current)?null:nextSession?.user?.id)
      setSession(nextSession)
      setAuthLoading(false)
    }).catch(error=>{
      if(!mounted||authRevision!==0)return
      const recoveredSession=navigator.onLine===false||isOfflineError(error)?readOfflineSession():null
      setWorksetAccountOwner(!recoveredSession?.access_token||(deletionPreviewEnabled&&recoveredSession.access_token!==verifiedTokenRef.current)?null:recoveredSession?.user?.id)
      setSession(recoveredSession)
      setAuthLoading(false)
    })
    const {data:listener} = supabase.auth.onAuthStateChange((event,nextSession) => {
      if(!mounted)return
      // A null initial notification can precede the result (and error) of
      // getSession. Let that authoritative read distinguish a missing session
      // from a failed network/storage recovery. Never ignore SIGNED_OUT.
      if(event==='INITIAL_SESSION'&&!nextSession)return
      authRevision++
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      if(event==='SIGNED_OUT'){
        if(deletionPreviewEnabled){revokeRemoteAccess();clearLocalAccess()}
        // An explicit sign-out must not reauthenticate through the offline
        // session mirror, even when Android has no network connection.
        writeMessageDrafts(readOfflineSession()?.user?.id,{})
        clearNavigationMirror()
        clearOfflineSession()
        setWorksetAccountOwner(null)
        setSession(null)
        setAuthLoading(false)
        return
      }
      if(deletionPreviewEnabled&&nextSession?.access_token!==verifiedTokenRef.current)revokeRemoteAccess()
      if(nextSession)saveOfflineSession(nextSession)
      const resolvedSession=nextSession || (navigator.onLine===false?readOfflineSession():null)
      setWorksetAccountOwner(!resolvedSession?.access_token||(deletionPreviewEnabled&&resolvedSession.access_token!==verifiedTokenRef.current)?null:resolvedSession?.user?.id)
      setSession(resolvedSession)
      setAuthLoading(false)
    })
    // A cold offline restart may recover only the tokenless session mirror.
    // Re-read Supabase's real session on reconnect; never promote the mirror
    // to remote authorization. Ignore a delayed result after account change.
    const reconnect=async()=>{
      if(!rawSessionRef.current?.offline||rawSessionRef.current.access_token||navigator.onLine===false)return
      const revision=authRevision
      try{
        const {data,error}=await supabase.auth.getSession()
        if(!mounted||authRevision!==revision||error||!data?.session?.access_token)return
        const next=data.session
        if(rawSessionRef.current?.user?.id!==next.user?.id||rawSessionRef.current?.access_token)return
        if(deletionPreviewEnabled)revokeRemoteAccess()
        setWorksetAccountOwner(deletionPreviewEnabled?null:next.user.id)
        saveOfflineSession(next)
        setSession(next)
      }catch{/* remain locked for remote access; local drafts stay saved */}
    }
    window.addEventListener('online',reconnect)
    window.addEventListener('focus',reconnect)
    let appResume=null
    if(Capacitor.isNativePlatform())NativeApp.addListener('appStateChange',({isActive})=>{if(mounted&&isActive)void reconnect()}).then(handle=>{if(mounted)appResume=handle;else void handle.remove()}).catch(()=>{})
    return () => {
      mounted=false
      void appResume?.remove()
      window.removeEventListener('online',reconnect)
      window.removeEventListener('focus',reconnect)
      listener.subscription.unsubscribe()
    }
  },[])

  useEffect(()=>{
    const userId=session?.user?.id
    let cancelled=false
    let syncing=false
    const refreshStatus=()=>setOfflineStatus(v=>{
      const counts=getPendingOfflineSummary(userId)
      const sameOwner=v.owner===userId
      return {...v,...counts,owner:userId,online:navigator.onLine!==false,syncing:sameOwner&&navigator.onLine!==false&&v.syncing,error:sameOwner&&counts.pending?v.error:null,errorCode:sameOwner&&counts.pending?v.errorCode:null,ready:true}
    })
    const sync=async()=>{
      if(syncing)return
      syncing=true
      try{
        await hydrateOfflineQueue()
        if(cancelled)return
        refreshStatus()
        if(!userId||localOnly||!rawSessionRef.current?.access_token||rawSessionRef.current?.user?.id!==userId||navigator.onLine===false)return
        const pending=getPendingOfflineCount(userId)
        // A foreground check with no queued writes should not flash a syncing toast.
        if(pending>0)setOfflineStatus(v=>({...v,online:true,syncing:true,pending}))
        const result=await syncOfflineQueue(supabase,userId)
        if(!cancelled){if(result.error)recordDiagnostic('sync',result.error?.name);setOfflineStatus({online:navigator.onLine!==false,syncing:false,...getPendingOfflineSummary(userId),owner:userId,error:typeof result.error==='string'?result.error:result.error?.message||null,errorCode:result.error?.code||null,ready:true})}
      }catch(error){
        if(!cancelled)setOfflineStatus(v=>({...v,syncing:false,error:error?.message||'Sync unavailable'}))
      }finally{syncing=false}
    }
    const onOnline=()=>{refreshStatus();void sync()}
    const onManualRetry=()=>sync()
    const onOffline=()=>refreshStatus()
    const onQueue=event=>{
      refreshStatus()
      const detail=event.detail
      if(detail?.settled&&detail.userId===userId&&!cancelled)setOfflineStatus(v=>({...v,...getPendingOfflineSummary(userId),owner:userId,error:detail.error||null,errorCode:detail.errorCode||null,syncing:false}))
    }
    const onVisible=()=>{if(document.visibilityState==='visible')sync()}
    window.addEventListener('online',onOnline)
    window.addEventListener('workset:retry-offline-sync',onManualRetry)
    window.addEventListener('offline',onOffline)
    window.addEventListener('workset:offline-change',onQueue)
    window.addEventListener('focus',onVisible)
    document.addEventListener('visibilitychange',onVisible)
    const retry=setInterval(()=>{if(userId&&navigator.onLine!==false&&getPendingOfflineCount(userId)>0)sync()},45000)
    sync()
    return()=>{
      cancelled=true
      clearInterval(retry)
      window.removeEventListener('online',onOnline)
      window.removeEventListener('workset:retry-offline-sync',onManualRetry)
      window.removeEventListener('offline',onOffline)
      window.removeEventListener('workset:offline-change',onQueue)
      window.removeEventListener('focus',onVisible)
      document.removeEventListener('visibilitychange',onVisible)
    }
  },[session?.user?.id,Boolean(session?.access_token),localOnly])

  useEffect(() => {
    if(!session?.user||!isAdmin||localOnly){setFeedbackUnread(0);setFeedbackToast(null);return}
    const owner=session.user.id
    let mounted=true
    supabase.from('feedback_submissions').select('*',{count:'exact',head:true}).eq('status','new').then(({count,error})=>{
      if(mounted&&adminIdentityRef.current===owner&&!error)setFeedbackUnread(count||0)
    })
    const channel=supabase.channel('workoutboard-admin-feedback')
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'feedback_submissions'},payload=>{
        if(!mounted||adminIdentityRef.current!==owner)return
        const row=payload.new
        setFeedbackUnread(v=>v+1)
        setFeedbackToast(row)
      }).subscribe()
    return ()=>{mounted=false;supabase.removeChannel(channel)}
  },[session?.user?.id,isAdmin])

  const loadOpenSession = async (userId,isCurrent=()=>true) => {
    if(navigator.onLine===false||localOnly||!rawSessionRef.current?.access_token||workoutReadOwnerRef.current!==userId)return
    const {data:memberships,error} = await supabase
      .from('session_participants')
      .select('session_id,joined_at')
      .eq('user_id',userId)
      .order('joined_at',{ascending:false})
      .limit(10)

    if(!isCurrent()||workoutReadOwnerRef.current!==userId)return
    if(error||navigator.onLine===false||!memberships?.length)return

    const ids = memberships.map(item => item.session_id)
    const {data:sessions} = await supabase
      .from('shared_sessions')
      .select('*')
      .in('id',ids)
      .eq('status','open')
      .order('created_at',{ascending:false})
      .limit(1)

    if(!isCurrent()||workoutReadOwnerRef.current!==userId)return
    if (navigator.onLine!==false&&sessions?.[0]&&!selectedSharedSessionRef.current) setActiveSession(sessions[0])
  }

  useEffect(() => {
    if (!session?.user) return
    let cancelled = false

    const userId = session.user.id
    const startupController=new AbortController()
    const onStartupOffline=()=>startupController.abort()
    window.addEventListener('offline',onStartupOffline)
    const load = async () => {
      setDataLoading(true)
      setStartupError('')
      ++trackingReadGuard.current;++plannedReadGuard.current
      recoveredStartupOwner.current=null
      const today = localDateKey()
      const previousDay=previousLocalDateKey()
      const storedCache=readOfflineState(userId,'app-core',null)
      const cached=storedCache||{}
      const restoreCached=()=>{
        classicHistoryKnownRef.current=false
        const cancelledIds=cancelledWorkoutIds(userId)
        const opts={preferredId:getActiveWorkoutId(userId),cancelledIds,
          cancelledBefore:getWorkoutCancellationBarrier(userId)}
        const recovered=reconcileCachedWorkouts(userId,cached,today,opts)
        if(!storedCache&&!recovered.plannedToday&&!recovered.resumeStandalonePlan&&!recovered.completedTrainingSessions.length)return false
        setProfile(cached.profile||null)
        setActiveProgram(cached.activeProgram||'andy-hybrid-12')
        setWeek(cached.week||1)
        setLift(cached.lift||'Squat')
        setHistory(cached.history||[])
        const cachedPlan=recovered.plannedToday
        const resumable=selectWorkoutToRestore(cachedPlan?[cachedPlan]:[],opts)
        setPlannedToday(resumable)
        setResumeStandalonePlan(resumable?.workout?.standalone?null:
          selectWorkoutToRestore(recovered.resumeStandalonePlan?[recovered.resumeStandalonePlan]:[],opts))
        setTrackedProgramsInfo(cached.trackedProgramsInfo||[])
        setProgramListConfirmed(cached.programListConfirmed===true)
        setTrackedTodayInfo(cached.trackedTodayInfo||null)
        setTodayCompletedWorkouts(recovered.todayCompletedWorkouts)
        setCompletedTrainingSessions(recovered.completedTrainingSessions)
        setTogetherTracking(cached.togetherTracking||[])
        updateImportedPrograms(cached.importedProgramRows||[])
        const savedStrength=readOfflineState(userId,'strength-revisions-v1',null)
        const pendingOne=pendingUpsertsForTable(userId,'one_rep_maxes').at(-1)
        const pendingTraining=pendingUpsertsForTable(userId,'training_maxes').at(-1)
        const bases={one:pendingOne?diaryBaseRevision(pendingOne):savedStrength?.values?savedStrength.one:{kind:'unknown'},training:pendingTraining?diaryBaseRevision(pendingTraining):savedStrength?.values?savedStrength.training:{kind:'unknown'}}
        strengthBasesRef.current.set(userId,bases)
        latestOneRmsRef.current=pendingOne?{Squat:pendingOne.squat??'',Bench:pendingOne.bench??'',Deadlift:pendingOne.deadlift??'',Press:pendingOne.press??''}:savedStrength?.values||cached.oneRepMaxes||defaultOneRms
        oneRmSaveCoordinatorsRef.current.get(userId)?.rebase(latestOneRmsRef.current)
        setOneRepMaxes(latestOneRmsRef.current)
        recoveredStartupOwner.current=userId
        setLoadedDataOwner(userId)
        setDataLoading(false)
        return true
      }
      if(navigator.onLine===false||!session.access_token||localOnly){
        tokenlessStartupOwner.current=!session.access_token?userId:null
        await capturePendingWorkoutReads(userId).catch(()=>{})
        if(cancelled)return
        if(!restoreCached())setStartupError('No saved workout data is available offline. Reconnect and try again.')
        return
      }
      try{
      const before=await capturePendingWorkoutReads(userId)
      if(cancelled)return
      if(navigator.onLine===false||startupController.signal.aborted){
        if(!restoreCached())setStartupError('No saved workout data is available offline. Reconnect and try again.')
        return
      }
      const [{data:profileData,error:profileError},{data:oneRmData,error:oneRmError},{data:tmData,error:tmError},{data:logsData,error:logsError},{data:todayPlans,error:plansError},{data:overnightPlans,error:overnightError},{data:trackingData,error:trackingError},{data:flexCompleted,error:historyError},{data:libraryRows,error:libraryError}] = await readStartupBatch(signal=>Promise.all([
        supabase.from('profiles').select('*').eq('id',userId).single().abortSignal(signal),
        supabase.from('one_rep_maxes').select('*').eq('user_id',userId).maybeSingle().abortSignal(signal),
        supabase.from('training_maxes').select('*').eq('user_id',userId).maybeSingle().abortSignal(signal),
        supabase.from('workout_logs').select('*').eq('user_id',userId).order('updated_at',{ascending:false}).abortSignal(signal),
        supabase.from('planned_workouts').select('*').eq('user_id',userId).eq('scheduled_date',today).in('status',['planned','started']).order('created_at').abortSignal(signal),
        supabase.from('planned_workouts').select('*').eq('user_id',userId).eq('scheduled_date',previousDay).eq('status','started').limit(20).abortSignal(signal),
        supabase.from('user_program_tracking').select('*').eq('user_id',userId).eq('status','tracking').order('updated_at',{ascending:false}).abortSignal(signal),
        supabase.from('training_sessions').select('id,planned_workout_id,title,program,week,primary_lift,workout,session_date,completed_at,total_volume,estimated_1rm,legacy_log_id').eq('user_id',userId).not('completed_at','is',null).order('completed_at',{ascending:false}).limit(1000).abortSignal(signal),
        supabase.from('program_library').select('id,owner_user_id,name,description,status,weeks_count,plan').eq('owner_user_id',userId).eq('status','active').abortSignal(signal),
      ].map(read=>Promise.resolve(read).then(result=>{if(isOfflineError(result?.error))throw result.error;return result}))),{signal:startupController.signal})

      // Captive portals and interrupted connections can report navigator.onLine=true.
      // Never replace a usable recovery snapshot with empty failed network reads.
      if(cancelled)return
      // A failed core workout read is not an empty workout history. Keep the last
      // usable snapshot on HTTP/server failures as well as network exceptions.
      if(!confirmedReadRows([{data:todayPlans,error:plansError},{data:overnightPlans,error:overnightError},{data:trackingData,error:trackingError},{data:flexCompleted,error:historyError},{data:libraryRows,error:libraryError},{data:logsData,error:logsError}])||(profileError&&(storedCache?.profile||profileError.code!=='PGRST116'))){
        if(!restoreCached())setStartupError('Could not load your workouts. Check your connection and try again.')
        return
      }

      const savedMetaOneRms=session.user.user_metadata?.one_rep_maxes
      const pendingStrength=(await readOwnedRecoveryQueue(userId)).filter(op=>['one_rep_maxes','training_maxes'].includes(op.table))
      if(cancelled)return
      const pendingOne=pendingStrength.find(op=>op.table==='one_rep_maxes')?.payload
      const pendingTraining=pendingStrength.find(op=>op.table==='training_maxes')?.payload
      const strengthBases={one:pendingOne?diaryBaseRevision(pendingOne):oneRmError?{kind:'unknown'}:diaryBaseRevision(oneRmData),training:pendingTraining?diaryBaseRevision(pendingTraining):tmError?{kind:'unknown'}:diaryBaseRevision(tmData)}
      strengthBasesRef.current.set(userId,strengthBases)
      const displayedOne=pendingOne||oneRmData
      const loadedOneRms=displayedOne ? {
        Squat:displayedOne.squat ?? '',
        Bench:displayedOne.bench ?? '',
        Deadlift:displayedOne.deadlift ?? '',
        Press:displayedOne.press ?? '',
      } : savedMetaOneRms&&typeof savedMetaOneRms==='object' ? {
        Squat:savedMetaOneRms.Squat ?? '',
        Bench:savedMetaOneRms.Bench ?? '',
        Deadlift:savedMetaOneRms.Deadlift ?? '',
        Press:savedMetaOneRms.Press ?? '',
      } : tmData ? {
        Squat:tmData.squat==null?'':round2(Number(tmData.squat)/.85),
        Bench:tmData.bench==null?'':round2(Number(tmData.bench)/.85),
        Deadlift:tmData.deadlift==null?'':round2(Number(tmData.deadlift)/.85),
        Press:tmData.press==null?'':round2(Number(tmData.press)/.85),
      } : defaultOneRms
      writeOfflineState(userId,'strength-revisions-v1',{...strengthBases,values:loadedOneRms})

      if (cancelled) return
      updateImportedPrograms(libraryRows||[])

      classicHistoryKnownRef.current=!logsError
      const rows = logsData || []
      const profileProgram = profileData?.active_program
      const metaProgram = session.user.user_metadata?.active_program
      const latestProgram = rows[0]?.program ? dbNameToProgram[rows[0].program] : null
      const chosenProgram = programs[profileProgram] ? profileProgram : programs[metaProgram] ? metaProgram : latestProgram || 'andy-hybrid-12'
      const chosen = programs[chosenProgram]
      const currentWeek = Math.min(profileData?.current_week || 1,chosen.weeksCount)

      setProfile(profileData)
      setActiveProgram(chosenProgram)
      setWeek(currentWeek)
      setHistory(rows)

      const carried=(overnightPlans||[]).filter(row=>isOvernightCardioToResume(row,previousDay,today))
      const merged=mergePendingWorkoutReads(userId,{activeRows:[...(todayPlans||[]),...carried],completedRows:flexCompleted||[],today,preferredId:getActiveWorkoutId(userId),before})
      const effectiveCompleted=merged.completedRows
      const activeSupportedTracks=(trackingData||[])
        .filter(row=>/^(archive|classic|custom):/.test(String(row.program_key||'')))
        .sort((a,b)=>new Date(a.started_at)-new Date(b.started_at))
      const activeArchiveTracks=activeSupportedTracks.filter(row=>/^(archive|custom):/.test(String(row.program_key||'')))
      const multipleTrackedPrograms=activeSupportedTracks.length>1
      const workoutsToday=effectiveCompleted.filter(row=>(row.session_date||localDateKey(row.completed_at))===today).length
      const activeTrackKeys=new Set(activeArchiveTracks.map(row=>row.program_key))
      const cancelledIds=cancelledWorkoutIds(userId)
      const activeRows=merged.activeRows.filter(row=>isOpenWorkout(row,cancelledIds))
      const eligible=row=>row.workout?.standalone ||
        row.workout?.started_explicitly ||
        row.workout?.scheduled_explicitly ||
        plannedWorkoutHasProgress(row) ||
        !row.workout?.tracking_program_key
      const resolvedTodayPlan=selectWorkoutToRestore(activeRows,{
        preferredId:getActiveWorkoutId(userId),
        cancelledIds,cancelledBefore:getWorkoutCancellationBarrier(userId),eligible
      })
      // An explicitly started Walk remains the active workout after refresh.
      const standaloneRows=activeRows.filter(row=>row.workout?.standalone&&!row.workout?.tracking_program_key)
      const progressedStandalone=[...standaloneRows].reverse().find(row=>
        row.id!==resolvedTodayPlan?.id&&standaloneWorkoutHasUserProgress(row)
      )||null
      setResumeStandalonePlan(resolvedTodayPlan?.workout?.standalone?null:progressedStandalone)
      const emptyStandalone=standaloneRows.filter(row=>
        row.id!==resolvedTodayPlan?.id&&!merged.pendingPlanIds.has(row.id)&&!standaloneWorkoutHasUserProgress(row)
      )
      // Obsolete rows are excluded from the selected workout. Do not block startup on cleanup.
      if(resolvedTodayPlan?.status==='started')setActiveWorkoutId(userId,resolvedTodayPlan.id)

      const trackInfos=activeSupportedTracks
        .map(track=>buildTrackedProgramInfo(track,effectiveCompleted,today))
        .filter(Boolean)
      // Tracked-program workouts are no longer auto-created on Today load.
      // The next program day is only instantiated after the user explicitly taps Start.
      const staleAutoRows=(todayPlans||[]).filter(row=>
        !merged.pendingPlanIds.has(row.id)&&row.workout?.tracking_program_key &&
        !row.workout?.started_explicitly &&
        !row.workout?.scheduled_explicitly &&
        !plannedWorkoutHasProgress(row) &&
        (row.status==='planned'||row.status==='started')
      )
      // Maintenance is best-effort and guarded by the row's original revision.
      // Never skip a workout that another device has started or edited.

      setPlannedToday(resolvedTodayPlan)
      setTrackedProgramsInfo(trackInfos)
      setProgramListConfirmed(true)
      setTrackedTodayInfo(trackInfos[0]||null)
      setTodayCompletedWorkouts(effectiveCompleted.filter(row=>(row.session_date||localDateKey(row.completed_at))===today))
      setCompletedTrainingSessions(effectiveCompleted)
      setTogetherTracking(trackingData || [])

      latestOneRmsRef.current=loadedOneRms
      oneRmSaveCoordinatorsRef.current.get(userId)?.rebase(loadedOneRms)
      setOneRepMaxes(loadedOneRms)

      const completed = new Set(rows.filter(r => r.program === chosen.dbName && r.week === currentWeek && r.completed_at).map(r => r.lift))
      setLift(lifts.find(x => !completed.has(x)) || 'Press')
      if(cancelled)return
      recoveredStartupOwner.current=null
      tokenlessStartupOwner.current=null
      setLoadedDataOwner(userId)
      setDataLoading(false)
      const obsolete=new Map([...emptyStandalone,...staleAutoRows].filter(row=>row.id!==resolvedTodayPlan?.id&&row.updated_at&&row.user_id===userId).map(row=>[row.id,row]))
      for(const row of obsolete.values()){
        if(cancelled||workoutReadOwnerRef.current!==userId)break
        void Promise.resolve(supabase.from('planned_workouts').update({status:'skipped',updated_at:new Date().toISOString()}).eq('id',row.id).eq('user_id',userId).eq('status',row.status).eq('updated_at',row.updated_at)).catch(()=>{})
      }
      }catch(error){
        if(cancelled||workoutReadOwnerRef.current!==userId)return
        if(!restoreCached())setStartupError('Could not load your workouts. Check your connection and try again.')
      }
    }

    void load().catch(()=>{if(!cancelled)setStartupError('Could not load your workouts. Try again.')})
    return () => { cancelled = true; startupController.abort();window.removeEventListener('offline',onStartupOffline) }
  },[session?.user?.id,startupRetry])

  useEffect(()=>{
    if(!session?.user||dataLoading)return
    writeOfflineState(session.user.id,'app-core',{
      profile,
      activeProgram,
      week,
      lift,
      history:(history||[]).slice(0,150),
      plannedToday,
      resumeStandalonePlan,
      trackedProgramsInfo,
      programListConfirmed,
      trackedTodayInfo,
      todayCompletedWorkouts:(todayCompletedWorkouts||[]).slice(0,25),
      completedTrainingSessions:(completedTrainingSessions||[]).slice(0,250),
      togetherTracking,
      importedProgramRows,
      oneRepMaxes,
    })
  },[session?.user?.id,dataLoading,profile,activeProgram,week,lift,history,plannedToday,resumeStandalonePlan,trackedProgramsInfo,programListConfirmed,trackedTodayInfo,todayCompletedWorkouts,completedTrainingSessions,togetherTracking,importedProgramRows,oneRepMaxes])

  const plannedWorkoutHasProgress = row => {
    const workout=row?.workout||{}
    const exerciseProgress=(workout.exercises||[]).some(item=>{
      if(item.done || String(item.result||'').trim() || Number(item.load||0))return true
      return (item.setProgress||[]).some(set=>set.done)
    })
    const conditioning=workout.metcon||{}
    const conditioningProgress=Boolean(
      conditioning.format || conditioning.name || conditioning.activity || conditioning.duration ||
      conditioning.workTime || conditioning.restTime || conditioning.interval || conditioning.time ||
      conditioning.rounds || conditioning.reps || conditioning.distance || conditioning.calories
    )
    return exerciseProgress || conditioningProgress || Boolean(String(workout.note||'').trim())
  }

  // A release never interrupts a live workout or erases unsynced changes.
  const updateBlocked=Boolean(
    !offlineStatus.ready||!offlineStatus.online||offlineStatus.syncing||offlineStatus.pending>0||
    (plannedToday&&(plannedToday.status==='started'||plannedWorkoutHasProgress(plannedToday)))||
    (sharedWorkoutActive&&activeSession&&!log.complete)
  )
  const refreshWorkset=()=>{
    if(updateBlocked)return
    // Keep the current navigation entry, workout detail and Progress section.
    // The service worker already prefers network responses and has versioned caches.
    window.history.replaceState({
      ...(window.history.state||{}),worksetApp:true,
      tab:activeTab,progressSection:progressStartSection,
      workoutId:activeTab==='history'?historyWorkoutId:null,
      historyFromProgress:historyOpenedFromProgress,
    },'',window.location.href)
    window.location.reload()
  }

  const standaloneWorkoutHasUserProgress = row => {
    const workout=row?.workout||{}
    const exerciseProgress=(workout.exercises||[]).some(item=>{
      if(item.done || String(item.result||'').trim() || Number(item.load||0))return true
      return (item.setProgress||[]).some(set=>set.done || Number(set.weight||0) || Number(set.actualReps||0))
    })
    const conditioning=workout.metcon||{}
    const conditioningProgress=Boolean(
      String(conditioning.duration||'').trim() ||
      String(conditioning.workTime||'').trim() ||
      String(conditioning.restTime||'').trim() ||
      String(conditioning.interval||'').trim() ||
      String(conditioning.time||'').trim() ||
      String(conditioning.distance||'').trim() ||
      Number(conditioning.rounds||0) ||
      Number(conditioning.reps||0) ||
      Number(conditioning.calories||0)
    )
    const timerProgress=Number(workout.quick_timer_elapsed_seconds||0)>0 || Boolean(workout.quick_timer_started_at)
    return exerciseProgress || conditioningProgress || timerProgress || Boolean(String(workout.note||'').trim())
  }

  const refreshTrackedProgramsInfo = async () => {
    const initial=todayRefreshRef.current
    const saved=()=>todayRefreshRef.current?.owner===initial?.owner?todayRefreshRef.current.trackedProgramsInfo:[]
    if(!session?.user||!initial?.token||initial.localOnly||initial.dataLoading||navigator.onLine===false)return saved()
    const userId=session.user.id
    if(initial.owner!==userId)return []
    const revision=++trackingReadGuard.current
    const current=()=>{const now=todayRefreshRef.current;return revision===trackingReadGuard.current&&now.owner===userId&&now.token===initial.token&&!now.dataLoading&&!now.localOnly&&navigator.onLine!==false&&now.trackedProgramsInfo===initial.trackedProgramsInfo&&now.completedTrainingSessions===initial.completedTrainingSessions}
    try{
      const today=localDateKey()
      const before=await capturePendingWorkoutReads(userId)
      if(!current())return saved()
      const results=await readStartupBatch(signal=>Promise.all([
        supabase.from('user_program_tracking').select('*').eq('user_id',userId).eq('status','tracking').order('started_at').abortSignal(signal),
        supabase.from('training_sessions').select('id,planned_workout_id,title,program,week,primary_lift,workout,session_date,completed_at,total_volume,estimated_1rm,legacy_log_id')
          .eq('user_id',userId).not('completed_at','is',null).order('completed_at',{ascending:false}).limit(1000).abortSignal(signal),
        supabase.from('program_library').select('id,owner_user_id,name,description,status,weeks_count,plan').eq('owner_user_id',userId).eq('status','active').abortSignal(signal),
      ]))
      // Only a confirmed successful empty response can clear saved programs.
      if(!current()||!confirmedReadRows(results))return saved()
      const [trackingRows,completedRows,libraryRows]=results.map(r=>r.data)
      const effectiveCompleted=mergePendingWorkoutReads(userId,{completedRows,today,before}).completedRows
      updateImportedPrograms(libraryRows)
      const activeSupportedTracks=trackingRows.filter(row=>/^(archive|classic|custom):/.test(String(row.program_key||'')))
      const infos=activeSupportedTracks.map(track=>buildTrackedProgramInfo(track,effectiveCompleted,today)).filter(Boolean)
      setTrackedProgramsInfo(infos)
      setProgramListConfirmed(true)
      setTrackedTodayInfo(infos[0]||null)
      setTogetherTracking(trackingRows)
      setCompletedTrainingSessions(effectiveCompleted)
      return infos
    }catch{return saved()}
  }

  const activatePlannedWorkout = data => {
    setWorkoutStartError('')
    setCompletionSummary(null)
    setExtraWorkoutOpen(false)
    setNextDayPreviewOpen(false)
    setProgramPreviewChoiceKey('')
    setPlannedBackCancelRequest(0)
    setPendingWorkoutStart(null)
    plannedTodayRef.current=data
    setActiveWorkoutId(session?.user?.id,data?.id)
    setPlannedToday(data)
    if(resumeStandalonePlan?.id===data?.id)setResumeStandalonePlan(null)
    const state=window.history.state||{}
    if(!state.worksetWorkout || state.workoutId!==data?.id){
      const url=new URL(window.location.href)
      url.hash='workout-'+(data?.id||'active')
      const {worksetFreeWorkout,worksetFreeRoute,...base}=state
      const next={...base,worksetApp:true,tab:'today',worksetWorkout:true,workoutId:data?.id||null}
      if(worksetFreeWorkout)window.history.replaceState(next,'',url.toString())
      else window.history.pushState(next,'',url.toString())
    }
    window.scrollTo({top:0,behavior:'smooth'})
  }

  const createPlannedWorkout = async payload => {
    if(!session?.user)return {data:null,error:new Error('Sign in required.')}
    const now=new Date().toISOString()
    const row={
      id:offlineUuid(),
      user_id:session.user.id,
      created_at:now,
      updated_at:now,
      ...payload,
    }
    return upsertOfflineFirst(supabase,{
      userId:session.user.id,
      table:'planned_workouts',
      payload:row,
      onConflict:'id',
      dedupeKey:'planned:'+row.id,
      baseRevision:{kind:'insert'},
      select:true,
      single:true,
    })
  }

  const startTrackedWorkout = async (trackInfo=trackedTodayInfo,{confirmed=false,selectedWorkout=null}={}) => {
    if(!session?.user || !trackInfo || trackInfo.complete)return
    const chosenWorkout=selectedWorkout||trackInfo.upcoming?.[0]
    if(!chosenWorkout)return
    if((trackInfo.workoutsToday||todayCompletedWorkouts.length||0)>0 && !confirmed){
      setPendingWorkoutStart({kind:'program',trackingKey:trackInfo.key,workoutKey:chosenWorkout.trackingWorkoutKey,label:chosenWorkout.title||'program workout'})
      return
    }
    if(trackInfo.kind==='classic'){
      const programId=trackInfo.programId
      const nextWeek=chosenWorkout.week||trackInfo.nextWeek||1
      const nextLift=chosenWorkout.lift||trackInfo.nextLift||lifts[chosenWorkout.dayIndex]||'Squat'
      const today=localDateKey()
      const plannedPayload=makePlannedFromClassic(
        programId,nextWeek,nextLift,today,oneRepMaxes,
        trackInfo.key,chosenWorkout.trackingWorkoutKey
      )
      const {data,error}=await createPlannedWorkout(plannedPayload)
      if(error){setWorkoutStartError(error.message);return}
      setActiveProgram(programId)
      setWeek(nextWeek)
      setLift(nextLift)
      setTrackedTodayInfo(trackInfo)
      activatePlannedWorkout(data)
      return
    }
    const program=trackInfo.kind==='imported'
      ?importedProgramsRef.current[trackInfo.key]
      :archiveProgramById[trackInfo.archiveId]
    const next=chosenWorkout
    if(!program?.getWeek || !next)return
    const today=localDateKey()
    let baselineOneRms=oneRepMaxes
    if(program.id===ORIGINAL_CHALLENGE_ID){
      const {data:track,error:trackError}=await supabase.from('user_program_tracking')
        .select('program_version_id').eq('id',trackInfo.trackingId)
        .eq('user_id',session.user.id).maybeSingle()
      if(trackError){setWorkoutStartError('Could not verify program baseline: '+trackError.message);return}
      if(track?.program_version_id){
        const {data:version,error:versionError}=await supabase.from('program_versions')
          .select('snapshot').eq('id',track.program_version_id)
          .eq('user_id',session.user.id).maybeSingle()
        if(versionError){setWorkoutStartError('Could not load original program maxes: '+versionError.message);return}
        const stored=version?.snapshot?.starting_one_rms
        if(stored&&Object.keys(stored).length===4){
          baselineOneRms=stored
        }else{
          // Runs started before source baselines were introduced must be
          // locked once, rather than rereading changed global 1RMs every week.
          const recovered=originalChallengeStartingMaxes(oneRepMaxes)
          if(Object.keys(recovered).length!==4){
            setWorkoutStartError('Set all four 1RMs to restore this older Original Challenge program run.')
            return
          }
          const {error:saveError}=await supabase.from('program_versions')
            .update({snapshot:{...(version?.snapshot||{}),starting_one_rms:recovered}})
            .eq('id',track.program_version_id).eq('user_id',session.user.id)
          if(saveError){setWorkoutStartError('Could not lock the original 1RM baseline: '+saveError.message);return}
          baselineOneRms=recovered
        }
      }
    }
    let plannedPayload
    try {
      plannedPayload=trackInfo.kind==='imported'
        ?makePlannedFromImported(program,next.week,next.dayIndex,today,baselineOneRms)
        :makePlannedFromArchive(program,next.week,next.dayIndex,today,baselineOneRms)
    }catch(error){setWorkoutStartError(error?.message||'Could not build imported workout.');return}
    plannedPayload.status='started'
    plannedPayload.workout={...plannedPayload.workout,tracking_program_key:trackInfo.key,
      tracking_workout_key:next.trackingWorkoutKey,
      ...(program.id===ORIGINAL_CHALLENGE_ID?{
        challenge_starting_one_rms:originalChallengeStartingMaxes(baselineOneRms)}:{}),
      tracking_started_at:trackInfo.startedAt||null,started_explicitly:true}
    const {data,error}=await createPlannedWorkout(plannedPayload)
    if(error){setWorkoutStartError(error.message);return}
    setTrackedTodayInfo(trackInfo)
    activatePlannedWorkout(data)
  }

  const scheduleClassicWorkoutFromPlan = async ({programId,week:targetWeek,lift:targetLift,scheduledDate}) => {
    if(!session?.user)return {error:'Sign in to schedule a workout.'}
    if(!programs[programId]||!lifts.includes(targetLift))return {error:'That workout could not be scheduled.'}

    const activeTrack=trackedProgramsInfo.find(info=>info.kind==='classic'&&info.programId===programId)
    const trackingKey=activeTrack?.key||''
    const trackingWorkoutKey=trackingKey
      ? `${trackingKey}|w${Number(targetWeek)}|${String(targetLift).toLowerCase()}`
      : ''
    const payload=makePlannedFromClassic(
      programId,
      Number(targetWeek),
      targetLift,
      scheduledDate,
      oneRepMaxes,
      trackingKey,
      trackingWorkoutKey
    )
    payload.status='planned'
    payload.workout={...payload.workout,started_explicitly:false,scheduled_explicitly:true}

    const {data,error}=await createPlannedWorkout(payload)
    if(error)return {error:error.message}
    if(scheduledDate===localDateKey())await refreshPlannedToday()
    return {data}
  }

  const startStrengthBaseline = async (path='full',{confirmed=false,liftName=null}={}) => {
    if(!session?.user)return
    const pathLifts=path==='upper' ? ['Bench','Press']
      : path==='lower' ? ['Squat','Deadlift']
      : path==='single'&&liftName ? [liftName]
      : lifts
    const label=path==='upper'?'Upper-body strength baseline'
      : path==='lower'?'Lower-body strength baseline'
      : path==='single' ? (liftName+' strength baseline')
      : 'Full strength baseline'
    if((todayCompletedWorkouts.length||trackedTodayInfo?.workoutsToday||0)>0&&!confirmed){
      setPendingWorkoutStart({kind:'baseline',baselinePath:path,baselineLift:liftName,label})
      return
    }
    const exerciseName={Squat:'Back Squat',Bench:'Bench Press',Deadlift:'Deadlift',Press:'Overhead Press'}
    const exercises=pathLifts.map(mainLift=>({
      name:exerciseName[mainLift],
      prescription:'Ramp 5 / 3 / 2, then 4 test reps @ RPE 8.5-9',
      note:'Build gradually. The final set is 4 clean reps around RPE 8.5-9; stop before form breaks.',
      rest_seconds:240,
      strength_baseline_lift:mainLift,
      setProgress:[
        {set:1,reps:5,label:'5 easy',done:false,weight:''},
        {set:2,reps:3,label:'3 moderate',done:false,weight:''},
        {set:3,reps:2,label:'2 heavier',done:false,weight:''},
        {set:4,reps:4,label:'4 test @ RPE 8.5-9',done:false,weight:''},
      ],
    }))
    const today=localDateKey()
    const workout={
      version:2,type:'flexible',standalone:true,started_explicitly:true,
      strength_baseline:true,baseline_path:path,
      exercises,sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:'',
      conditioningEnabled:false,conditioning_prescribed:false,
      metcon:{name:'',format:'',activity:'',duration:'',workTime:'',restTime:'',interval:'',rounds:'',reps:'',time:'',distance:'',calories:'',scale:'Rx',intensity:'Easy'},
    }
    const {data,error}=await createPlannedWorkout({
      scheduled_date:today,title:label,
      source_program_name:'Strength Baseline',source_week:null,source_day:path,
      workout,status:'started',
    })
    if(error){setWorkoutStartError(error.message);return}
    activatePlannedWorkout(data)
    setActiveTab('today')
  }

  const startStandaloneWorkout = async (kind,{confirmed=false}={}) => {
    if(!session?.user)return
    const labels={free:'Free workout',walk:'Walk',run:'Run',bike:'Bike Ride',conditioning:'Conditioning / Metcon'}
    if(((todayCompletedWorkouts.length||0)+(trackedTodayInfo?.workoutsToday||0))>0 && !confirmed){
      setPendingWorkoutStart({kind,label:labels[kind]||'another workout'})
      return
    }
    const today=localDateKey()
    const metconBase={name:'',format:'',activity:'',duration:'',workTime:'',restTime:'',interval:'',rounds:'',reps:'',time:'',distance:'',calories:'',scale:'Rx',intensity:'Light'}
    const workout={
      version:2,type:'flexible',standalone:true,started_explicitly:true,
      quick_cardio:kind!=='free',
      quick_cardio_kind:kind!=='free'?kind:null,
      exercises:[],
      sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:'',
      conditioningEnabled:kind!=='free',
      conditioning_prescribed:kind!=='free',
      metcon:kind==='walk'?{...metconBase,format:'Easy cardio',activity:'Walk',intensity:'Light'}
        :kind==='run'?{...metconBase,format:'Easy cardio',activity:'Run',intensity:'Light'}
        :kind==='bike'?{...metconBase,format:'Easy cardio',activity:'Bike',intensity:'Light'}
        :metconBase,
    }
    const payload={
      user_id:session.user.id,
      scheduled_date:today,
      title:labels[kind]||'Additional workout',
      source_program_name:'Standalone workout',
      source_week:null,
      source_day:null,
      workout,
      status:'started',
    }
    const {data,error}=await createPlannedWorkout(payload)
    if(error){setWorkoutStartError(error.message);return}
    activatePlannedWorkout(data)
  }

  const startSmartWorkout=async(day,{confirmed=false}={})=>{
    if(!session?.user||smartStarting.current||(!day?.exercises?.length&&!day?.libraryWorkout))return false
    if(plannedToday?.status==='started'||sharedWorkoutActive){setWorkoutStartError('Finish or resume your active workout first.');return false}
    if(((todayCompletedWorkouts.length||0)+(trackedTodayInfo?.workoutsToday||0))>0&&!confirmed){
      closeFreeWorkout()
      setPendingWorkoutStart({kind:'smart',day,label:day.libraryWorkout?.title||'generated free workout'})
      return true
    }
    smartStarting.current=true
    try{
      const {data,error}=await createPlannedWorkout({scheduled_date:localDateKey(),title:day.title,source_program_name:day.libraryWorkout?.collection||'Generated free workout',source_week:null,source_day:null,workout:day.libraryWorkout?standaloneLibraryWorkout(day):standaloneSmartWorkout(day),status:'started'})
      if(error||!data){setWorkoutStartError(error?.message||'Could not start workout.');return false}
      setFreeWorkoutRoute(null);activatePlannedWorkout(data);setActiveTab('today');return true
    }finally{smartStarting.current=false}
  }
  const startReviewedWorkout=async(input,{confirmed=false,source='whiteboard'}={})=>{
    const owner=session?.user?.id
    const check=validateWod(input)
    if(!owner||!check.value||smartStarting.current)return false
    if(plannedTodayRef.current?.status==='started'||resumeStandalonePlan||sharedWorkoutActive){setWorkoutStartError('Finish or resume your active workout first.');return false}
    if(todayCompletedWorkouts.length&&!confirmed){
      const request=()=>setPendingWorkoutStart({kind:'reviewed-wod',day:check.value,label:check.value.title,source})
      if(source==='paste'&&freeRouteRef.current)closeFreeWorkout(request);else request()
      return true
    }
    smartStarting.current=true
    try{
      const {data,error}=await createPlannedWorkout({scheduled_date:localDateKey(),title:check.value.title,source_program_name:source==='paste'?'Imported workout':'Whiteboard workout',source_week:null,source_day:null,workout:standaloneReviewedWod(check.value),status:'started'})
      if(workoutReadOwnerRef.current!==owner)return false
      if(error||!data){setWorkoutStartError('Could not start the reviewed workout. Reconnect and try again.');return false}
      const activate=()=>{if(workoutReadOwnerRef.current!==owner)return;activatePlannedWorkout(data);setActiveTab('today')}
      if(source==='paste'&&freeRouteRef.current)closeFreeWorkout(activate);else activate()
      return true
    }finally{smartStarting.current=false}
  }
  const confirmPendingWorkout = async () => {
    const pending=pendingWorkoutStart
    if(!pending)return
    if(pending.kind==='program'){
      const track=trackedProgramsInfo.find(item=>item.key===pending.trackingKey)||trackedTodayInfo
      const selectedWorkout=[...(track?.weekChoices||[]),...(track?.upcoming||[])].find(item=>item.trackingWorkoutKey===pending.workoutKey)||track?.upcoming?.[0]
      await startTrackedWorkout(track,{confirmed:true,selectedWorkout})
    }else if(pending.kind==='baseline'){
      await startStrengthBaseline(pending.baselinePath,{confirmed:true,liftName:pending.baselineLift})
    }else if(pending.kind==='smart'){await startSmartWorkout(pending.day,{confirmed:true})}
    else if(pending.kind==='reviewed-wod'){setPendingWorkoutStart(null);await startReviewedWorkout(pending.day,{confirmed:true,source:pending.source})}
    else await startStandaloneWorkout(pending.kind,{confirmed:true})
  }

  const refreshPlannedToday = async ({background=false}={}) => {
    const initial=todayRefreshRef.current
    if(!session?.user||!initial?.token||initial.localOnly||initial.dataLoading||navigator.onLine===false)return
    const userId=session.user.id
    if(initial.owner!==userId||background&&(initial.plannedToday||initial.sharedWorkoutActive||initial.completionSummary))return
    const revision=++plannedReadGuard.current
    const current=()=>{const now=todayRefreshRef.current;return revision===plannedReadGuard.current&&now.owner===userId&&now.token===initial.token&&!now.dataLoading&&!now.localOnly&&navigator.onLine!==false&&now.plannedToday===initial.plannedToday&&plannedTodayRef.current===initial.plannedToday&&now.todayCompletedWorkouts===initial.todayCompletedWorkouts&&(!background||!now.sharedWorkoutActive&&!now.completionSummary)}
    try{
    const today = localDateKey()
    const before=await capturePendingWorkoutReads(userId)
    const previousDay=previousLocalDateKey()
    if(!current())return
    const results=await readStartupBatch(signal=>Promise.all([
      supabase.from('planned_workouts').select('*')
        .eq('user_id',session.user.id).eq('scheduled_date',today)
        .in('status',['planned','started']).order('created_at').abortSignal(signal),
      supabase.from('planned_workouts').select('*').eq('user_id',session.user.id).eq('scheduled_date',previousDay).eq('status','started').limit(20).abortSignal(signal),
      supabase.from('training_sessions').select('id,planned_workout_id,title,program,week,total_volume,session_date,completed_at,workout')
        .eq('user_id',session.user.id).eq('session_date',today).not('completed_at','is',null)
        .order('completed_at',{ascending:false}).abortSignal(signal),
      supabase.from('user_program_tracking').select('program_key')
        .eq('user_id',session.user.id).eq('status','tracking').abortSignal(signal)
    ]))
    if(!current()||!confirmedReadRows(results))return
    const [activePlans,overnightPlans,completedRows,activeTracking]=results.map(r=>r.data)
    const multipleTracks=(activeTracking||[]).filter(row=>/^(archive|classic):/.test(String(row.program_key||''))).length>1
    const cancelledIds=cancelledWorkoutIds(session.user.id)
    const eligible=row=>row.workout?.standalone ||
      row.workout?.started_explicitly || row.workout?.scheduled_explicitly ||
      plannedWorkoutHasProgress(row) || !row.workout?.tracking_program_key
    const carried=(overnightPlans||[]).filter(row=>isOvernightCardioToResume(row,previousDay,today))
    const merged=mergePendingWorkoutReads(userId,{activeRows:[...(activePlans||[]),...carried],completedRows:completedRows||[],today,preferredId:getActiveWorkoutId(userId)||plannedTodayRef.current?.id,before})
    const allActivePlans=merged.activeRows
    const effectiveCompleted=merged.completedRows.filter(row=>(row.session_date||localDateKey(row.completed_at))===today)
    let activePlan=selectWorkoutToRestore(allActivePlans,{
      preferredId:getActiveWorkoutId(session.user.id)||plannedTodayRef.current?.id,
      cancelledIds,cancelledBefore:getWorkoutCancellationBarrier(session.user.id),eligible
    })
    const standaloneRows=allActivePlans.filter(row=>
      isOpenWorkout(row,cancelledIds)&&row.workout?.standalone&&!row.workout?.tracking_program_key
    )
    const progressedStandalone=[...standaloneRows].reverse().find(row=>
      row.id!==activePlan?.id&&standaloneWorkoutHasUserProgress(row)
    )||null
    const emptyStandalone=standaloneRows.filter(row=>
      row.id!==activePlan?.id&&!merged.pendingPlanIds.has(row.id)&&!standaloneWorkoutHasUserProgress(row)
    )
    if(!background&&emptyStandalone.length){
      await Promise.all(emptyStandalone.filter(row=>row.updated_at).map(row=>supabase.from('planned_workouts').update({
        status:'skipped',updated_at:new Date().toISOString(),
      }).eq('id',row.id).eq('user_id',userId).eq('status',row.status).eq('updated_at',row.updated_at)))
    }
    if(!current())return
    const staleAutoPlans=multipleTracks
      ? (activePlans||[]).filter(row=>
          !merged.pendingPlanIds.has(row.id)&&row.workout?.tracking_program_key &&
          !row.workout?.started_explicitly &&
          !row.workout?.scheduled_explicitly &&
          !plannedWorkoutHasProgress(row)
        )
      : []
    if(!background&&staleAutoPlans.length)await Promise.all(staleAutoPlans.filter(row=>row.updated_at).map(row=>supabase.from('planned_workouts').update({status:'skipped',updated_at:new Date().toISOString()}).eq('id',row.id).eq('user_id',userId).eq('status',row.status).eq('updated_at',row.updated_at)))
    const staleTrackedPlan=effectiveCompleted.length>0 && !merged.pendingPlanIds.has(activePlan?.id) &&
      Boolean(activePlan?.workout?.tracking_program_key) &&
      !activePlan?.workout?.started_explicitly &&
      !activePlan?.workout?.scheduled_explicitly &&
      !plannedWorkoutHasProgress(activePlan)
    if(!current())return
    if(!background&&staleTrackedPlan&&activePlan.updated_at){
      const {data:skipped}=await supabase.from('planned_workouts').update({status:'skipped',updated_at:new Date().toISOString()}).eq('id',activePlan.id).eq('user_id',userId).eq('status',activePlan.status).eq('updated_at',activePlan.updated_at).select('id')
      if(skipped?.length===1)activePlan=null
    }
    if(!current())return
    setResumeStandalonePlan(activePlan?.workout?.standalone?null:progressedStandalone)
    if(activePlan?.status==='started')setActiveWorkoutId(userId,activePlan.id)
    setPlannedToday(activePlan)
    setTodayCompletedWorkouts(effectiveCompleted)
    }catch{/* Keep last confirmed workout and history on a failed read. */}
  }

  const deleteCompletedWorkout = async row => {
    if(!session?.user || !row || deletingCompletedWorkout)return
    setDeletingCompletedWorkout(true)
    setWorkoutStartError('')

    let sessionRow=null
    const preferredId=row.training_session_id || (!String(row.id||'').startsWith('just-finished-') ? row.id : null)

    if(preferredId){
      const lookup=await supabase.from('training_sessions')
        .select('id,planned_workout_id,title,completed_at')
        .eq('id',preferredId)
        .eq('user_id',session.user.id)
        .maybeSingle()
      if(lookup.error){
        setWorkoutStartError(lookup.error.message)
        setDeletingCompletedWorkout(false)
        return
      }
      sessionRow=lookup.data||null
    }

    // Older just-finished cards used a temporary UI id. Resolve those by owner,
    // title, and a tight completion-time window instead of failing the delete.
    if(!sessionRow){
      let query=supabase.from('training_sessions')
        .select('id,planned_workout_id,title,completed_at')
        .eq('user_id',session.user.id)
        .eq('title',row.title||'')
        .order('completed_at',{ascending:false})
        .limit(5)

      const around=new Date(row.completed_at||Date.now())
      if(!Number.isNaN(around.getTime())){
        query=query
          .gte('completed_at',new Date(around.getTime()-5*60*1000).toISOString())
          .lte('completed_at',new Date(around.getTime()+5*60*1000).toISOString())
      }
      const lookup=await query
      if(lookup.error){
        setWorkoutStartError(lookup.error.message)
        setDeletingCompletedWorkout(false)
        return
      }
      sessionRow=lookup.data?.[0]||null
    }

    if(!sessionRow){
      setWorkoutStartError('Could not find that completed workout. Refresh Today and try again.')
      setDeletingCompletedWorkout(false)
      return
    }

    // community_activity and workout_edit_audit rows cascade automatically
    // from training_sessions, so one authoritative delete is more reliable.
    const sessionResult=await supabase.from('training_sessions')
      .delete().eq('id',sessionRow.id).eq('user_id',session.user.id)
    if(sessionResult.error){
      setWorkoutStartError(sessionResult.error.message)
      setDeletingCompletedWorkout(false)
      return
    }

    // The completed session is already gone at this point. Clean up its planned
    // source row when present, but do not make that secondary cleanup block the UI.
    if(sessionRow.planned_workout_id){
      await supabase.from('planned_workouts')
        .delete().eq('id',sessionRow.planned_workout_id).eq('user_id',session.user.id)
    }

    setTodayCompletedWorkouts(rows=>rows.filter(item=>
      item.id!==row.id &&
      item.id!==sessionRow.id &&
      item.training_session_id!==sessionRow.id
    ))
    setCompletedTrainingSessions(rows=>rows.filter(item=>item.id!==sessionRow.id))
    setCompletedDeletePrompt(null)
    setCompletionSummary(null)
    setBaselineFinishReview(null)
    await refreshTrackedProgramsInfo()
    setDeletingCompletedWorkout(false)
  }

  const startSelectedBaseline = () => {
    if(!baselineTestChoice)return
    if(baselineTestChoice.startsWith('single:')){
      startStrengthBaseline('single',{liftName:baselineTestChoice.split(':')[1]})
    }else{
      startStrengthBaseline(baselineTestChoice)
    }
    setBaselineTestChoice('')
  }

  const openStrengthBaselineOptions = () => {
    if(extraWorkoutOpen)return
    setExtraWorkoutOpen(true)
    const state=window.history.state||{}
    const url=new URL(window.location.href)
    url.hash='today-baseline'
    window.history.pushState({...state,worksetApp:true,tab:'today',todayOverlay:'baseline'},'',url.toString())
  }

  const closeStrengthBaselineOptions = () => {
    if(window.history.state?.todayOverlay==='baseline'){
      window.history.back()
    }else{
      setExtraWorkoutOpen(false)
    }
  }

  const openProgramContinuation = () => {
    setProgramPreviewChoiceKey('')
    setNextDayPreviewOpen(true)
    const state=window.history.state||{}
    const url=new URL(window.location.href)
    url.hash='today-program'
    window.history.pushState({...state,worksetApp:true,tab:'today',todayView:'program'},'',url.toString())
    window.scrollTo({top:0,behavior:'smooth'})
  }

  const openToday = () => {
    const go=()=>{
      setCompletionSummary(null);setBaselineFinishReview(null)
      setNextDayPreviewOpen(false)
      setProgramPreviewChoiceKey('')
      setExtraWorkoutOpen(false)
      // Reset stale Today drill-in markers but never clear an active workout.
      if(activeTab==='today'&&!plannedToday&&(nextDayPreviewOpen||extraWorkoutOpen)){
        const url=new URL(window.location.href);url.hash=''
        window.history.replaceState({...window.history.state,todayView:'chooser',todayOverlay:null},'',url.toString())
      }
      navigateTo('today')
      window.scrollTo({top:0,left:0,behavior:'auto'})
      void refreshTrackedProgramsInfo().then(()=>refreshPlannedToday({background:true})).catch(()=>{})
    }
    if(freeRouteRef.current){
      if(!freeHubBusyRef.current)closeFreeWorkout(go)
      return
    }
    go()
  }
  const openBrandHome=()=>{
    if(activeTab==='today'&&plannedToday){window.scrollTo({top:0,left:0,behavior:'auto'});return}
    if(activeTab==='today'&&completionSummary){setCompletionSummary(null);setBaselineFinishReview(null)}
    openToday()
  }

  useEffect(() => {
    if(!session?.user||!session.access_token||localOnly)return
    let timer=null,live=true,running=false,again=false
    const syncToday=()=>{
      if(!live||document.visibilityState==='hidden'||navigator.onLine===false)return
      if(running){again=true;return}
      clearTimeout(timer)
      timer=setTimeout(async()=>{
        if(!live||navigator.onLine===false)return
        const now=todayRefreshRef.current
        if(now.owner!==session.user.id||now.dataLoading||now.localOnly)return
        running=true
        try{
          // Do not remount the workout editor or reload the application on reconnect.
          await refreshTrackedProgramsInfo()
          if(live)await refreshPlannedToday({background:true})
        }finally{
          running=false
          if(live&&again){again=false;syncToday()}
        }
      },650)
    }
    const offline=()=>{clearTimeout(timer);again=false;++trackingReadGuard.current;++plannedReadGuard.current}
    window.addEventListener('focus',syncToday)
    window.addEventListener('pageshow',syncToday)
    window.addEventListener('online',syncToday)
    window.addEventListener('offline',offline)
    document.addEventListener('visibilitychange',syncToday)
    let appResume=null
    if(Capacitor.isNativePlatform())NativeApp.addListener('appStateChange',({isActive})=>{if(live&&isActive)syncToday()}).then(handle=>{if(live)appResume=handle;else void handle.remove()}).catch(()=>{})
    // A cached/tokenless cold start gets a live read when authorization returns.
    if(!dataLoading&&recoveredStartupOwner.current===session.user.id)syncToday()
    return ()=>{
      live=false;clearTimeout(timer)
      void appResume?.remove()
      window.removeEventListener('focus',syncToday)
      window.removeEventListener('pageshow',syncToday)
      window.removeEventListener('online',syncToday)
      window.removeEventListener('offline',offline)
      document.removeEventListener('visibilitychange',syncToday)
    }
  },[session?.user?.id,Boolean(session?.access_token),localOnly,dataLoading])

  useEffect(()=>{
    if(!session?.user||!dataLoading||!startupError)return
    const retry=()=>{if(navigator.onLine!==false&&rawSessionRef.current?.access_token)setStartupRetry(v=>v+1)}
    if(tokenlessStartupOwner.current===session.user.id&&session.access_token&&navigator.onLine!==false){tokenlessStartupOwner.current=null;retry()}
    window.addEventListener('online',retry)
    return()=>window.removeEventListener('online',retry)
  },[session?.user?.id,Boolean(session?.access_token),dataLoading,startupError])

  useEffect(()=>{
    if(activeTab!=='me')setInboxRequest(prev=>prev.id===0?prev:{
      id:0,view:'notifications',chatId:null,groupId:null
    })
  },[activeTab])

  const openMe = async () => {
    void refreshTrackedProgramsInfo().catch(()=>{})
    setTrackFocus(null)
    // Tapping Me is always a reliable way back to the simple Me menu.
    setInboxRequest(prev=>({...prev,id:0,homeToken:(prev.homeToken||0)+1}))
    navigateTo('me')
  }

  const openMeInbox = ({view='notifications',chatId=null,groupId=null}={}) => {
    if(isGuestAccount(session?.user))return
    setTrackFocus(null)
    setInboxRequest(prev=>({...prev,id:prev.id+1,view,chatId,groupId}))
    navigateTo('me')
  }

  useEffect(()=>{
    const handleGroupMessages=event=>openMeInbox({view:'messages',groupId:event.detail?.programGroupId||null})
    window.addEventListener('workset:open-messages',handleGroupMessages)
    return()=>window.removeEventListener('workset:open-messages',handleGroupMessages)
  },[activeTab])

  useEffect(() => {
    // Treat each app section like a separate page. Mobile browsers can restore
    // scroll after React paints, so reset immediately and once more after layout.
    if('scrollRestoration' in history)history.scrollRestoration='manual'
    const reset=()=>{
      window.scrollTo({top:0,left:0,behavior:'auto'})
      document.documentElement.scrollTop=0
      document.body.scrollTop=0
    }
    reset()
    const frame=requestAnimationFrame(reset)
    const timer=setTimeout(reset,80)
    return ()=>{cancelAnimationFrame(frame);clearTimeout(timer)}
  },[activeTab])

  const personalRows = useMemo(
    () => history.filter(row => row.program === personalProgram.dbName),
    [history,personalProgram.dbName]
  )

  const workoutRows = useMemo(
    () => history.filter(row => row.program === workoutProgram.dbName),
    [history,workoutProgram.dbName]
  )

  const classicKey=session?.user?.id&&sharedWorkoutActive&&activeSession&&!plannedToday?`wb-draft-${session.user.id}-${workoutProgramId}-${week}-${lift}`:null
  useEffect(() => {
    if (!classicKey || dataLoading) return
    const found=workoutRows.find(row=>row.week===week&&row.lift===lift)
    const previous=classicDraftRef.current
    // A refresh or changed training max must not replace a dirty draft.
    if(previous?.key===classicKey&&(previous.dirty||classicSaveLock.current||saveState==='Unsaved'))return
    let raw=null
    try{raw=JSON.parse(localStorage.getItem(classicKey)||'null')}catch{}
    const selected=classicDraft(raw,found,classicHistoryKnownRef.current,value=>normalizeLog(value,workoutProgramId,week,lift,tm))
    classicDraftRef.current={key:classicKey,base:selected.base,dirty:selected.dirty,loaded:selected.workout}
    setClassicReview(null)
    setLog(selected.workout)
    setSaveState(selected.dirty?'Saved draft — review or save':'Saved')
  },[workoutProgramId,week,lift,workoutRows,tm,dataLoading,classicKey])
  useEffect(()=>{
    const draft=classicDraftRef.current
    if(!classicKey||dataLoading||draft?.key!==classicKey||erasedOnDevice(session?.user?.id))return
    // Skip the render in which a different draft was just loaded.
    if(draft.loaded!==null&&log!==draft.loaded)return
    draft.loaded=null
    if(saveState==='Unsaved')draft.dirty=true
    if(!draft.dirty)return
    try{localStorage.setItem(classicKey,JSON.stringify(classicDraftEnvelope(draft.base,log,true)))}
    catch{setSaveState('Draft storage unavailable — keep this workout open')}
  },[log,classicKey,dataLoading,saveState])

  const completedByWeek = useMemo(() => {
    const map = {}
    personalRows.filter(r => r.completed_at).forEach(r => {
      map[r.week] ||= new Set()
      map[r.week].add(r.lift)
    })
    return map
  },[personalRows])

  const completedHistory = useMemo(
    () => history.filter(r => r.completed_at).sort((a,b) => String(b.completed_at).localeCompare(String(a.completed_at))),
    [history]
  )

  const progress = useMemo(() => buildProgress(history),[history])

  const togetherProgramOptions = useMemo(() => {
    const options=[]
    for(const track of togetherTracking){
      if(String(track.program_key||'').startsWith('classic:')){
        const id=String(track.program_key).slice(8)
        const p=programs[id]
        if(p) options.push({key:track.program_key,kind:'classic',id,name:p.name,shortName:p.shortName,weeksCount:p.weeksCount,program:p})
      } else if(String(track.program_key||'').startsWith('archive:')){
        const id=String(track.program_key).slice(8)
        const p=archiveProgramById[id]
        if(p?.getWeek) options.push({key:track.program_key,kind:'archive',id,name:p.name,shortName:p.name,weeksCount:p.weeksCount,program:p})
      }
    }
    if(!options.length && programs[activeProgram]){
      const p=programs[activeProgram]
      options.push({key:'classic:'+activeProgram,kind:'classic',id:activeProgram,name:p.name,shortName:p.shortName,weeksCount:p.weeksCount,program:p})
    }
    return options
  },[togetherTracking,activeProgram])

  useEffect(() => {
    if(!togetherProgramOptions.length)return
    if(!togetherProgramOptions.some(p=>p.key===togetherProgramKey)){
      setTogetherProgramKey(togetherProgramOptions[0].key)
      setTogetherWeek(1)
      setTogetherWorkoutIndex(0)
    }
  },[togetherProgramOptions,togetherProgramKey])

  const togetherProgramChoice = togetherProgramOptions.find(p=>p.key===togetherProgramKey) || togetherProgramOptions[0] || null
  const togetherWorkoutChoices = useMemo(() => {
    if(!togetherProgramChoice)return []
    if(togetherProgramChoice.kind==='classic') return lifts.map(name=>({title:name+' Day',lift:name}))
    return togetherProgramChoice.program.getWeek(Math.max(1,Math.min(Number(togetherWeek||1),Number(togetherProgramChoice.weeksCount||1)))) || []
  },[togetherProgramChoice,togetherWeek])

  const previousWorkout = useMemo(() => {
    const rows = workoutRows.filter(r => r.lift === lift && r.completed_at).sort((a,b) => String(b.completed_at).localeCompare(String(a.completed_at)))
    return rows.find(r => !(r.week === week && r.lift === lift))?.workout || null
  },[workoutRows,lift,week])

  useEffect(() => {
    if(!session?.user || !profile || togetherReady===false)return
    const code=new URLSearchParams(window.location.search).get('join')?.trim().toUpperCase()
    if(!code)return
    let cancelled=false
    const joinFromUrl=async()=>{
      setJoinCode(code)
      setTogetherMessage('Joining…')
      const {data:found,error}=await supabase
        .from('shared_sessions')
        .select('*')
        .eq('join_code',code)
        .eq('status','open')
        .single()
      if(cancelled)return
      if(error||!found){
        setTogetherMessage('No open session found with that code.')
        return
      }
      const displayName=socialDisplayName(profile?.display_name)
      const {error:joinError}=await supabase.from('session_participants').upsert({
        session_id:found.id,
        user_id:session.user.id,
        display_name:displayName,
      },{onConflict:'session_id,user_id'})
      if(cancelled)return
      if(joinError){
        setTogetherMessage(joinError.message)
        return
      }
      setActiveSession(found)
      setJoinCode('')
      setTogetherMessage('')
      setActiveTab('together')
      const url=new URL(window.location.href)
      url.searchParams.delete('join')
      window.history.replaceState({...window.history.state,worksetApp:true,tab:'together',progressSection:'Overview',worksetDepth:Number(window.history.state?.worksetDepth||0)},'',url.pathname+url.search+url.hash)
      await refreshTogether(found.id)
    }
    joinFromUrl()
    return()=>{cancelled=true}
  },[session?.user?.id,profile?.id,togetherReady])

  const refreshManagedAthletes = async () => {
    if(!session?.user||!isAdmin){setManagedAthletes([]);return}
    const owner=session.user.id
    const {data,error}=await supabase.from('managed_athletes')
      .select('*').eq('owner_user_id',owner).order('updated_at',{ascending:false})
    if(error||adminIdentityRef.current!==owner)return
    setManagedAthletes((data||[]).map(row=>({
      id:row.id,
      display_name:row.display_name,
      Squat:row.squat??'',
      Bench:row.bench??'',
      Deadlift:row.deadlift??'',
      Press:row.press??'',
    })))
  }

  useEffect(()=>{
    if(!session?.user||!isAdmin){
      setManagedAthletes([])
      setSelectedManagedAthleteIds([])
      setManagedAthleteEditorOpen(false)
      setManagedAthleteMessage('')
      return
    }
    refreshManagedAthletes()
  },[session?.user?.id,isAdmin])

  const openManagedAthleteEditor = athlete => {
    if(!isAdmin)return
    setManagedAthleteMessage('')
    setManagedAthleteDraft(athlete ? {...athlete} : {id:null,display_name:'',Squat:'',Bench:'',Deadlift:'',Press:''})
    setManagedAthleteEditorOpen(true)
  }

  const saveManagedAthlete = async () => {
    if(!session?.user||!isAdmin)return
    const name=String(managedAthleteDraft.display_name||'').trim()
    if(!name){setManagedAthleteMessage('Team member name is required.');return}
    const num=value=>value===''?null:round2(Math.max(0,Number(value)||0))
    const payload={
      owner_user_id:session.user.id,
      display_name:name,
      squat:num(managedAthleteDraft.Squat),
      bench:num(managedAthleteDraft.Bench),
      deadlift:num(managedAthleteDraft.Deadlift),
      press:num(managedAthleteDraft.Press),
      updated_at:new Date().toISOString(),
    }
    const query=managedAthleteDraft.id
      ? supabase.from('managed_athletes').update(payload).eq('id',managedAthleteDraft.id).eq('owner_user_id',session.user.id)
      : supabase.from('managed_athletes').insert(payload)
    const {error}=await query
    if(error){setManagedAthleteMessage(error.message);return}
    setManagedAthleteEditorOpen(false)
    setManagedAthleteDraft({id:null,display_name:'',Squat:'',Bench:'',Deadlift:'',Press:''})
    setManagedAthleteMessage(name+' saved.')
    await refreshManagedAthletes()
  }

  const deleteManagedAthlete = async athlete => {
    if(!session?.user||!isAdmin||!athlete?.id)return
    if(!await confirmWorkset('Remove '+athlete.display_name+' from My Team?'))return
    const {error}=await supabase.from('managed_athletes').delete()
      .eq('id',athlete.id).eq('owner_user_id',session.user.id)
    if(error){setManagedAthleteMessage(error.message);return}
    setSelectedManagedAthleteIds(ids=>ids.filter(id=>id!==athlete.id))
    setManagedAthleteMessage(athlete.display_name+' removed.')
    await refreshManagedAthletes()
  }

  const refreshTogether = async sessionId => {
    const owner=session?.user?.id
    if (!owner||!sessionId||selectedSharedSessionRef.current?.id!==sessionId||workoutReadOwnerRef.current!==owner) return
    const current=sharedRefreshGuard.current.begin(owner,sessionId)
    const [{data:sessionData},{data:people},{data:results},{data:maxRows}] = await Promise.all([
      supabase.from('shared_sessions').select('*').eq('id',sessionId).single(),
      supabase.from('session_participants').select('*').eq('session_id',sessionId).order('joined_at'),
      supabase.from('session_results').select('*').eq('session_id',sessionId).order('updated_at',{ascending:false}),
      supabase.rpc('shared_session_one_rep_maxes',{target_session:sessionId}),
    ])
    if(!current(workoutReadOwnerRef.current,selectedSharedSessionRef.current?.id))return
    if (sessionData) setActiveSession(sessionData)
    setParticipants(people || [])
    setSessionResults(results || [])
    setSessionOneRms(Object.fromEntries((maxRows||[]).map(row=>[row.user_id,{
      displayName:row.display_name,
      Squat:row.squat??'',
      Bench:row.bench??'',
      Deadlift:row.deadlift??'',
      Press:row.press??'',
    }])))
  }

  useEffect(() => {
    if (!session?.user?.id||!activeSession?.id || togetherReady !== true || (activeTab!=='together'&&!sharedWorkoutActive)) return
    return createVisiblePoll(()=>refreshTogether(activeSession.id),{intervalMs:5000})
  },[session?.user?.id,activeSession?.id,togetherReady,activeTab,sharedWorkoutActive])

  const refreshFriends = async () => {
    if(!session?.user||!session.access_token||localOnly||navigator.onLine===false)return
    const userId=session.user.id
    if(workoutReadOwnerRef.current!==userId)return
    const current=friendsRefreshGuard.current.begin(userId,'friends')
    const {data,error}=await supabase.from('workset_friendships')
      .select('*')
      .or(`requester_user_id.eq.${userId},addressee_user_id.eq.${userId}`)
      .order('created_at',{ascending:false})
    if(!current(workoutReadOwnerRef.current,'friends'))return
    if(error)return

    const rows=(data||[]).filter(row=>row.requester_user_id===userId||row.addressee_user_id===userId)
    const identities=await readFriendIdentities(supabase,rows)
    if(!current(workoutReadOwnerRef.current,'friends')||navigator.onLine===false)return
    const accepted=[]
    const incoming=[]
    const outgoing=[]

    for(const row of rows){
      const requesterIsMe=row.requester_user_id===userId
      const other={
        friendship_id:row.id,
        user_id:requesterIsMe?row.addressee_user_id:row.requester_user_id,
        ...friendIdentity(row,userId,identities),
        status:row.status,
        created_at:row.created_at,
      }
      if(row.status==='accepted')accepted.push(other)
      else if(row.status==='pending'&&row.addressee_user_id===userId)incoming.push({...other,requester_user_id:row.requester_user_id})
      else if(row.status==='pending'&&row.requester_user_id===userId)outgoing.push(other)
    }

    setFriends(accepted)
    setIncomingFriendRequests(incoming)
    setOutgoingFriendRequests(outgoing)
    setSelectedFriendIds(ids=>ids.filter(id=>accepted.some(friend=>friend.user_id===id)))
  }

  useEffect(()=>{
    const changed=e=>{
      if(e.detail?.userId!==session?.user?.id)return
      const peer=e.detail.peerId
      if(e.detail.blocked||e.detail.removed)setFriendProfile(null)
      if(e.detail.blocked||e.detail.removed){setFriends(rows=>rows.filter(r=>r.user_id!==peer));setIncomingFriendRequests(rows=>rows.filter(r=>r.user_id!==peer));setOutgoingFriendRequests(rows=>rows.filter(r=>r.user_id!==peer));setSelectedFriendIds(ids=>ids.filter(id=>id!==peer))}
      void refreshFriends()
    }
    window.addEventListener('workset:block-changed',changed)
    window.addEventListener('workset:friends-changed',changed)
    return()=>{window.removeEventListener('workset:block-changed',changed);window.removeEventListener('workset:friends-changed',changed)}
  },[session?.user?.id])

  const requestWorksetFriend = async () => {
    const email=String(friendEmail||'').trim()
    if(!validFriendEmail(email)){setFriendMessage('Enter a valid email address, like name@example.com.');return}
    setFriendInviteAddress('')
    setFriendMessage('Looking for their WorkSet account…')
    const {data,error}=await supabase.rpc('request_workset_friend_by_email',{target_email:email})
    if(error){
      if(/No Workset account found for that email/i.test(error.message)){
        setFriendInviteAddress(email)
        setFriendMessage('They have not joined WorkSet yet. You can invite them by email.')
      }else setFriendMessage(error.message)
      return
    }
    const result=data?.[0]
    setFriendEmail('')
    if(result?.friendship_status==='accepted'){
      setFriendMessage(socialDisplayName(result.friend_display_name,'That user')+' is now in your friends.')
      setFriendAddOpen(false)
    }else{
      const emailStatus=await attemptWorksetInviteEmail('friend_request',result?.friendship_id)
      setFriendMessage('Friend request sent to '+socialDisplayName(result?.friend_display_name)+'. '+emailStatus)
    }
    await refreshFriends()
  }

  const respondFriendRequest = async (friendship,response) => {
    if(!friendship?.friendship_id)return
    setFriendMessage(response==='accepted'?'Adding friend…':'Dismissing request…')
    const {error}=await supabase.rpc('respond_workset_friend_request',{
      target_friendship:friendship.friendship_id,
      response,
    })
    if(error){setFriendMessage(error.message);return}
    setFriendMessage(response==='accepted'?(friendship.display_name+' added to friends.'):'')
    await refreshFriends()
  }

  const removeWorksetFriend = async friend => {
    if(!friend?.user_id)return
    if(!await confirmWorkset('Remove '+friend.display_name+' from your Workset friends?'))return
    const {error}=await supabase.rpc('remove_workset_friend',{target_friend:friend.user_id})
    if(error){setFriendMessage(error.message);return}
    setSelectedFriendIds(ids=>ids.filter(id=>id!==friend.user_id))
    setFriendMessage(friend.display_name+' removed from friends.')
    await refreshFriends()
  }

  const refreshTogetherLobby = async () => {
    const userId=session?.user?.id
    if(!userId||!session.access_token||localOnly||navigator.onLine===false||workoutReadOwnerRef.current!==userId)return
    const current=lobbyRefreshGuard.current.begin(userId,'lobby')
    const [{data:invites,error:invitesError},{data:memberships,error:membershipsError}]=await Promise.all([
      supabase.from('together_invites').select('*')
        .eq('recipient_user_id',session.user.id)
        .eq('status','pending')
        .order('created_at',{ascending:false})
        .limit(8),
      supabase.from('session_participants').select('session_id,joined_at')
        .eq('user_id',session.user.id)
        .order('joined_at',{ascending:false})
        .limit(8),
      refreshFriends(),
    ])
    if(!current(workoutReadOwnerRef.current,'lobby')||navigator.onLine===false)return
    if(invitesError||membershipsError){setTogetherReady(togetherReadFailure(invitesError||membershipsError));return}
    setIncomingTogetherInvites(invites||[])
    const ids=[...new Set((memberships||[]).map(row=>row.session_id).filter(Boolean))]
    if(!ids.length){setRecentTogetherSessions([]);setTogetherReady(true);return}
    const {data:sessions,error:sessionsError}=await supabase.from('shared_sessions').select('*').in('id',ids)
    if(!current(workoutReadOwnerRef.current,'lobby')||navigator.onLine===false)return
    if(sessionsError){setTogetherReady(togetherReadFailure(sessionsError));return}
    setTogetherReady(true)
    const order=new Map(ids.map((id,index)=>[id,index]))
    setRecentTogetherSessions((sessions||[])
      .filter(row=>row.id!==selectedSharedSessionRef.current?.id)
      .sort((a,b)=>(order.get(a.id)??99)-(order.get(b.id)??99))
      .slice(0,4))
  }

  useEffect(()=>{
    if(!session?.user||!session.access_token||localOnly||dataLoading)return
    const userId=session.user.id
    let live=true,revision=0
    const reconnect=()=>{const request=++revision;void loadOpenSession(userId,()=>live&&request===revision).catch(()=>{})}
    window.addEventListener('online',reconnect)
    // Recover an open session once on startup or on reconnect, not on every tab change.
    reconnect()
    return()=>{live=false;window.removeEventListener('online',reconnect)}
  },[session?.user?.id,Boolean(session?.access_token),localOnly,dataLoading])
  useEffect(()=>{
    if(!session?.user||!session.access_token||localOnly)return
    const stop=createVisiblePoll(refreshTogetherLobby,{intervalMs:activeTab==='together'?10000:30000})
    return()=>{stop();lobbyRefreshGuard.current.invalidate()}
  },[session?.user?.id,Boolean(session?.access_token),localOnly,activeTab,activeSession?.id])

  const sendTogetherInvite = async () => {
    if(!activeSession?.id||activeSession.host_user_id!==session?.user?.id)return
    const email=String(inviteEmail||'').trim()
    if(!email){setTogetherMessage('Enter the Workset account email.');return}
    setTogetherMessage('Sending invite…')
    const {data,error}=await supabase.rpc('invite_workset_user_by_email',{
      target_session:activeSession.id,
      target_email:email,
    })
    if(error){setTogetherMessage(error.message);return}
    const person=socialDisplayName(data?.[0]?.recipient_display_name)
    setInviteEmail('')
    const emailStatus=await attemptWorksetInviteEmail('live_invite',data?.[0]?.invite_id)
    setTogetherMessage('Invite sent to '+person+'. '+emailStatus)
    await refreshTogetherLobby()
  }

  const inviteFriendToActiveSession = async friend => {
    if(!activeSession?.id||activeSession.host_user_id!==session?.user?.id||!friend?.user_id)return
    setTogetherMessage('Inviting '+friend.display_name+'…')
    const {data,error}=await supabase.rpc('invite_workset_friend_to_session',{
      target_session:activeSession.id,
      friend_user_id:friend.user_id,
    })
    if(error){setTogetherMessage(error.message);return}
    const emailStatus=await attemptWorksetInviteEmail('live_invite',data)
    setTogetherMessage('Invite sent to '+friend.display_name+'. '+emailStatus)
    await refreshTogetherLobby()
  }

  const respondTogetherInvite = async (invite,response) => {
    if(!invite?.id)return
    setTogetherMessage(response==='accepted'?'Joining session…':'Dismissing invite…')
    const {data,error}=await supabase.rpc('respond_to_together_invite',{
      target_invite:invite.id,
      response,
    })
    if(error){setTogetherMessage(error.message);return}
    await refreshTogetherLobby()
    if(response==='accepted'&&data?.[0]?.session_id){
      const {data:joined}=await supabase.from('shared_sessions').select('*').eq('id',data[0].session_id).single()
      if(joined){
        setActiveSession(joined)
        setTogetherAction('')
        setTogetherMessage('')
        await refreshTogether(joined.id)
      }
    }else{
      setTogetherMessage('')
    }
  }

  const updateMain = (i,field,value) => {
    setSaveState('Unsaved')
    setLog(v => ({...v,complete:false,main:v.main.map((set,idx) => idx === i ? {...set,[field]:value} : set)}))
  }

  const saveOneRepMaxes = async next => {
    const cleaned=Object.fromEntries(lifts.map(name=>[name,next[name]===''?'':round2(Math.max(0,Number(next[name])||0))]))
    if (!session?.user) return {error:new Error('Sign in to save your 1RMs.')}
    const updatedAt=new Date().toISOString()
    const oneRmPayload={
      user_id:session.user.id,
      squat:cleaned.Squat === '' ? null : Number(cleaned.Squat),
      bench:cleaned.Bench === '' ? null : Number(cleaned.Bench),
      deadlift:cleaned.Deadlift === '' ? null : Number(cleaned.Deadlift),
      press:cleaned.Press === '' ? null : Number(cleaned.Press),
      updated_at:updatedAt,
    }
    const tmPayload={
      user_id:session.user.id,
      squat:cleaned.Squat === '' ? null : Math.round(Math.round(Number(cleaned.Squat)*100)*85/100)/100,
      bench:cleaned.Bench === '' ? null : Math.round(Math.round(Number(cleaned.Bench)*100)*85/100)/100,
      deadlift:cleaned.Deadlift === '' ? null : Math.round(Math.round(Number(cleaned.Deadlift)*100)*85/100)/100,
      press:cleaned.Press === '' ? null : Math.round(Math.round(Number(cleaned.Press)*100)*85/100)/100,
      updated_at:updatedAt,
    }
    const userId=session.user.id
    const bases=strengthBasesRef.current.get(userId)||{one:{kind:'unknown'},training:{kind:'unknown'}}
    let pending=true
    try{
      if(activeOneRmUserRef.current!==userId)throw Error('Account changed.')
      await queueUpserts([
        {userId,table:'one_rep_maxes',payload:oneRmPayload,onConflict:'user_id',dedupeKey:'one-rep-maxes:'+userId,baseRevision:bases.one,strengthGroup:true},
        {userId,table:'training_maxes',payload:tmPayload,onConflict:'user_id',dedupeKey:'training-maxes:'+userId,baseRevision:bases.training,strengthGroup:true},
      ])
      const nextBases={one:diaryBaseRevision(oneRmPayload),training:diaryBaseRevision(tmPayload)}
      strengthBasesRef.current.set(userId,nextBases)
      writeOfflineState(userId,'strength-revisions-v1',{...nextBases,values:cleaned})
    }catch(error){return {error}}
    if(navigator.onLine!==false&&!session.offline){
      try{
        await syncOfflineQueue(supabase,userId)
        pending=(await readOwnedRecoveryQueue(userId)).some(op=>['one_rep_maxes','training_maxes'].includes(op.table))
        if(!pending&&activeOneRmUserRef.current===userId)
          await supabase.auth.updateUser({data:{...session.user.user_metadata,one_rep_maxes:cleaned}})
      }catch{/* confirmed or durably queued database values remain authoritative */}
    }
    return {error:null,offline:pending}
  }

  // Each account gets its own ordered save queue. Only confirmed (or
  // durably queued offline) values enter the displayed 1RM state.
  const queueOneRmPatch=patch=>{
    const ownerId=session?.user?.id
    if(!ownerId)return Promise.resolve({error:new Error('Sign in to save your 1RMs.')})
    let saver=oneRmSaveCoordinatorsRef.current.get(ownerId)
    if(!saver){
      saver=createQueuedPatchSaver({
        initial:latestOneRmsRef.current||oneRepMaxes,
        persist:next=>saveOneRepMaxes(next),
        onCommit:next=>{
          if(activeOneRmUserRef.current===ownerId){
            latestOneRmsRef.current=next
            setOneRepMaxes(next)
          }
        }
      })
      oneRmSaveCoordinatorsRef.current.set(ownerId,saver)
    }
    return saver.save(patch)
  }

  const setOneRm = async (name,raw,{notify=false}={}) => {
    const value = raw === '' ? '' : round2(Math.max(0,Number(raw)))
    const result=await queueOneRmPatch({[name]:value})
    if(notify){
      const notice=result?.error
        ? {type:'error',text:'Could not save '+name+' 1RM: '+(result.error.message||'Try again.')}
        : {type:'success',name,value,pending:Boolean(result?.offline),text:(value===''?name+' 1RM cleared':name+' 1RM saved at '+Number(value).toFixed(2)+' lb')+(result?.offline?' — pending synchronization':'')}
      setOneRmNotice(notice)
      setTimeout(()=>setOneRmNotice(current=>current===notice?null:current),2800)
    }
    return result
  }

  const acceptBaselineResult = async result => {
    if(!result?.lift||!result?.estimated_1rm)return
    const saved=await setOneRm(result.lift,result.estimated_1rm,{notify:true})
    if(saved?.error)return
    setBaselineFinishReview(current=>current ? {
      ...current,
      accepted:{...(current.accepted||{}),[result.lift]:true}
    } : current)
  }

  const acceptAllBaselineResults = async () => {
    const rows=baselineFinishReview?.results||[]
    if(!rows.length)return
    const patch=Object.fromEntries(rows.map(result=>[result.lift,round2(result.estimated_1rm)]))
    const saved=await queueOneRmPatch(patch)
    if(saved?.error){
      const notice={type:'error',text:'Could not save baseline 1RMs.'}
      setOneRmNotice(notice)
      setTimeout(()=>setOneRmNotice(current=>current===notice?null:current),2800)
      return
    }
    setBaselineFinishReview(current=>current ? {
      ...current,
      accepted:Object.fromEntries(rows.map(result=>[result.lift,true]))
    } : current)
    const text=rows.length===1
      ? rows[0].lift+' 1RM saved at '+Number(rows[0].estimated_1rm).toFixed(2)+' lb'
      : rows.length+' baseline 1RMs saved'
    const notice={type:'success',text}
    setOneRmNotice(notice)
    setTimeout(()=>setOneRmNotice(current=>current===notice?null:current),2800)
  }

  const refreshOneRmCandidates = async () => {
    if(!session?.user)return
    const userId=session.user.id
    const before=await capturePendingWorkoutReads(userId)
    const {data,error}=await supabase.from('training_sessions')
      .select('id,planned_workout_id,title,program,primary_lift,workout,completed_at,session_date,total_volume,estimated_1rm,legacy_log_id')
      .eq('user_id',session.user.id).not('completed_at','is',null)
      .order('completed_at',{ascending:false}).limit(1000)
    if(workoutReadOwnerRef.current!==userId||error)return
    setCompletedTrainingSessions(mergePendingWorkoutReads(userId,{completedRows:data||[],before}).completedRows)
  }

  const openOneRmReview = async () => {
    await refreshOneRmCandidates()
    setProgramCompletionPrompt(null)
    setActiveTab('me')
    requestAnimationFrame(()=>document.getElementById('one-rm-center')?.scrollIntoView({behavior:'smooth',block:'start'}))
  }

  const usePrevious = i => {
    const prev = previousWorkout?.main?.[i]
    if (!prev) return
    setSaveState('Unsaved')
    setLog(v => ({
      ...v,
      complete:false,
      main:v.main.map((set,idx) => idx === i ? {...set,weight:prev.weight,actualReps:prev.actualReps} : set)
    }))
  }

  const readClassicAccount=async()=>{
    if(!session?.user||navigator.onLine===false)throw Error('Reconnect to review your workout.')
    const owner=session.user.id
    const result=await supabase.from('workout_logs').select('*').eq('user_id',owner).eq('program',workoutProgram.dbName).eq('week',week).eq('lift',lift).maybeSingle()
    if(result.error||activeOneRmUserRef.current!==owner)throw Error('Account workout could not be verified.')
    return result.data||null
  }
  const reviewClassicDraft=async()=>{
    const draft=classicDraftRef.current
    if(!draft||draft.key!==classicKey)return
    try{
      const server=await readClassicAccount()
      if(classicDraftRef.current!==draft||draft.key!==classicKey)return
      setClassicReview({key:classicKey,server,local:log})
    }catch(error){setSaveState(error.message)}
  }
  const resolveClassicDraft=async choice=>{
    const draft=classicDraftRef.current,review=classicReview
    if(!draft||review?.key!==classicKey||draft.key!==classicKey||!sameReviewedDiaryRow(log,review.local))return
    try{
      const server=await readClassicAccount()
      if(classicDraftRef.current!==draft||!sameReviewedDiaryRow(server,review.server)||!sameReviewedDiaryRow(latestClassicLogRef.current,review.local))throw Error('Workout changed again. Review the versions.')
      if(choice==='device'&&(!server||server.completed_at))throw Error('Missing or completed workouts cannot be overwritten. Use workout history corrections or start a new workout.')
      const archive=readOfflineState(session.user.id,'classic-draft-recovery-v1',[])
      if(!writeOfflineState(session.user.id,'classic-draft-recovery-v1',[{key:classicKey,workout:log,base:draft.base,savedAt:new Date().toISOString()},...(Array.isArray(archive)?archive:[])]))throw Error('Could not preserve the recovery copy.')
      const next=choice==='device'?log:normalizeLog(server?.workout||null,workoutProgramId,week,lift,tm)
      const base=classicBase(server)
      localStorage.setItem(classicKey,JSON.stringify(classicDraftEnvelope(base,next,choice==='device')))
      classicDraftRef.current={key:classicKey,base,dirty:choice==='device',loaded:next}
      setClassicReview(null);setLog(next);setSaveState(choice==='device'?'Saved draft — tap Save draft or Finish':'Saved')
    }catch(error){setSaveState(error.message)}
  }
  const [skipClassicCommunity,setSkipClassicCommunity]=useState(false)
  useEffect(()=>setSkipClassicCommunity(false),[classicKey])
  const saveWorkout = async (complete=false) => {
    if(!session?.user||classicSaveLock.current||erasedOnDevice(session.user.id))return null
    const owner=session.user.id,draft=classicDraftRef.current
    if(!draft||draft.key!==classicKey){setSaveState('Workout draft not ready');return null}
    draft.dirty=true
    try{localStorage.setItem(classicKey,JSON.stringify(classicDraftEnvelope(draft.base,log,true)))}
    catch{setSaveState('Draft storage unavailable — keep this workout open');return null}
    if(navigator.onLine===false){setSaveState('Saved on device — reconnect to save');return null}
    if(draft.base.kind==='unknown'){setSaveState('Saved draft — review needed');return null}
    classicSaveLock.current=true
    setSaveState('Saving…')
    try{
    const now=new Date().toISOString()
    const classicTrack=trackedProgramsInfo.find(info=>info.kind==='classic'&&info.programId===workoutProgramId)
    const payload={...log,complete,savedAt:now,week,lift,phase:plan.phase,program:workoutProgram.name,
      ...(classicTrack?{tracking_program_key:classicTrack.key,tracking_workout_key:`${classicTrack.key}|w${week}|${String(lift).toLowerCase()}`}:{})}
    const workoutMetrics=metricsForWorkout(payload,workoutProgramId,week,lift)
    const sharedId=sharedWorkoutActive&&activeSession?activeSession.id:null
    const row={user_id:owner,program:workoutProgram.dbName,week,lift,workout_date:localDateKey(),workout:payload,completed_at:complete?now:null,updated_at:now}
    const historyRow={user_id:owner,shared_session_id:sharedId,title:lift+' Day',program:workoutProgram.dbName,week,primary_lift:lift,session_date:row.workout_date,workout:payload,total_volume:Math.round(workoutMetrics.volume),estimated_1rm:workoutMetrics.estimated1rm||null,bodyweight:Number(payload.bodyweight||0)||null,completed_at:row.completed_at,updated_at:now}
    const sharedRow=sharedId?{session_id:sharedId,user_id:owner,workout:withoutExerciseFeedback(payload),total_volume:historyRow.total_volume,estimated_1rm:historyRow.estimated_1rm,completed_at:row.completed_at,updated_at:now}:null
    const result=await supabase.rpc('workset_save_classic_workout',{p_log:row,p_base:draft.base,p_history:historyRow,p_shared:sharedRow,p_restart_after:classicTrack?.startedAt||null})
    const data=result.data?.log,durableSession=result.data?.session
    if(result.error||!data?.id||!durableSession?.id||data.user_id!==owner||durableSession.user_id!==owner){
      if(classicDraftRef.current===draft)setSaveState(result.error?.code==='40001'?'Saved draft — review needed':'Saved draft — server save not confirmed')
      return null
    }
    if(erasedOnDevice(owner)||activeOneRmUserRef.current!==owner||classicDraftRef.current!==draft)return null

    let communityUnconfirmed=false
    if (complete && durableSession && communityCompletionConsent(session.user,profile,!skipClassicCommunity)) {
      try{const {error}=await supabase.from('community_activity').upsert({
        user_id:session.user.id,
        training_session_id:durableSession.id,
        display_name:profilePublicName(profile)||'Member',
        activity_date:localDateKey(),
        title:lift + ' Day',
        summary:{
          lift,
          program:workoutProgram.name,
          program_key:'classic:'+workoutProgramId,
          week,
          completed_at:now,
          volume:Math.round(workoutMetrics.volume),
          estimated_1rm:workoutMetrics.estimated1rm || null,
          bodyweight:profile?.community_share_bodyweight ? (Number(payload.bodyweight || 0) || null) : null
        }
      },{onConflict:'training_session_id'});communityUnconfirmed=!!error}catch{communityUnconfirmed=true}
    }

    if(erasedOnDevice(owner)||activeOneRmUserRef.current!==owner||classicDraftRef.current!==draft)return null
    const newer=latestClassicLogRef.current!==log
    const retained=newer?latestClassicLogRef.current:payload
    draft.base=classicBase(data);draft.dirty=newer;draft.loaded=retained
    try{localStorage.setItem(classicKey,JSON.stringify(classicDraftEnvelope(draft.base,retained,newer)))}catch{}
    setLog(retained)
    setHistory(rows => [data,...rows.filter(row => row.id !== data.id && !(row.program === workoutProgram.dbName && row.week === week && row.lift === lift))])
    setSaveState(newer?'Saved draft — newer edits retained':result.data?.shared_text_withheld?'Saved privately — shared workout text withheld':communityUnconfirmed?'Saved privately — Community post not confirmed':'Saved')
    return newer?null:{...data,durableSession}
    }catch(error){if(classicDraftRef.current===draft)setSaveState('Saved draft — server save not confirmed');return null}
    finally{classicSaveLock.current=false}
  }

  useEffect(() => {
    if (!session?.user || dataLoading || saveState !== 'Unsaved') return
    const timer = setTimeout(() => saveWorkout(false),900)
    return () => clearTimeout(timer)
  },[log,session?.user?.id,dataLoading,saveState,sharedWorkoutActive,activeSession?.id])

  const changeWeek = async nextWeek => {
    const safeWeek = Math.max(1,Math.min(Number(nextWeek),personalProgram.weeksCount))
    setWeek(safeWeek)
    if (!session?.user || sharedWorkoutActive) return
    await supabase.from('profiles').update({current_week:safeWeek,updated_at:new Date().toISOString()}).eq('id',session.user.id)
    setProfile(v => v ? {...v,current_week:safeWeek} : v)
  }

  const chooseProgram = async programId => {
    if (!programs[programId] || programId === activeProgram) return

    // Save any in-progress edits before switching program context.
    if (saveState === 'Unsaved') {
      await saveWorkout(false)
    }

    setSharedWorkoutActive(false)
    setSaveState('Saved')
    setActiveProgram(programId)
    setWeek(1)
    setLift('Squat')

    if (session?.user) {
      await Promise.all([
        supabase.auth.updateUser({data:{...session.user.user_metadata,active_program:programId}}),
        supabase.from('profiles').update({active_program:programId,current_week:1,updated_at:new Date().toISOString()}).eq('id',session.user.id)
      ])
      setProfile(v => v ? {...v,active_program:programId,current_week:1} : v)
    }
  }

  const restorePersonalWorkout = () => {
    const personalWeek = Math.min(profile?.current_week || 1,personalProgram.weeksCount)
    const completed = new Set(personalRows.filter(r => r.week === personalWeek && r.completed_at).map(r => r.lift))
    setSharedWorkoutActive(false)
    setWeek(personalWeek)
    setLift(lifts.find(x => !completed.has(x)) || 'Press')
  }

  const cancelClassicWorkout = async () => {
    if(!session?.user || classicCancelling)return
    setClassicCancelling(true)
    const draft=classicDraftRef.current
    try{
      if(!draft||draft.key!==classicKey)throw Error('The older shared workout is still loading. Try again.')
      if(draft.base.kind==='unknown'){
        const server=await readClassicAccount()
        if(server)throw Error('The account copy may contain newer progress. Review it before removing this older shared workout.')
        draft.base={kind:'insert'}
      }
      if(draft.base.kind==='update'){
        const {data,error}=await supabase.rpc('workset_cancel_classic_workout',{p_id:draft.base.id,p_revision:draft.base.updatedAt})
        if(error||data!==true)throw Error('Workout changed; review before cancelling.')
        setHistory(rows=>rows.filter(row=>row.id!==draft.base.id))
      }
      localStorage.removeItem(classicKey)
      draft.dirty=false;draft.base={kind:'insert'}
    }catch(error){setSaveState('Cancellation not confirmed; saved draft retained. '+error.message);setClassicCancelConfirm(false);return}
    finally{setClassicCancelling(false)}

    window.dispatchEvent(new Event('workoutboard:stop-rest-timer'))
    setLog(makeLog(workoutProgramId,week,lift,tm))
    setSaveState('Saved')
    setClassicCancelConfirm(false)
    setClassicCancelling(false)

    if(sharedWorkoutActive&&activeSession){
      restorePersonalWorkout()
      await refreshTogether(activeSession.id)
      setActiveTab('together')
    }
  }

  const finishWorkout = async () => {
    window.dispatchEvent(new Event('workoutboard:stop-rest-timer'))
    const saved = await saveWorkout(true)
    if (!saved) return
    const completedWorkout=saved.workout||log
    const counts=completionCounts(completedWorkout)
    const result=metricsForWorkout(completedWorkout,workoutProgramId,week,lift)
    setCompletionSummary({title:lift+' Day',program:workoutProgram.name,workout:completedWorkout,
      trainingSessionId:saved.durableSession?.id||null,legacyOnly:!saved.durableSession?.id,
      sessionDate:saved.durableSession?.session_date||null,completedAt:saved.durableSession?.completed_at||null,
      exercises:counts.exercises,sets:counts.sets,volume:Math.round(result.volume),
      returnToTogether:Boolean(sharedWorkoutActive&&activeSession)})
    setBaselineFinishReview(null)

    if (sharedWorkoutActive && activeSession) {
      await refreshTogether(activeSession.id)
      restorePersonalWorkout()
      return
    }

    const refreshedTracks=await refreshTrackedProgramsInfo()
    const finishedTrack=refreshedTracks.find(info=>info.kind==='classic'&&info.programId===workoutProgramId)
    if(finishedTrack?.complete)setProgramCompletionPrompt({name:finishedTrack.name||workoutProgram.name})
    if(finishedTrack){
      setPlannedToday(null)
      return
    }

    const completed = new Set([...(completedByWeek[week] ? Array.from(completedByWeek[week]) : []),lift])
    const nextLift = lifts.find(x => !completed.has(x))
    if (nextLift) {
      setLift(nextLift)
      return
    }
    if (week < personalProgram.weeksCount) {
      const nextWeek = week + 1
      await changeWeek(nextWeek)
      setLift('Squat')
    }
  }

  const saveDisplayName = async name => {
    if (!session?.user)return {error:new Error('Sign in to save your display name.')}
    const clean=String(name||'').trim()
    if (!clean||clean.length>80)return {error:new Error('Choose a name between 1 and 80 characters.')}
    if (navigator.onLine===false)return {error:new Error('Connect to the internet to save your name.')}
    if(clean.includes('@')||/[\x00-\x1f\x7f]/.test(clean))return {error:new Error('Choose a display name, not an email address or @username.')}
    const owner=session.user.id
    const {data,error}=await supabase.from('profiles')
      .update({display_name:clean,updated_at:new Date().toISOString()})
      .eq('id',owner).select('id,display_name').single()
    if(error)return {error}
    if(data?.id!==owner||data?.display_name!==clean||workoutReadOwnerRef.current!==owner)return {error:new Error('Could not confirm your name. Refresh your profile and try again.')}
    setProfile(v=>v?.id===owner?{...v,display_name:clean}:v)
    window.dispatchEvent(new CustomEvent('workset:display-name-changed',{detail:{userId:owner}}))
    return {error:null}
  }

  const jumpToWorkout = (programId,targetWeek,targetLift='Squat') => {
    setSharedWorkoutActive(false)
    const nextProgram = programs[programId] ? programId : activeProgram
    setSaveState('Saved')
    setActiveProgram(nextProgram)
    setWeek(Number(targetWeek))
    setLift(targetLift)
    setActiveTab('today')
  }

  const shareInvite = async () => {
    const url = appUrl()
    const data = {title:'Workset',text:'Join me on Workset. Create your own account and track your workouts.',url}
    try {
      if (navigator.share) {
        await navigator.share(data)
        setInviteState('Invite opened')
      } else {
        await navigator.clipboard.writeText(url)
        setInviteState('Invite link copied')
      }
    } catch {
      setInviteState(url)
    }
  }

  const createTogetherSession = async () => {
    if (!session?.user || togetherReady === false || !togetherProgramChoice) return
    setTogetherMessage('Creating session…')

    const selectedWeek=Math.max(1,Math.min(Number(togetherWeek||1),Number(togetherProgramChoice.weeksCount||1)))
    const selectedIndex=Math.max(0,Math.min(Number(togetherWorkoutIndex||0),Math.max(0,togetherWorkoutChoices.length-1)))
    const selectedWorkout=togetherWorkoutChoices[selectedIndex]
    if(!selectedWorkout){setTogetherMessage('Choose a workout first.');return}

    let sessionProgram=''
    let sessionLift='Squat'
    let sharedTemplate=null
    let sharedMeta=null

    if(togetherProgramChoice.kind==='classic'){
      sessionProgram=togetherProgramChoice.program.dbName
      sessionLift=selectedWorkout.lift||lifts[selectedIndex]||'Squat'
      const planned=makePlannedFromClassic(
        togetherProgramChoice.id,
        selectedWeek,
        sessionLift,
        localDateKey(),
        oneRepMaxes
      )
      sharedTemplate=planned.workout
      sharedMeta={
        program_key:togetherProgramChoice.key,
        program_name:togetherProgramChoice.name,
        week:selectedWeek,
        workout_index:selectedIndex,
        workout_title:planned.title,
      }
    }else{
      const planned=makePlannedFromArchive(togetherProgramChoice.program,selectedWeek,selectedIndex,localDateKey(),oneRepMaxes)
      sessionProgram=togetherProgramChoice.key
      sessionLift=lifts[Math.min(selectedIndex,lifts.length-1)]||'Squat'
      sharedTemplate=planned.workout
      sharedMeta={
        program_key:togetherProgramChoice.key,
        program_name:togetherProgramChoice.name,
        week:selectedWeek,
        workout_index:selectedIndex,
        workout_title:planned.title,
      }
    }

    const selectedManagedPartners=managedAthletes
      .filter(athlete=>selectedManagedAthleteIds.includes(athlete.id))
      .map(athlete=>({
        id:athlete.id,
        display_name:athlete.display_name,
        Squat:athlete.Squat??'',
        Bench:athlete.Bench??'',
        Deadlift:athlete.Deadlift??'',
        Press:athlete.Press??'',
      }))
    sharedMeta={...(sharedMeta||{}),managed_partners:selectedManagedPartners}

    let created = null
    for (let attempt=0; attempt<4 && !created; attempt++) {
      const code = randomJoinCode()
      const {data,error} = await supabase.from('shared_sessions').insert({
        join_code:code,
        host_user_id:session.user.id,
        program:sessionProgram,
        week:Math.min(selectedWeek,12),
        lift:sessionLift,
        status:'open',
      }).select().single()
      if (!error) created = data
    }

    if (!created) {
      setTogetherMessage('Could not create the session. Try again.')
      return
    }

    const displayName = socialDisplayName(profile?.display_name)
    await supabase.from('session_participants').insert({
      session_id:created.id,
      user_id:session.user.id,
      display_name:displayName,
    })

    if(sharedTemplate){
      await supabase.from('session_results').upsert({
        session_id:created.id,
        user_id:session.user.id,
        workout:{shared_template:sharedTemplate,shared_meta:sharedMeta},
        total_volume:0,
        estimated_1rm:null,
        completed_at:null,
        updated_at:new Date().toISOString(),
      },{onConflict:'session_id,user_id'})
    }

    let friendInviteCount=0
    if(selectedFriendIds.length){
      const inviteResults=await Promise.all(selectedFriendIds.map(friendId=>
        supabase.rpc('invite_workset_friend_to_session',{
          target_session:created.id,
          friend_user_id:friendId,
        })
      ))
      const successful=inviteResults.filter(result=>!result.error)
      friendInviteCount=successful.length
      await Promise.all(successful.map(result=>attemptWorksetInviteEmail('live_invite',result.data)))
    }

    setTogetherReady(true)
    setActiveSession(created)
    setTogetherAction('')
    setInvitePanelOpen(false)
    setShowSessionQr(false)
    setTogetherMessage(friendInviteCount?friendInviteCount+' friend invite'+(friendInviteCount===1?'':'s')+' sent.':'')
    await refreshTogether(created.id)
  }

  const joinTogetherSession = async providedCode => {
    const raw=String(providedCode||joinCode||'').trim()
    if (!session?.user || !raw) return
    setTogetherMessage('Joining…')
    const code = raw.toUpperCase()

    const {data:found,error} = await supabase
      .from('shared_sessions')
      .select('*')
      .eq('join_code',code)
      .eq('status','open')
      .single()

    if (error || !found) {
      setTogetherMessage('No open session found with that code.')
      return
    }

    const displayName = socialDisplayName(profile?.display_name)
    const {error:joinError} = await supabase.from('session_participants').upsert({
      session_id:found.id,
      user_id:session.user.id,
      display_name:displayName,
    },{onConflict:'session_id,user_id'})

    if (joinError) {
      setTogetherMessage(joinError.message)
      return
    }

    setActiveSession(found)
    setTogetherAction('')
    setJoinCode('')
    setQrScanning(false)
    setTogetherMessage('')
    await refreshTogether(found.id)
  }

  const openSharedWorkout = async () => {
    if (!activeSession || !session?.user) return
    const hostResult=sessionResults.find(result=>result.user_id===activeSession.host_user_id)
    const sharedTemplate=hostResult?.workout?.shared_template
    const sharedMeta=hostResult?.workout?.shared_meta

    if(sharedTemplate){
      const marker='Together:'+activeSession.id
      let {data:planned}=await supabase.from('planned_workouts').select('*')
        .eq('user_id',session.user.id).eq('source_day',marker).maybeSingle()

      if(!planned){
        const payload={
          user_id:session.user.id,
          scheduled_date:localDateKey(),
          title:sharedMeta?.workout_title||'Shared workout',
          source_program_name:sharedMeta?.program_name||'Workout Together',
          source_week:Number(sharedMeta?.week||1),
          source_day:marker,
          workout:{...personalizeWorkoutLoads(sharedTemplate,sessionOneRms[session.user.id]||oneRepMaxes),shared_session_id:activeSession.id,shared_meta:sharedMeta,shared_template:sharedTemplate},
          status:'started',
        }
        const inserted=await supabase.from('planned_workouts').insert(payload).select().single()
        if(inserted.error){setTogetherMessage(inserted.error.message);return}
        planned=inserted.data
      }

      await supabase.from('session_results').upsert({
        session_id:activeSession.id,
        user_id:session.user.id,
        workout:{shared_template:sharedTemplate,shared_meta:sharedMeta},
        total_volume:0,
        estimated_1rm:null,
        completed_at:null,
        updated_at:new Date().toISOString(),
      },{onConflict:'session_id,user_id'})

      setSharedWorkoutActive(true)
      setPlannedToday(planned)
      setActiveTab('today')
      await refreshTogether(activeSession.id)
      return
    }

    const programId = dbNameToProgram[activeSession.program] || 'andy-hybrid-12'
    setSharedWorkoutActive(true)
    setWeek(activeSession.week)
    setLift(activeSession.lift)
    setSaveState('Saved')
    setActiveTab('today')
    const found = history.find(row => row.program === programs[programId].dbName && row.week === activeSession.week && row.lift === activeSession.lift)
    setLog(normalizeLog(found?.workout || null,programId,activeSession.week,activeSession.lift,Number(oneRepMaxes[activeSession.lift] || 0)))
  }

  const sessionJoinUrl = sessionRow => {
    if(!sessionRow?.join_code)return ''
    const url=new URL(appUrl())
    url.searchParams.set('join',sessionRow.join_code)
    return url.toString()
  }

  const shareSession = async () => {
    if (!activeSession) return
    const shareUrl=sessionJoinUrl(activeSession)
    const text='Join my Workset session'
    try {
      if (navigator.share) await navigator.share({title:'Workset Together',text,url:shareUrl})
      else {
        await navigator.clipboard.writeText(shareUrl)
        setTogetherMessage('Join link copied.')
      }
    } catch {
      setTogetherMessage(shareUrl)
    }
  }

  useEffect(()=>{
    if(!showSessionQr||!activeSession?.join_code){setSessionQr('');return}
    let cancelled=false
    import('qrcode').then(({default:QRCode})=>QRCode.toDataURL(sessionJoinUrl(activeSession),{
      width:300,
      margin:1,
      errorCorrectionLevel:'M',
      color:{dark:'#07101f',light:'#ffffff'},
    })).then(url=>{if(!cancelled)setSessionQr(url)}).catch(()=>{if(!cancelled)setSessionQr('')})
    return()=>{cancelled=true}
  },[showSessionQr,activeSession?.id,activeSession?.join_code])

  const parseScannedJoinCode = raw => {
    const value=String(raw||'').trim()
    if(!value)return ''
    try{
      const url=new URL(value)
      const code=url.searchParams.get('join')
      if(code)return code.trim().toUpperCase().slice(0,6)
    }catch{}
    const match=value.toUpperCase().match(/[A-Z0-9]{6}/)
    return match?.[0]||''
  }

  useEffect(()=>{
    if(!qrScanning)return
    let stopped=false
    let stream=null
    let timer=null

    const stop=()=>{
      stopped=true
      clearTimeout(timer)
      stream?.getTracks?.().forEach(track=>track.stop())
    }

    const start=async()=>{
      try{
        const Detector=window.BarcodeDetector||(await import('barcode-detector/ponyfill')).BarcodeDetector
        if(stopped)return
        const detector=new Detector({formats:['qr_code']})
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
        if(stopped){stop();return}
        await new Promise(resolve=>setTimeout(resolve,50))
        if(stopped){stop();return}
        const video=qrVideoRef.current
        if(!video){stop();return}
        video.srcObject=stream
        await video.play()

        const scan=async()=>{
          if(stopped)return
          try{
            const codes=await detector.detect(video)
            const code=parseScannedJoinCode(codes?.[0]?.rawValue)
            if(code){
              setJoinCode(code)
              setQrScanMessage('QR code found: '+code)
              setQrScanning(false)
              stop()
              await joinTogetherSession(code)
              return
            }
          }catch{}
          timer=setTimeout(scan,350)
        }
        scan()
      }catch(error){
        setQrScanMessage(error?.name==='NotAllowedError'?'Camera permission was denied.':'Could not start the QR scanner.')
        setQrScanning(false)
        stop()
      }
    }

    start()
    return stop
  },[qrScanning])

  const saveTogetherNote = async value => {
    if (!activeSession || activeSession.host_user_id !== session?.user?.id || activeSession.session_note === undefined) return
    const owner=session.user.id,id=activeSession.id
    const {error}=await supabase.from('shared_sessions').update({session_note:value}).eq('id',id)
    if(activeOneRmUserRef.current!==owner)return
    if(error){setTogetherMessage(error.code==='22023'?'This shared note cannot be published. Please revise it.':'Shared note save not confirmed. Your text remains available to edit.');return}
    setTogetherMessage('')
    await refreshTogether(id)
  }

  const endTogetherSession = async () => {
    if (!activeSession || activeSession.host_user_id !== session?.user?.id) return
    await supabase.from('shared_sessions').update({
      status:'completed',
      completed_at:new Date().toISOString()
    }).eq('id',activeSession.id)
    await refreshTogether(activeSession.id)
  }

  const repeatTogetherSession = async () => {
    if (!activeSession || activeSession.host_user_id !== session?.user?.id) return
    setTogetherMessage('Creating repeat session…')
    let created=null
    for(let attempt=0;attempt<4&&!created;attempt++){
      const code=randomJoinCode()
      const {data,error}=await supabase.from('shared_sessions').insert({
        join_code:code,
        host_user_id:session.user.id,
        program:activeSession.program,
        week:activeSession.week,
        lift:activeSession.lift,
        status:'open',
      }).select().single()
      if(!error) created=data
    }
    if(!created){setTogetherMessage('Could not create repeat session. Try again.');return}
    const displayName=socialDisplayName(profile?.display_name)
    await supabase.from('session_participants').insert({session_id:created.id,user_id:session.user.id,display_name:displayName})
    const priorHostResult=sessionResults.find(result=>result.user_id===activeSession.host_user_id)
    if(priorHostResult?.workout?.shared_template){
      await supabase.from('session_results').upsert({
        session_id:created.id,user_id:session.user.id,
        workout:{shared_template:priorHostResult.workout.shared_template,shared_meta:priorHostResult.workout.shared_meta||null},
        total_volume:0,estimated_1rm:null,completed_at:null,updated_at:new Date().toISOString()
      },{onConflict:'session_id,user_id'})
    }
    setActiveSession(created);setSessionResults([]);setTogetherMessage('')
    await refreshTogether(created.id)
  }

  const leaveTogetherView = () => {
    restorePersonalWorkout()
    setActiveSession(null)
    setParticipants([])
    setSessionResults([])
    setTogetherAction('')
    setInvitePanelOpen(false)
    setShowSessionQr(false)
    setQrScanning(false)
    setTogetherMessage('')
  }

  const secondary = plan.secondary
  const secondaryTarget = secondary?.pct != null ? targetWeight(tm,secondary.pct,workoutProgram.basis,classic531TrainingMaxOffset(workoutProgramId,week,lift)) : null
  const displayName = socialDisplayName(profile?.display_name,'You')
  const ownSessionResult = sessionResults.find(result => result.user_id === session?.user?.id)
  const sharedHostResult = activeSession ? sessionResults.find(result => result.user_id === activeSession.host_user_id) : null
  const sharedMeta = sharedHostResult?.workout?.shared_meta || null
  const sharedManagedPartners=sharedMeta?.managed_partners||[]
  const sharedManagedPartnerOneRms=Object.fromEntries(sharedManagedPartners.map(athlete=>[
    'managed:'+athlete.id,
    {
      displayName:athlete.display_name,
      Squat:athlete.Squat??'',
      Bench:athlete.Bench??'',
      Deadlift:athlete.Deadlift??'',
      Press:athlete.Press??'',
    }
  ]))
  const combinedSessionVolume = sessionResults.reduce((sum,result) => sum + Number(result.total_volume || 0),0)
  const maxWeeklyVolume = Math.max(1,...progress.weekly.map(item => item.volume))
  const nextMainIndex = log.main?.findIndex(set=>!set.done) ?? -1
  const mainSetsComplete = Boolean(log.main?.length) && log.main.every(set=>set.done)
  const nextBackoffIndex = log.backoffSets?.findIndex(set=>!set.done) ?? -1
  const backoffSetsComplete = !log.backoffSets?.length || log.backoffSets.every(set=>set.done)
  const nextAssistanceIndex = log.assistance?.findIndex(item=>item.setProgress?.length ? item.setProgress.some(set=>!set.done) : !String(item.result||'').trim()) ?? -1
  const conditioningSuggested = Boolean(plan.conditioning && plan.conditioning !== 'None')
  const conditioningPrescribed = Boolean(conditioningSuggested && !/^optional\b/i.test(String(plan.conditioning).trim()))
  const conditioningHasData = Boolean(log.metcon?.format || log.metcon?.name || log.metcon?.activity || log.metcon?.duration || log.metcon?.workTime || log.metcon?.restTime || log.metcon?.interval || log.metcon?.time || log.metcon?.rounds || log.metcon?.reps || log.metcon?.distance || log.metcon?.calories)

  const onWorkoutConflictResolved=async review=>{
              const owner=session.user.id
              if(workoutReadOwnerRef.current!==owner||review.local?.user_id!==owner)return
              if(['one_rep_maxes','training_maxes'].includes(review.table)){
                setStartupRetry(value=>value+1)
                return
              }
              const id=review.local.id
              if(review.table==='planned_workouts'){
                setPlannedToday(row=>row?.id===id?null:row)
                setResumeStandalonePlan(row=>row?.id===id?null:row)
                clearActiveWorkoutId(owner,id)
              }else if(review.table==='training_sessions'){
                setCompletedTrainingSessions(rows=>rows.filter(row=>row.id!==id))
                setTodayCompletedWorkouts(rows=>rows.filter(row=>row.id!==id))
              }
              await Promise.all([refreshPlannedToday(),refreshOneRmCandidates()])
            }
  useTeamProgressPublisher({userId:session?.user?.id,ready:!dataLoading&&!isGuestAccount(session?.user),tracks:trackedProgramsInfo,planned:plannedToday})
  const meNavActive=['me','history','progress','admin'].includes(activeTab)||(activeTab==='nutrition'&&window.history.state?.nutritionFrom==='me')
  if (authLoading) return <div className="loading-screen ws-account-loading"><img src={import.meta.env.BASE_URL+'icon.svg'} alt="" width="64" height="64"/><div role="status">Restoring your WorkSet session…</div>{authSlow&&<div><p>Session recovery is taking longer than expected. Your saved workouts are unchanged.</p><button type="button" className="secondary-action" onClick={()=>window.location.reload()}>Retry session recovery</button></div>}</div>
  if (passwordRecovery) return <RecoveryScreen onDone={() => setPasswordRecovery(false)} />
  if(rawSession&&accountAccess.route!=='active'&&!localOnly)return <AccountAccessScreen session={rawSession} access={accountAccess} onSignOut={async()=>{const {error}=await supabase.auth.signOut({scope:'local'});if(error)throw error;clearOfflineSession();setWorksetAccountOwner(null);setSession(null)}}/>
  if (!session) return <AuthScreen />
  if(startupError&&dataLoading)return <main className="workset-crash-screen" role="alert"><h1>WorkSet couldn’t open your workouts</h1><p>{startupError}</p><button type="button" onClick={()=>{setStartupError('');setStartupRetry(v=>v+1)}}>Try again</button><small>Your saved workouts have not been deleted.</small></main>
  if(dataLoading)return <StartupTodayShell key={session.user.id+':'+startupRetry} userId={session.user.id}/>

  return (
    <>
      <main className={'app'+(activeTab==='together'?' app-together':'')} {...togetherSwipeHandlers}>
        <header className={'app-header compact-app-header'+(activeTab==='today'?' header-today':activeTab==='admin'?' header-admin':'')}>
          <div>
            <button type="button" className="brand-lockup" aria-label="Workset home" onClick={openBrandHome}><img src={import.meta.env.BASE_URL+'icon.svg'} alt="" /><span>Work<b>Set</b></span></button>
            {activeTab!=='admin'&&<h1>{activeTab === 'today' ? 'Today' : activeTab === 'together' ? 'Together' : activeTab === 'program' ? 'Plan' : activeTab === 'whiteboard' ? 'Whiteboard' : activeTab === 'progress' ? 'Progress' : activeTab === 'history' ? 'History' : activeTab === 'nutrition' ? 'Nutrition' : activeTab === 'mobility' ? 'Warm-up & Cool-down' : 'Me'}</h1>}
            {appNavDepth>0&&!(activeTab==='today'&&completionSummary)&&activeTab!=='admin'&&activeTab!=='history'&&activeTab!=='me'&&activeTab!=='nutrition'&&activeTab!=='mobility'&&<button type="button" className="app-history-back workset-back-control" onClick={navigateBack}>← Back</button>}
          </div>
          <div className="ws-header-actions">
            <TrainingTimer key={session.user.id} activeTab={activeTab}/>
            <button type="button" className="ws-calendar-header-button" title="History & calendar" aria-label="History & calendar" onClick={()=>openHistory()}>
              <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3m2 0h3m-8 3h3"/></svg>
            </button>
            {!isGuestAccount(session.user)&&<>
            <InboxBell session={session} people={[...friends,...incomingFriendRequests,...outgoingFriendRequests]} onOpenInbox={openMeInbox}/>
            <button type="button" className="ws-messages-header-button" title="Messages"
              aria-label="Open messages" onClick={()=>openMeInbox({view:'messages'})}>
              <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"
                stroke="currentColor" fill="none" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-9.5a7.5 7.5 0 0 1 7.5-7.5h2A7.5 7.5 0 0 1 20 11.5Z"/>
                <path d="M7.5 11.5h8M7.5 14.5H13"/>
              </svg>
            </button>
            </>}
          </div>
          {activeTab==='admin'&&<div className="admin-header-detail"><button type="button" className="app-history-back workset-back-control" onClick={navigateBack}>← Back</button><h1>Admin</h1></div>}
        </header>

        <nav className="primary-nav">
          <button className={activeTab === 'today' ? 'active' : ''} aria-label="Today" aria-current={activeTab==='today'?'page':undefined} onClick={openToday}><b>●</b><span>Today</span></button>
          <button className={activeTab === 'together' ? 'active' : ''} aria-label="Together" aria-current={activeTab==='together'?'page':undefined} disabled={isGuestAccount(session.user)} onClick={() => navigateTo('together')}><b>⇄</b><span>Together</span>{(incomingTogetherInvites.length+incomingFriendRequests.length)>0&&<i className="nav-invite-badge">{incomingTogetherInvites.length+incomingFriendRequests.length}</i>}</button>
          <button className={activeTab === 'program' ? 'active' : ''} aria-label="Plan" aria-current={activeTab==='program'?'page':undefined} onClick={() => navigateTo('program')}><b>▦</b><span>Plan</span></button>
          <button className={activeTab === 'whiteboard' ? 'active' : ''} aria-label="Board" aria-current={activeTab==='whiteboard'?'page':undefined} onClick={() => navigateTo('whiteboard')}><b>□</b><span>Board</span></button>
          <button type="button" className={meNavActive?'active':''} aria-current={meNavActive?'page':undefined} onClick={openMe}><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="7.5" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg><span>Me</span></button>
        </nav>

        {(!offlineStatus.online||offlineStatus.pending>0||offlineStatus.syncing||offlineStatus.error)&&<div className={'offline-status-toast '+(!offlineStatus.online?'offline':offlineStatus.syncing?'syncing':'pending')} role="status">
          <strong>{syncPresentation(offlineStatus).title}</strong>
          <span>{syncPresentation(offlineStatus).description}</span>
          {offlineStatus.pending>0&&!offlineStatus.syncing&&<button type="button" className="offline-retry-button" aria-label="Review saved changes" onClick={()=>offlineStatus.workoutPending>0?setSyncReviewOwner(session.user.id):openTrack('app-data')}>Review</button>}
          {offlineStatus.online&&!offlineStatus.syncing&&(offlineStatus.pending>0||offlineStatus.error)&&!(offlineStatus.pending>0&&offlineStatus.review===offlineStatus.pending)&&
            <button type="button" className="offline-retry-button"
              onClick={()=>window.dispatchEvent(new Event('workset:retry-offline-sync'))}
              aria-label="Retry syncing saved WorkSet changes">Retry</button>}
        </div>}

        {guestEntryEnabled&&<GuestEmailBanner key={session.user.id} session={session} appUrl={appUrl}/>}

        <Suspense fallback={<div className="loading-card" role="status">Opening screen…</div>}>
        {activeTab === 'today' ? (
          completionSummary ? (
            <section className="page-section completion-review-page" aria-label="Workout summary"><section className="workout-complete-summary">
                <div className="completion-review-heading"><button type="button" className="workset-back-control" aria-label="Back to Today" onClick={openToday}>← Today</button><div className="completion-saved-inline"><div className="completion-check" aria-hidden="true">✓</div><span className="completion-save-badge" role="status">{completionSummary.offline?"Saved on device · waiting to sync":completionSummary.legacyOnly?"Saved to original workout log":"Workout saved"}</span></div></div>
                <div><span className="card-label">WORKOUT COMPLETE · SUMMARY</span><h2>{completionSummary.title||'Workout complete'}</h2><p>{completionSummary.program||trackedProgramsInfo.find(x=>x.key===plannedToday?.workout?.tracking_program_key)?.name||trackedTodayInfo?.name||'Workout'}</p></div>
                {completionSummary.outdoor?<div className="completion-outdoor-summary">
                  {completionSummary.outdoor.routeAvailable&&completionSummary.outdoor.points?.length>1&&<RouteMap points={completionSummary.outdoor.points} compact/>}
                  {completionSummary.outdoor.distanceManual
                    ?<p className="completion-gps-note">Distance entered manually; it is not a GPS measurement.</p>
                    :completionSummary.outdoor.gpsUnavailable
                    ?<p className="completion-gps-note" role="status">
                      {completionSummary.outdoor.gpsFixes>0
                        ?'GPS location was received, but no reliable movement was recorded. The workout time was saved.'
                        :'No GPS location was recorded. The workout time was saved; check Location permissions before your next outdoor activity.'}
                    </p>
                    :completionSummary.outdoor.distanceEstimated&&
                      <p className="completion-gps-note">{completionSummary.outdoor.distanceNote||'GPS distance is approximate; pace may be unavailable.'}</p>}
                  <div className="completion-stats outdoor-completion-stats">
                    <div><span>Distance{completionSummary.outdoor.distanceEstimated?' (estimate)':''}</span><strong>{completionSummary.outdoor.distanceLabel||Number(completionSummary.outdoor.miles||0).toFixed(2)+' mi'}</strong></div>
                    <div><span>Time</span><strong>{formatOutdoorDuration(completionSummary.outdoor.elapsedSeconds)}</strong></div>
                    <div><span>{completionSummary.outdoor.kind==='bike'?'Avg speed':'Avg pace'}</span><strong>{completionSummary.outdoor.kind==='bike'
                      ? (completionSummary.outdoor.avgMph?Number(completionSummary.outdoor.avgMph).toFixed(1)+' mph':'—')
                      : formatPace(completionSummary.outdoor.avgPaceSecPerMile)}</strong></div>
                    <div><span>Elevation</span><strong>{Math.round(Number(completionSummary.outdoor.elevationFt||0))} ft</strong></div>
                     {(completionSummary.outdoor.steps||0)>0&&<div><span>Steps</span><strong>{Number(completionSummary.outdoor.steps).toLocaleString()}</strong></div>}
                  </div>
                </div>:!completionSummary.workout?.quick_cardio&&!completionSummary.workout?.mobility?<div className="completion-stats">
                  <div><span>Exercises</span><strong>{completionSummary.exercises||0}</strong></div>
                  <div><span>Sets</span><strong>{completionSummary.sets||0}</strong></div>
                  <div><span>Volume</span><strong>{Number(completionSummary.volume||0).toLocaleString()} lb</strong></div>
                </div>:null}
                {communityShareResult?.userId===session.user.id&&communityShareResult?.sessionId===completionSummary.trainingSessionId&&communityShareResult.outcome==='unconfirmed'&&<p className="helper-text" role="status">Workout saved privately. The Community post could not be confirmed. {communityDiagnosticMessage(communityShareResult.diagnostic)}</p>}
                {sharedTextNotice?.userId===session.user.id&&sharedTextNotice?.sessionId===completionSummary.trainingSessionId&&<p className="helper-text" role="status">Workout saved privately. The shared workout details were withheld because some text could not be published.</p>}
                <WorkoutExport key={completionSummary.trainingSessionId||'completed'} row={completionSummary}/>
                <WorkoutFeeling key={session.user.id+':'+completionSummary.trainingSessionId} userId={session.user.id} sessionId={completionSummary.trainingSessionId}/>
                <CompletionReviewDetails summary={completionSummary}/>
                {completionSummary.challengeTestResults?.length>0&&<section className="simple-card challenge-test-summary">
                  <div className="section-heading"><div><span className="card-label">531 ORIGINAL CHALLENGE · WEEK {completionSummary.challengeTestWeek} TEST</span><h3>Estimated 1RM test results</h3></div></div>
                  <p className="helper-text">From your actual completed 100% training-max set. Excel formula: weight × (1 + reps × 0.0333). Week 6 results automatically power Weeks 7–12; Week 12 results are saved with your workout. Your other programs' saved 1RMs are unchanged.</p>
                  <div className="baseline-result-list">
                    {completionSummary.challengeTestResults.map(result=><article key={result.lift}>
                      <div className="baseline-result-head"><strong>{result.lift}</strong><span>{result.weight} lb × {result.reps} reps</span></div>
                      <div className="baseline-result-values"><strong>{Number(result.estimated_1rm).toFixed(2)} lb estimated 1RM</strong></div>
                    </article>)}
                  </div>
                </section>}
                {baselineFinishReview?.results?.length>0&&<section className="baseline-finish-review">
                  <div className="section-heading"><div><span className="card-label">STRENGTH BASELINE</span><h3>Review your calculated 1RMs</h3></div></div>
                  <p className="helper-text">Calculated from the best completed set for each tested lift using your actual reps. Nothing changes until you choose Use.</p>
                  <div className="baseline-result-list">
                    {baselineFinishReview.results.map(result=>{
                      const current=Number(oneRepMaxes[result.lift]||0)
                      const accepted=Boolean(baselineFinishReview.accepted?.[result.lift])
                      return <article key={result.lift} className={accepted?'accepted':''}>
                        <div className="baseline-result-head"><strong>{result.lift}</strong><span>{result.weight} × {result.reps}</span></div>
                        <div className="baseline-result-values">
                          <div><span>Current</span><b>{current?current.toFixed(2)+' lb':'—'}</b></div>
                          <div><span>Calculated</span><b>{Number(result.estimated_1rm).toFixed(2)} lb</b></div>
                        </div>
                        <button type="button" className={accepted?'secondary-action':'primary-action'} disabled={accepted} onClick={()=>acceptBaselineResult(result)}>
                          {accepted?'✓ Saved':`Use ${Number(result.estimated_1rm).toFixed(2)} lb`}
                        </button>
                      </article>
                    })}
                  </div>
                  {baselineFinishReview.results.length>1&&<button type="button" className="wide-button" onClick={acceptAllBaselineResults}>Use all calculated 1RMs</button>}
                  <small className="baseline-history-note">The actual test sets stay in workout history so you can always see where each estimate came from.</small>
                </section>}
                <div className="completion-review-actions">
                  <button type="button" className="primary-action" onClick={openToday}>Done · back to Today</button>
                  {completionSummary.trainingSessionId&&!completionSummary.offline&&<button type="button" className="secondary-action" onClick={()=>openHistory(completionSummary.trainingSessionId,true,true)}>Edit workout</button>}
                  {completionSummary.offline&&<><p className="helper-text">Your completed workout is saved on this device and is visible in Workout History while waiting to sync.</p><button type="button" className="secondary-action" onClick={()=>window.dispatchEvent(new Event('workset:retry-offline-sync'))}>Retry sync</button></>}
                  {completionSummary.trainingSessionId&&<button type="button" className="secondary-action" onClick={()=>openHistory(completionSummary.trainingSessionId,false,true)}>View saved workout</button>}
                </div>
              </section></section>
          ) : plannedToday ? (
            <PlannedWorkoutRunner
              key={plannedToday.user_id+':'+plannedToday.id}
              planned={plannedToday}
              communityUser={session.user}
              communityProfile={profile}
              oneRepMaxes={oneRepMaxes}
              onSaveOneRm={(name,value)=>setOneRm(name,value)}
              sharedSessionId={sharedWorkoutActive&&activeSession ? activeSession.id : null}
              partnerOneRms={sharedWorkoutActive ? {...sessionOneRms,...sharedManagedPartnerOneRms} : {}}
              cancelRequestToken={plannedBackCancelRequest}
              onCancelled={async({planned}={}) => {
                if(!planned?.id)return
                rememberWorkoutCancellation(planned.user_id,planned.id)
                if(workoutReadOwnerRef.current!==planned.user_id||plannedTodayRef.current?.id!==planned.id)return
                window.dispatchEvent(new Event('workoutboard:stop-rest-timer'))
                plannedTodayRef.current=null
                setPlannedToday(null)
                setResumeStandalonePlan(null)
                setPlannedBackCancelRequest(0)
                const state=window.history.state||{}
                const cleanUrl=new URL(window.location.href)
                cleanUrl.hash=''
                window.history.replaceState({...state,worksetWorkout:false,workoutId:null,todayView:'chooser'},'',cleanUrl.toString())
                setNextDayPreviewOpen(false)
                setExtraWorkoutOpen(false)
                setCompletionSummary(null)
                setBaselineFinishReview(null)
                setWorkoutStartError('')
                if(sharedWorkoutActive&&activeSession){
                  setSharedWorkoutActive(false)
                  setActiveTab('together')
                  void refreshTogether(activeSession.id).catch(()=>{})
                }
              }}
              onFinished={async(summary) => {
                clearActiveWorkoutId(session?.user?.id,plannedTodayRef.current?.id)
                plannedTodayRef.current=null
                setResumeStandalonePlan(null)
                setPlannedBackCancelRequest(0)
                const historyState=window.history.state||{}
                const cleanUrl=new URL(window.location.href)
                cleanUrl.hash=''
                window.history.replaceState({...historyState,worksetWorkout:false,workoutId:null,todayView:'chooser'},'',cleanUrl.toString())
                const finishedTrackingKey=plannedToday?.workout?.tracking_program_key||null
                const finishedTrack=finishedTrackingKey?trackedProgramsInfo.find(info=>info.key===finishedTrackingKey):null
                const programWillComplete=Boolean(finishedTrack&&finishedTrack.completed+1>=finishedTrack.total)
                setPlannedToday(null)
                if(sharedWorkoutActive&&activeSession){
                  setCompletionSummary(summary?{...summary,returnToTogether:true}:null)
                  await refreshTogether(activeSession.id)
                  if(!summary)setActiveTab('together')
                }else{
                  setCompletionSummary(summary||null)
                  if(summary?.strengthBaseline&&summary?.baselineResults?.length){
                    setBaselineFinishReview({
                      results:summary.baselineResults,
                      accepted:{},
                      sessionId:summary.trainingSessionId||null,
                    })
                  }else{
                    setBaselineFinishReview(null)
                  }
                  if(programWillComplete)setProgramCompletionPrompt({name:finishedTrack?.name||summary?.program||'Program'})
                  if(summary){
                    setTodayCompletedWorkouts(rows=>[{
                      id:summary.trainingSessionId||('just-finished-'+Date.now()),
                      training_session_id:summary.trainingSessionId||null,
                      title:summary.title,
                      program:summary.program,
                      total_volume:summary.volume||0,
                      completed_at:new Date().toISOString(),
                      outdoor_summary:summary.outdoor||null,
                      session_date:summary.sessionDate||localDateKey(),
                      workout:summary.workout||{exercises:[]},
                    },...rows.filter(row=>row.id!==summary.trainingSessionId)])
                  }
                  const advanceTrackedInfo=v=>{
                    if(!v)return v
                    const workoutsToday=(v.workoutsToday||0)+1
                    if(finishedTrackingKey!==v.key)return {...v,workoutsToday}
                    const completed=Math.min(v.total,v.completed+1)
                    const next=v.upcoming?.slice(1)||[]
                    const first=next[0]
                    return {...v,completedToday:true,workoutsToday,completed,upcoming:next,nextWeek:first?.week||v.nextWeek,nextDayIndex:first?.dayIndex??v.nextDayIndex,nextTitle:first?.title||'',complete:completed>=v.total}
                  }
                  setTrackedProgramsInfo(list=>list.map(advanceTrackedInfo))
                  setTrackedTodayInfo(advanceTrackedInfo)
                }
              }}
            />
          ) : trackedProgramsInfo.length && !(sharedWorkoutActive&&activeSession) ? (
            <section className="page-section tracked-today-state">


              {!nextDayPreviewOpen&&<section className="today-choice-screen">
                <div className="today-choice-heading">
                  <div className="today-heading-row">
                    <h2>What are we doing today?</h2>
                    <TodayCompletionPill key={session.user.id} rows={todayCompletedWorkouts} onOpen={openHistory} onReview={id=>openHistory(id)}/>
                  </div>
                  <p>Choose the thing you actually want to do today.</p>
                </div>

                <div className="today-choice-grid batch-c-today-grid batch-d-today-grid batch-e-today-grid">
                  {resumeStandalonePlan&&<button type="button" className="today-choice-resume" onClick={()=>activatePlannedWorkout(resumeStandalonePlan)}>
                    <span className="quick-start-icon">↻</span>
                    <strong>Resume {resumeStandalonePlan.title||'workout'}</strong>
                    <small>You have an unfinished workout from today</small>
                  </button>}
                  <TodayProgramHero tracks={trackedProgramsInfo} onStart={startTrackedWorkout} onChangeDay={openProgramContinuation} onPrograms={()=>navigateTo('program')}/>
                  <button type="button" className="today-choice-wod" aria-label="Workout of the Day" onClick={openDailyWorkout}>
                    <span className="quick-start-icon">★</span><strong>Workout of the Day</strong><small>Today's shared workout</small>
                  </button>
                  <button type="button" className="today-choice-free" onClick={openFreeWorkout}>
                    <span className="quick-start-icon">＋</span><strong>Free workout</strong><small>Build or add exercises yourself</small>
                  </button>
                  <button type="button" className="today-choice-run" onClick={()=>startStandaloneWorkout('run')}>
                    <span className="quick-start-icon activity-icon">🏃</span><strong>Run</strong><small>Easy run or any distance</small>
                  </button>
                  <button type="button" className="today-choice-bike" onClick={()=>startStandaloneWorkout('bike')}>
                    <span className="quick-start-icon activity-icon">🚴</span><strong>Bike</strong><small>Outdoor or stationary</small>
                  </button>
                  <button type="button" className="today-choice-walk" onClick={()=>startStandaloneWorkout('walk')}>
                    <span className="quick-start-icon activity-icon">🚶</span><strong>Walk</strong><small>Time, distance or both</small>
                  </button>
                  <button type="button" className="today-choice-conditioning" onClick={()=>startStandaloneWorkout('conditioning')}>
                    <span className="quick-start-icon">◇</span><strong>Other cardio</strong><small>Row, elliptical, sled, intervals</small>
                  </button>
                  <button type="button" className="today-choice-mobility" onClick={()=>openMobility('warmup')}>
                    <span className="quick-start-icon">◌</span><strong>Warm-up / Cool-down</strong><small>Agile 8 mobility · recovery</small>
                  </button>
                  <button type="button" className="today-choice-nutrition" onClick={()=>openNutrition('log')}>
                    <span className="quick-start-icon" aria-hidden="true">◈</span>
                    <strong>Food &amp; Water</strong>
                    <TodayNutritionSummary key={session.user.id} userId={session.user.id}/>
                  </button>
                </div>

                <WeeklyWorkoutSummary rows={completedTrainingSessions} todayRows={todayCompletedWorkouts} userId={session.user.id} onOpen={()=>openHistory()}/>
                <div className="today-choice-utility">
                  <button type="button" onClick={openStrengthBaselineOptions}>Strength baseline</button>
                  <button type="button" onClick={()=>navigateTo('program')}>Plan / programs</button>
                </div>
              </section>}

              {nextDayPreviewOpen&&<div id="today-program-continue" className="tracked-programs-today-list today-program-continue-panel">
                <button type="button" className="today-program-back workset-back-control" onClick={()=>window.history.back()}>← What are we doing today?</button>
                {trackedProgramsInfo.map(info=>{
                  const nextChoice=info.upcoming?.[0]||null
                  const weekChoices=info.weekChoices||[]
                  const selectedChoice=weekChoices.find(choice=>choice.trackingWorkoutKey===programPreviewChoiceKey)||nextChoice
                  const selectedIsNext=Boolean(selectedChoice&&nextChoice&&selectedChoice.trackingWorkoutKey===nextChoice.trackingWorkoutKey)
                  return <section className="simple-card tracked-program-today-card continue-program-card" key={info.key}>
                    <div className="section-heading">
                      <div><span className="card-label">CONTINUE WITH PROGRAM</span><h3>{info.name}</h3><small>{info.category}{info.durationLabel?' · '+info.durationLabel:''}</small></div>
                      <div className="progress-badge">{info.completed}/{info.total}</div>
                    </div>
                    <div className="program-progress-track"><div style={{width:(info.total?Math.min(100,info.completed/info.total*100):0)+'%'}}/></div>
                    {info.complete?<p className="helper-text">Program complete.</p>:selectedChoice&&<>
                      <section className="tracked-week-preview">
                        <div className="tracked-week-preview-head"><span>WEEK {info.currentWeek}</span><small>Tap a day to preview it</small></div>
                        <div className="tracked-week-preview-days">
                          {weekChoices.map(choice=>{
                            const dayNumber=Number(choice.dayIndex||0)+1
                            const isNext=Boolean(nextChoice&&choice.trackingWorkoutKey===nextChoice.trackingWorkoutKey)
                            const selected=choice.trackingWorkoutKey===selectedChoice.trackingWorkoutKey
                            const shortTitle=choice.title
                              .replace(/^Day\s*\d+\s*[-–]\s*/i,'')
                              .replace(/\s*\/\s*(Lower|Upper)\s*(Strength|Hypertrophy)?/i,'')
                            return <button
                              type="button"
                              key={choice.trackingWorkoutKey}
                              className={(selected?'selected ':'')+(isNext?'next ':'')+(choice.completed?'completed':'')}
                              aria-pressed={selected}
                              onClick={()=>setProgramPreviewChoiceKey(choice.trackingWorkoutKey)}
                            >
                              <span>Day {dayNumber}</span>
                              <b>{shortTitle}</b>
                              {(isNext||choice.completed)&&<em>{choice.completed?'✓ DONE':'NEXT'}</em>}
                            </button>
                          })}
                        </div>
                      </section>

                      <div className="tracked-next-workout">
                        <div className="tracked-next-label">
                          {selectedChoice.completed?<b className="alternate-day-badge">✓ DONE</b>:selectedIsNext?<b>NEXT</b>:<b className="alternate-day-badge">SELECTED</b>}
                          <span>Week {selectedChoice.week} · Day {Number(selectedChoice.dayIndex||0)+1}</span>
                        </div>
                        <div className="tracked-next-content">
                          <strong>{selectedChoice.title}</strong>
                          <div className="tracked-day-summary">
                            {(selectedChoice.exercises||[]).slice(0,4).map((exercise,exerciseIndex)=><div key={exerciseIndex}>
                              <b>{exercise.name}</b>
                              {exercise.prescription&&<small>{exercise.prescription}</small>}
                            </div>)}
                            {(selectedChoice.exercises||[]).length>4&&<details className="tracked-more-exercises" key={selectedChoice.trackingWorkoutKey}>
                              <summary>View {selectedChoice.exercises.length-4} more exercise{selectedChoice.exercises.length-4===1?'':'s'}</summary>
                              <div className="tracked-day-summary">{selectedChoice.exercises.slice(4).map((exercise,i)=><div key={i}><b>{exercise.name}</b>{exercise.prescription&&<small>{exercise.prescription}</small>}</div>)}</div>
                            </details>}
                            {!(selectedChoice.exercises||[]).length&&<em>Workout details available in Plan</em>}
                          </div>
                          {selectedChoice.note&&<small className="tracked-day-note">{selectedChoice.note}</small>}
                        </div>
                        {selectedChoice.completed
                          ? <div className="tracked-day-complete-note">✓ Completed</div>
                          : <button type="button" className="primary-action tracked-next-start" onClick={()=>startTrackedWorkout(info,{selectedWorkout:selectedChoice})}>
                              {selectedIsNext?'Start next workout':'Start this day'}
                            </button>}
                      </div>
                    </>}
                  </section>
                })}
              </div>}

              {!nextDayPreviewOpen&&extraWorkoutOpen&&<div className="same-day-sheet-backdrop" onClick={closeStrengthBaselineOptions}>
                <section className="same-day-sheet extra-workout-picker baseline-only-picker baseline-choice-sheet" onClick={e=>e.stopPropagation()}>
                  <div className="section-heading"><div><span className="card-label">STRENGTH BASELINE</span><h3>Test current strength</h3></div><button className="conditioning-remove" onClick={closeStrengthBaselineOptions}>×</button></div>
                  <button onClick={()=>startStrengthBaseline('full')}><strong>All 4</strong><span>Squat, bench, deadlift and press · 4-rep test sets</span></button>
                  <button onClick={()=>startStrengthBaseline('upper')}><strong>Upper</strong><span>Bench + press</span></button>
                  <button onClick={()=>startStrengthBaseline('lower')}><strong>Lower</strong><span>Squat + deadlift</span></button>
                </section>
              </div>}

              {workoutStartError&&<div className="status-message">{workoutStartError}</div>}
            </section>
          ) : !trackedProgramsInfo.length && !(sharedWorkoutActive&&activeSession) ? (
            <section className="page-section no-program-today">
              <section className="today-choice-screen">
                <div className="today-choice-heading">
                  <div className="today-heading-row">
                    <h2>What are we doing today?</h2>
                    <TodayCompletionPill key={session.user.id} rows={todayCompletedWorkouts} onOpen={openHistory} onReview={id=>openHistory(id)}/>
                  </div>
                  <p>Pick something simple, start a workout, or choose a program.</p>
                </div>
                <div className="today-choice-grid batch-c-today-grid batch-d-today-grid batch-e-today-grid">
                  {resumeStandalonePlan&&<button type="button" className="today-choice-resume" onClick={()=>activatePlannedWorkout(resumeStandalonePlan)}>
                    <span className="quick-start-icon">↻</span>
                    <strong>Resume {resumeStandalonePlan.title||'workout'}</strong>
                    <small>You have an unfinished workout from today</small>
                  </button>}
                  <TodayProgramHero checking={!programListConfirmed} onPrograms={()=>navigateTo('program')}/>
                  <button type="button" className="today-choice-wod" aria-label="Workout of the Day" onClick={openDailyWorkout}>
                    <span className="quick-start-icon">★</span><strong>Workout of the Day</strong><small>Today's shared workout</small>
                  </button>
                  <button type="button" className="today-choice-free" onClick={openFreeWorkout}>
                    <span className="quick-start-icon">＋</span><strong>Free workout</strong><small>Build or add exercises yourself</small>
                  </button>
                  <button type="button" className="today-choice-run" onClick={()=>startStandaloneWorkout('run')}>
                    <span className="quick-start-icon activity-icon">🏃</span><strong>Run</strong><small>Easy run or any distance</small>
                  </button>
                  <button type="button" className="today-choice-bike" onClick={()=>startStandaloneWorkout('bike')}>
                    <span className="quick-start-icon activity-icon">🚴</span><strong>Bike</strong><small>Outdoor or stationary</small>
                  </button>
                  <button type="button" className="today-choice-walk" onClick={()=>startStandaloneWorkout('walk')}>
                    <span className="quick-start-icon activity-icon">🚶</span><strong>Walk</strong><small>Time, distance or both</small>
                  </button>
                  <button type="button" className="today-choice-conditioning" onClick={()=>startStandaloneWorkout('conditioning')}>
                    <span className="quick-start-icon">◇</span><strong>Other cardio</strong><small>Row, elliptical, sled, intervals</small>
                  </button>
                  <button type="button" className="today-choice-mobility" onClick={()=>openMobility('warmup')}>
                    <span className="quick-start-icon">◌</span><strong>Warm-up / Cool-down</strong><small>Agile 8 mobility · recovery</small>
                  </button>
                  <button type="button" className="today-choice-nutrition" onClick={()=>openNutrition('log')}>
                    <span className="quick-start-icon" aria-hidden="true">◈</span>
                    <strong>Food &amp; Water</strong>
                    <TodayNutritionSummary key={session.user.id} userId={session.user.id}/>
                  </button>
                </div>
                <WeeklyWorkoutSummary rows={completedTrainingSessions} todayRows={todayCompletedWorkouts} userId={session.user.id} onOpen={()=>openHistory()}/>
              </section>

              {workoutStartError&&<div className="status-message">{workoutStartError}</div>}
            </section>
          ) : (
          <>
            {sharedWorkoutActive && activeSession && (
              <section className="together-banner">
                <div><span>WORKOUT TOGETHER</span><strong>Code {activeSession.join_code}</strong></div>
                <button onClick={() => navigateTo('together')}>{participants.length} people</button>
              </section>
            )}

            <section className="today-card">
              <div>
                <span className="card-label">{workoutProgram.shortName}</span>
                <h2>{lift} Day</h2>
                <p>Week {week} · {plan.phase} · {dayNames[lift]}</p>
                {plan.rule && <p className="rule-text">{plan.rule}</p>}
              </div>
            </section>

            {!tm && <div className="hint"><strong>No {lift} 1RM yet.</strong><span>Add it under Me → 1 Rep Maxes, or type working weights directly.</span></div>}

            <ExerciseHistoryStrip history={history} lift={lift} formatWeight={formatWeight} />
            <details className="today-collapsible">
              <summary><span><b>Workout Coach</b><small>Last performance, suggested load, warm-ups & PRs</small></span></summary>
              <WorkoutCoach session={session} lift={lift} log={log} history={history} tm={tm*.85+classic531TrainingMaxOffset(workoutProgramId,week,lift)} plan={plan} />
            </details>

            <section className="exercise-card exercise-accent-a">
              <div className="exercise-title">
                <div><span>MAIN LIFT</span><div className="exercise-heading-line"><h2>{lift}</h2><ExerciseHelp userId={session.user.id} name={lift} alternatives={movementAlternativesFor(lift)}/></div><small className="program-rest-label">Program rest: {plan.rest.main < 120 ? plan.rest.main+' sec' : plan.rest.main/60+' min'}</small></div>
                {previousWorkout && <small>Tap “Last” to reuse your previous set.</small>}
              </div>
              <div className="column-head"><span>SET / TARGET</span><span>WEIGHT</span><span>REPS</span><span>DONE</span></div>

              {log.main.map((set,i) => {
                const target = targetWeight(tm,set.pct,workoutProgram.basis,classic531TrainingMaxOffset(workoutProgramId,week,lift))
                const prev = previousWorkout?.main?.[i]
                return (
                  <div className={'set-row ' + (set.done ? 'completed ' : '') + (!set.done && i===nextMainIndex ? 'current-set' : '')} key={i}>
                    <div className="set-meta">
                      <strong>Set {i+1}</strong>
                      <span>{set.pctLabel || (set.pct != null ? set.pct + '%' : '')} × {set.reps}</span>
                      {target && <small>Target {target} lb</small>}
                      {prev && <button className="previous" type="button" onClick={() => usePrevious(i)}>Last {prev.weight || '—'} × {prev.actualReps || '—'}</button>}
                    </div>
                    <NumericInput value={set.weight} placeholder={target ? String(target) : 'lb'} step={5} onChange={v => updateMain(i,'weight',v)} />
                    <input className="reps-input" type="number" inputMode="numeric" value={set.actualReps}
                      onFocus={e => e.currentTarget.select()}
                      onChange={e => updateMain(i,'actualReps',e.target.value === '' ? '' : Number(e.target.value))} />
                    <button type="button" className={'check ' + (set.done ? 'checked' : '')} onClick={() => { const next=!set.done; updateMain(i,'done',next); if(next) { const override=Number(localStorage.getItem('wb-rest-override-'+plan.programId+'-'+String(lift).toLowerCase())||0); const seconds=override||plan.rest.main; window.dispatchEvent(new CustomEvent('workoutboard:rest-timer',{detail:{seconds}})) } }}>✓</button>
                  </div>
                )
              })}
              <ExerciseFeedback name={lift} value={log.main_feedback} onChange={patch=>{setSaveState('Unsaved');setLog(v=>({...v,complete:false,main_feedback:{...v.main_feedback,...patch}}))}}/>
            </section>

            {plan.jokers?.length>0 && (
              <section className="simple-card joker-card exercise-accent-b">
                <div className="section-heading">
                  <div><span className="card-label">OPTIONAL JOKERS</span><h3>{lift} Joker sets</h3><small className="program-rest-label">Same main lift · only use these when the top set moved well</small></div>
                  <ExerciseHelp userId={session.user.id} name={lift} alternatives={movementAlternativesFor(lift)}/>
                </div>
                <p className="helper-text">Jokers are optional heavier sets after your main 5/3/1 work. They are not separate assistance exercises.</p>
                <div className="joker-set-list">{(log.jokerSets||[]).map((set,i)=><div className={'joker-set-row '+(set.done?'completed':'')} key={i}>
                  <strong>{set.label}</strong>
                  <NumericInput value={set.weight} placeholder="lb" step={5} onChange={value=>{setSaveState('Unsaved');setLog(v=>({...v,complete:false,jokerSets:v.jokerSets.map((x,idx)=>idx===i?{...x,weight:value}:x)}))}}/>
                  <input className="reps-input" type="number" inputMode="numeric" placeholder="reps" value={set.reps} onChange={e=>{setSaveState('Unsaved');setLog(v=>({...v,complete:false,jokerSets:v.jokerSets.map((x,idx)=>idx===i?{...x,reps:e.target.value===''?'':Number(e.target.value)}:x)}))}}/>
                  <button type="button" className={'check '+(set.done?'checked':'')} onClick={()=>{const next=!set.done;setSaveState('Unsaved');setLog(v=>({...v,complete:false,jokerSets:v.jokerSets.map((x,idx)=>idx===i?{...x,done:next}:x)}));if(next)window.dispatchEvent(new CustomEvent('workoutboard:rest-timer',{detail:{seconds:180}}))}}>✓</button>
                </div>)}</div>
                <ExerciseFeedback name={lift+' joker sets'} value={log.joker_feedback} onChange={patch=>{setSaveState('Unsaved');setLog(v=>({...v,complete:false,joker_feedback:{...v.joker_feedback,...patch}}))}}/>
              </section>
            )}

            {secondary && (
              <section className={'simple-card '+exerciseAccent(plan.jokers?.length?2:1)}>
                <div className="section-heading">
                  <div><span className="card-label">{secondary.label}</span><h3>{secondary.title}</h3><div className="supplemental-movement-line"><strong>Movement: {secondary.label==='POWER / SPEED'?secondary.title:lift}</strong><ExerciseHelp userId={session.user.id} name={secondary.label==='POWER / SPEED'?secondary.title:lift} alternatives={secondary.label==='POWER / SPEED'?[]:movementAlternativesFor(lift)}/></div><small className="program-rest-label">Program rest: {plan.rest.secondary < 120 ? plan.rest.secondary+' sec' : plan.rest.secondary/60+' min'}</small></div>
                  <div className="supplemental-head-right">
                    {secondaryTarget && <strong className="target-pill">{secondaryTarget} lb</strong>}
                    {log.backoffSets?.length>0&&<span className="set-count-pill">{log.backoffSets.filter(x=>x.done).length}/{log.backoffSets.length} done</span>}
                  </div>
                </div>
                {secondary.pct != null && (
                  <label className="field-label"><span>Working weight</span>
                    <NumericInput value={log.backoffWeight} placeholder={secondaryTarget ? String(secondaryTarget) : 'lb'} step={5}
                      onChange={v => {setSaveState('Unsaved');setLog(x => ({...x,complete:false,backoffWeight:v}))}} />
                  </label>
                )}
                {log.backoffSets?.length>0&&<div className="set-progress-grid">
                  {log.backoffSets.map((set,i)=><button
                    type="button"
                    key={i}
                    className={'set-progress-button '+(set.done?'done ':'')+(mainSetsComplete&&!set.done&&i===nextBackoffIndex?'current-set':'')}
                    onClick={()=>{
                      const next=!set.done
                      setSaveState('Unsaved')
                      setLog(v=>({...v,complete:false,backoffSets:v.backoffSets.map((x,idx)=>idx===i?{...x,done:next}:x)}))
                      if(next){const seconds=plan.rest.secondary;window.dispatchEvent(new CustomEvent('workoutboard:rest-timer',{detail:{seconds}}))}
                    }}>
                    <strong>Set {i+1}</strong>
                    <span>{set.reps?set.reps+' reps':'Done?'}</span>
                    <b>{set.done?'✓':'○'}</b>
                  </button>)}
                </div>}
                <input className="text-input" placeholder={secondary.pct != null ? 'Optional note' : 'What you did / weight / reps'}
                  value={log.backoffNote}
                  onChange={e => {setSaveState('Unsaved');setLog(v => ({...v,complete:false,backoffNote:e.target.value}))}} />
                <ExerciseFeedback name={lift+' supplemental sets'} value={log.backoff_feedback} onChange={patch=>{setSaveState('Unsaved');setLog(v=>({...v,complete:false,backoff_feedback:{...v.backoff_feedback,...patch}}))}}/>
              </section>
            )}

            <section className="simple-card">
              <div className="section-heading"><div><span className="card-label">ASSISTANCE</span><h3>Log assistance work</h3></div></div>
              {log.assistance.map((item,i) => (
                <div className={'assist assist-with-progress '+exerciseAccent(i+1+(plan.jokers?.length?1:0)+(secondary?1:0))+' '+(mainSetsComplete&&backoffSetsComplete&&i===nextAssistanceIndex?'current-exercise':'')} key={item.name}>
                  <div className="assist-title-row">
                    <div className="assist-name-with-alt"><span>{item.name}<small className="assistance-rest-label"> · {plan.rest.assistance(item.name) < 120 ? plan.rest.assistance(item.name)+' sec' : plan.rest.assistance(item.name)/60+' min'} rest</small></span><ExerciseHelp userId={session.user.id} name={item.name} alternatives={movementAlternativesFor(item.name)}/></div>
                    {item.setProgress?.length>0&&<b>{item.setProgress.filter(x=>x.done).length}/{item.setProgress.length}</b>}
                  </div>
                  <input placeholder="weight × reps × sets" value={item.result}
                    onChange={e => {setSaveState('Unsaved');setLog(v => ({...v,complete:false,assistance:v.assistance.map((x,idx) => idx === i ? {...x,result:e.target.value} : x)}))}} />
                  {item.setProgress?.length>0&&<div className="set-progress-grid compact">
                    {item.setProgress.map((set,j)=><button
                      type="button"
                      key={j}
                      className={'set-progress-button '+(set.done?'done ':'')+(mainSetsComplete&&backoffSetsComplete&&i===nextAssistanceIndex&&!set.done&&j===item.setProgress.findIndex(x=>!x.done)?'current-set':'')}
                      onClick={()=>{
                        const next=!set.done
                        setSaveState('Unsaved')
                        setLog(v=>({...v,complete:false,assistance:v.assistance.map((x,idx)=>idx===i?{...x,setProgress:x.setProgress.map((sp,k)=>k===j?{...sp,done:next}:sp)}:x)}))
                        if(next)window.dispatchEvent(new CustomEvent('workoutboard:rest-timer',{detail:{seconds:plan.rest.assistance(item.name)}}))
                      }}>
                      <strong>Set {j+1}</strong><span>{set.reps?set.reps+' reps':'Done?'}</span><b>{set.done?'✓':'○'}</b>
                    </button>)}
                  </div>}
                  <ExerciseFeedback name={item.name} value={item} onChange={patch=>{setSaveState('Unsaved');setLog(v=>({...v,complete:false,assistance:v.assistance.map((x,idx)=>idx===i?{...x,...patch}:x)}))}}/>
                </div>
              ))}
            </section>

            {(conditioningSuggested || log.conditioningEnabled || conditioningHasData) ? (
              <details className="today-collapsible conditioning-tools" open={conditioningOpen} onToggle={e=>setConditioningOpen(e.currentTarget.open)}>
                <summary><span><b>Conditioning</b><small>{conditioningSuggested?plan.conditioning:'Optional'}</small></span></summary>
                <section className="simple-card embedded-tool-card">
                  {conditioningSuggested&&<p className="conditioning-suggestion"><strong>{conditioningPrescribed?'Program conditioning:':'Program suggestion:'}</strong> {plan.conditioning}</p>}
                  <MetconTracker
                    value={log.metcon}
                    onChange={metcon => {setSaveState('Unsaved');setLog(v=>({...v,complete:false,metcon,conditioningEnabled:true}))}}
                    onRemove={()=>{setConditioningOpen(false);setSaveState('Unsaved');setLog(v=>({...v,complete:false,conditioningEnabled:false,conditioning:'',metcon:{name:'',format:'',activity:'',duration:'',workTime:'',restTime:'',interval:'',rounds:'',reps:'',time:'',distance:'',calories:'',scale:'Rx',intensity:'Easy'}}))}}
                  />
                </section>
              </details>
            ) : (
              <button className="context-add-button" type="button" onClick={()=>{setConditioningOpen(true);setSaveState('Unsaved');setLog(v=>({...v,conditioningEnabled:true}))}}>+ Conditioning</button>
            )}

            <details className="today-collapsible workout-details">
              <summary><span><b>Workout details</b><small>Readiness, bodyweight, pain & notes</small></span></summary>
              <div className="today-details-body">
                <section className="metrics readiness-metrics">
                  <label><span>Sleep</span><input type="number" min="1" max="10" inputMode="numeric" placeholder="1-10" value={log.sleep || ''}
                    onChange={e => {setSaveState('Unsaved');setLog(v => ({...v,complete:false,sleep:e.target.value}))}} /></label>
                  <label><span>Energy</span><input type="number" min="1" max="10" inputMode="numeric" placeholder="1-10" value={log.energy || ''}
                    onChange={e => {setSaveState('Unsaved');setLog(v => ({...v,complete:false,energy:e.target.value}))}} /></label>
                  <label><span>Workout RPE</span><input type="number" inputMode="decimal" placeholder="1-10" value={log.rpe}
                    onChange={e => {setSaveState('Unsaved');setLog(v => ({...v,complete:false,rpe:e.target.value}))}} /></label>
                  <label><span>Bodyweight</span><input type="number" inputMode="decimal" placeholder="lb" value={log.bodyweight}
                    onChange={e => {setSaveState('Unsaved');setLog(v => ({...v,complete:false,bodyweight:e.target.value}))}} /></label>
                </section>
                <input className="text-input pain-input" placeholder="Pain / injury (optional)" value={log.pain || ''}
                  onChange={e => {setSaveState('Unsaved');setLog(v => ({...v,complete:false,pain:e.target.value}))}} />
                <textarea className="notes" placeholder="Quick workout note…" value={log.note}
                  onChange={e => {setSaveState('Unsaved');setLog(v => ({...v,complete:false,note:e.target.value}))}} />
              </div>
            </details>

            <div className="save-line">● {saveState}</div>
            {saveState!=='Saved'&&saveState!=='Saving…'&&<div className="row-actions"><button type="button" className="secondary-action" onClick={()=>saveWorkout(false)}>Save draft</button><button type="button" className="secondary-action" onClick={reviewClassicDraft}>Review versions</button></div>}
            {classicReview?.key===classicKey&&<section className="nutrition-review-alert"><strong>Classic workout draft</strong><details><summary>Device version</summary><pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(classicReview.local,null,2)}</pre></details><details><summary>Account version</summary><pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(classicReview.server?.workout||null,null,2)}</pre></details>{classicReview.server&&!classicReview.server.completed_at&&<button type="button" onClick={()=>resolveClassicDraft('device')}>Keep device progress</button>}<button type="button" onClick={()=>resolveClassicDraft('account')}>Keep account and preserve recovery copy</button><button type="button" onClick={()=>setClassicReview(null)}>Review later</button></section>}
            {!log.complete&&<button type="button" className="secondary-action cancel-workout-button" onClick={()=>setClassicCancelConfirm(true)}>Cancel workout</button>}
            {classicCancelConfirm&&<DialogPortal label="Cancel this workout?" onDismiss={()=>{if(!classicCancelling)setClassicCancelConfirm(false)}}><section className="cancel-workout-confirm">
              <strong>Cancel this workout?</strong>
              <p>Your in-progress entries will be discarded and will not count as a completed workout.</p>
              <div><button type="button" className="secondary-action" onClick={()=>setClassicCancelConfirm(false)} disabled={classicCancelling}>Keep workout</button><button type="button" className="danger-action" onClick={cancelClassicWorkout} disabled={classicCancelling}>{classicCancelling?'Cancelling…':'Yes, cancel'}</button></div>
            </section></DialogPortal>}
            <div className="finish-wrap">
              {profile?.community_opt_in===true&&<label className="finish-community-choice"><input type="checkbox" checked={!skipClassicCommunity} disabled={classicCancelling||saveState==='Saving…'} onChange={e=>setSkipClassicCommunity(!e.target.checked)}/> Post to Community <small>Only for this workout</small></label>}
              <button className={'finish ' + (log.complete ? 'done' : '')} onClick={finishWorkout} disabled={classicCancelling}>
                {log.complete ? '✓ WORKOUT FINISHED' : sharedWorkoutActive ? 'FINISH MY SHARED WORKOUT' : 'FINISH WORKOUT'}
              </button>
            </div>
          </>
          )
        ) : isGuestAccount(session.user)&&['together','admin'].includes(activeTab) ? (
          <section className="simple-card"><h2>Verify your email</h2><p>Community and account administration are available after verification. Your personal workouts are available now.</p><button type="button" className="primary-action" onClick={openToday}>Return to Today</button></section>
        ) : activeTab === 'together' ? (
          <section className="page-section together-swipe-area">
            <div className="segmented together-view-tabs">
              <button className={togetherView==='live'?'active':''} aria-pressed={togetherView==='live'} onClick={()=>setTogetherView('live')}>Friends &amp; Live</button>
              <button className={togetherView==='community'?'active':''} aria-pressed={togetherView==='community'} onClick={()=>setTogetherView('community')}>My Team</button>
              <button className={togetherView==='feed'?'active':''} aria-pressed={togetherView==='feed'} onClick={()=>setTogetherView('feed')}>Community</button>
            </div>
            {togetherView==='community' ? (
              <ProgramGroups session={session} key={session.user.id} profile={profile} friends={friends} programOptions={togetherProgramOptions} tracks={trackedProgramsInfo} planned={plannedToday}/>
            ) : togetherView==='feed' ? (
              <>
              <button type="button" className="community-wod-entry" aria-label="Workout of the Day" onClick={openDailyWorkout}><strong>★ Workout of the Day</strong><small>Today's shared workout ›</small></button>
              <LiveSessionRecaps session={session} profile={profile}/>
              <PlatformProgress
                view="community"
                session={session}
                profile={profile}
                setProfile={setProfile}
                communitySharing={communitySharing}
                communityShareResult={communityShareResult?.userId===session.user.id?communityShareResult:null}
                onCommunitySharingChange={changeCommunitySharing}
                friends={friends}
                incomingFriendRequests={incomingFriendRequests}
                outgoingFriendRequests={outgoingFriendRequests}
                onCommunityRelationshipChanged={refreshFriends}
                progress={progress}
                lifts={lifts}
                formatWeight={formatWeight}
                programs={programs}
                dbNameToProgram={dbNameToProgram}
              />
              </>
            ) : <>
            {!offlineStatus.online||!session.access_token||localOnly||togetherReady!==true ? (
              <div className="simple-card" role="status">
                <h2>{!offlineStatus.online||!session.access_token||localOnly||togetherReady==='offline'?'Together is offline':togetherReady===null?'Connecting to Together…':'Together is temporarily unavailable'}</h2>
                <p>{!offlineStatus.online||!session.access_token||localOnly||togetherReady==='offline'?'Reconnect to refresh friends, invitations and live sessions. Your saved workouts are still available in Today.':togetherReady===null?'Checking your friends and sessions.':togetherReady==='schema'?'The live workout service is unavailable. Contact WorkSet support if this continues.':'Could not refresh live workout information. Try again.'}</p>
                {friends.length>0&&<small>{friends.length} friend{friends.length===1?'':'s'} at last refresh · not live</small>}
                {offlineStatus.online&&session.access_token&&!localOnly&&togetherReady!==null&&<button type="button" className="secondary-action" onClick={()=>void refreshTogetherLobby()}>Retry Together</button>}
              </div>
            ) : !activeSession ? (
              <>
                {incomingTogetherInvites.length>0&&<section className="together-invite-inbox">
                  <div className="section-heading"><div><span className="card-label">INVITES</span><h3>Workout invitations</h3></div><b>{incomingTogetherInvites.length}</b></div>
                  <div className="together-invite-list">
                    {incomingTogetherInvites.map(invite=><article key={invite.id}>
                      <div><strong>{socialDisplayName(invite.sender_display_name)}</strong><span>invited you to train together</span></div>
                      <div>
                        <button type="button" className="secondary-action" onClick={()=>respondTogetherInvite(invite,'declined')}>Dismiss</button>
                        <button type="button" className="primary-action" onClick={()=>respondTogetherInvite(invite,'accepted')}>Join</button>
                      </div>
                    </article>)}
                  </div>
                </section>}

                {incomingFriendRequests.length>0&&<section className="together-friend-requests">
                  <div className="section-heading"><div><span className="card-label">FRIEND REQUESTS</span><h3>People adding you</h3></div><b>{incomingFriendRequests.length}</b></div>
                  <div className="friend-request-list">
                    {incomingFriendRequests.map(request=><article key={request.friendship_id}>
                      <div><strong>{request.display_name}</strong>{secondaryPublicHandle(request.display_name,request.username)&&<small>{secondaryPublicHandle(request.display_name,request.username)}</small>}<span>wants to be your Workset friend</span></div>
                      <div><button type="button" className="secondary-action" onClick={()=>respondFriendRequest(request,'declined')}>Decline</button><button type="button" className="primary-action" onClick={()=>respondFriendRequest(request,'accepted')}>Accept</button></div>
                    </article>)}
                  </div>
                </section>}

                <section className="simple-card together-friends-card">
                  <div className="section-heading">
                    <div><span className="card-label">FRIENDS</span><h3>Workset friends</h3></div>
                    <button type="button" className="secondary-action compact-action" onClick={()=>{setFriendAddOpen(v=>!v);setFriendMessage('')}}>+ Friend</button>
                  </div>
                  <p className="helper-text">Friends have their own Workset account. Select who you're training with and Workset will invite them when you start.</p>

                  {friends.length>0?<div className="together-partner-chips friend-chips">
                    {friends.map(friend=><div className="friend-chip-with-menu" key={friend.user_id}><button
                      type="button"
                      className={selectedFriendIds.includes(friend.user_id)?'selected':''}
                      onClick={()=>setSelectedFriendIds(ids=>ids.includes(friend.user_id)?ids.filter(id=>id!==friend.user_id):[...ids,friend.user_id])}
                    ><strong>{friend.display_name}</strong>{secondaryPublicHandle(friend.display_name,friend.username)&&<small>{secondaryPublicHandle(friend.display_name,friend.username)}</small>}<span>{selectedFriendIds.includes(friend.user_id)?'Training with you':'Friend'}</span></button><button type="button" className="member-menu-trigger" aria-label={'More actions for '+friend.display_name} onClick={()=>setFriendProfile(friend)}>⋮</button></div>)}
                  </div>:<p className="helper-text">No Workset friends yet. Add someone by their exact username or email.</p>}

                  {friendAddOpen&&<div className="friend-add-panel">
                    <UsernameFriendPanel key={session.user.id} session={session} displayName={profile?.display_name} onChanged={refreshFriends}/>
                    <h4 className="friend-email-heading">Or find by email</h4>
                    <label><span>Friend's email</span><input type="email" value={friendEmail} onChange={e=>{setFriendEmail(e.target.value);setFriendInviteAddress('');setFriendMessage('')}} placeholder="name@example.com"/></label>
                    <div><button type="button" className="secondary-action" onClick={()=>{setFriendAddOpen(false);setFriendEmail('');setFriendMessage('');setFriendInviteAddress('')}}>Cancel</button><button type="button" className="primary-action" onClick={requestWorksetFriend}>Find friend</button></div>
                    {friendInviteAddress&&<div className="friend-email-invite">
                      <p>No account yet for <strong>{friendInviteAddress}</strong>.</p>
                      <a className="primary-action" href={friendInviteMailto(friendInviteAddress,appUrl())}>Open email invitation</a>
                      <small>This opens your email app with a WorkSet signup link. Review and send the email yourself.</small>
                    </div>}
                  </div>}

                  {outgoingFriendRequests.length>0&&<div className="friend-pending-list">
                    <span>Pending</span>
                    <div>{outgoingFriendRequests.map(request=><b key={request.friendship_id}>{request.display_name}{secondaryPublicHandle(request.display_name,request.username)&&<small> {secondaryPublicHandle(request.display_name,request.username)}</small>}</b>)}</div>
                  </div>}

                  {friendMessage&&<p className="status-message friend-status-message">{friendMessage}</p>}

                  {friends.length>0&&<button type="button" className="together-manage-link" onClick={()=>setFriendManageOpen(v=>!v)}>{friendManageOpen?'Close friend management':'Manage friends'}</button>}
                  {friendManageOpen&&friends.length>0&&<div className="together-partner-manage-list">
                    {friends.map(friend=><div key={friend.user_id}><span>{friend.display_name}</span><div><button type="button" className="member-menu-trigger" aria-label={'More actions for '+friend.display_name} onClick={()=>setFriendProfile(friend)}>⋮</button></div></div>)}
                  </div>}
                  {friendProfile&&<MemberProfileSheet key={session.user.id+':'+friendProfile.user_id} userId={session.user.id} peer={friendProfile} isFriend={friends.some(f=>f.user_id===friendProfile.user_id)} onClose={()=>setFriendProfile(null)} onMessage={chatId=>{setFriendProfile(null);openMeInbox({view:'messages',chatId})}}/>}
                  <button type="button" className="wide-button together-groups-link" onClick={()=>setTogetherView('community')}>My Team · Follow program progress ›</button>
                </section>

                <section className="together-lobby-hero">
                  <span className="card-label">TRAIN TOGETHER</span>
                  <h2>{selectedFriendIds.length||selectedManagedAthleteIds.length?'Ready to train together?':'Start or join a workout'}</h2>
                  <p>{selectedFriendIds.length
                    ? 'Your selected friends will receive a Workset invite when you start.'
                    : 'Choose friends above, or start and share a code / QR.'}</p>
                  <div className="together-primary-actions">
                    <button type="button" className={togetherAction==='start'?'primary-action active':'primary-action'} onClick={()=>setTogetherAction(v=>v==='start'?'':'start')}>Start together</button>
                    <button type="button" className={togetherAction==='join'?'secondary-action active':'secondary-action'} onClick={()=>setTogetherAction(v=>v==='join'?'':'join')}>Join session</button>
                  </div>
                </section>



                {togetherAction==='start'&&<section className="together-flow-card">
                  <div className="section-heading"><div><span className="card-label">START TOGETHER</span><h3>Choose the workout</h3></div><button type="button" className="icon-close" onClick={()=>setTogetherAction('')}>×</button></div>
                  {(selectedFriendIds.length>0||selectedManagedAthleteIds.length>0)&&<div className="together-selected-partners"><span>Training with</span><strong>{[
                    ...friends.filter(friend=>selectedFriendIds.includes(friend.user_id)).map(friend=>friend.display_name),
                    ...managedAthletes.filter(a=>selectedManagedAthleteIds.includes(a.id)).map(a=>a.display_name),
                  ].join(' · ')}</strong></div>}
                  <div className="together-host-picker">
                    <label><span>Program</span><select value={togetherProgramChoice?.key||''} onChange={e=>{setTogetherProgramKey(e.target.value);setTogetherWeek(1);setTogetherWorkoutIndex(0)}}>{togetherProgramOptions.map(p=><option key={p.key} value={p.key}>{p.name}</option>)}</select></label>
                    <label><span>Week</span><select value={togetherWeek} onChange={e=>{setTogetherWeek(Number(e.target.value));setTogetherWorkoutIndex(0)}}>{Array.from({length:Number(togetherProgramChoice?.weeksCount||1)},(_,i)=>i+1).map(n=><option key={n} value={n}>Week {n}</option>)}</select></label>
                    <label><span>Workout</span><select value={togetherWorkoutIndex} onChange={e=>setTogetherWorkoutIndex(Number(e.target.value))}>{togetherWorkoutChoices.map((d,i)=><option key={i} value={i}>{d.title}</option>)}</select></label>
                  </div>
                  <div className="together-workout-preview"><strong>{togetherProgramChoice?.shortName||'Choose a program'}</strong><span>Week {togetherWeek} · {togetherWorkoutChoices[togetherWorkoutIndex]?.title||'Choose workout'}</span></div>
                  <button className="primary-action together-start-now" disabled={!togetherProgramChoice||!togetherWorkoutChoices.length} onClick={createTogetherSession}>Start together</button>
                </section>}

                {togetherAction==='join'&&<section className="together-flow-card">
                  <div className="section-heading"><div><span className="card-label">JOIN SESSION</span><h3>Code or QR</h3></div><button type="button" className="icon-close" onClick={()=>{setTogetherAction('');setQrScanning(false)}}>×</button></div>
                  <div className="join-row together-join-row">
                    <input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} maxLength="6" placeholder="ABC123" />
                    <button type="button" onClick={()=>joinTogetherSession()}>Join</button>
                  </div>
                  <button type="button" className="secondary-action together-scan-button" onClick={()=>{setQrScanMessage('');setQrScanning(v=>!v)}}>{qrScanning?'Stop camera':'Scan QR code'}</button>
                  {qrScanning&&<div className="together-qr-scanner"><video ref={qrVideoRef} playsInline muted/><div>Point the camera at a Workset join QR code.</div></div>}
                  {qrScanMessage&&<p className="status-message">{qrScanMessage}</p>}
                  {togetherMessage&&<p className="status-message">{togetherMessage}</p>}
                </section>}

                {recentTogetherSessions.length>0&&<section className="simple-card together-recent-card">
                  <div className="section-heading"><div><span className="card-label">RECENT</span><h3>Recent sessions</h3></div></div>
                  <div className="together-recent-list">
                    {recentTogetherSessions.map(row=><div key={row.id}>
                      <div><strong>{String(row.program||'').startsWith('archive:')?(archiveProgramById[String(row.program).slice(8)]?.name||'Archived program'):String(row.program||'').startsWith('classic:')?(programs[String(row.program).slice(8)]?.name||'Strength program'):row.program||'Shared workout'}</strong><span>Week {row.week}{String(row.program||'').startsWith('archive:')?'':row.lift?' · '+row.lift:''}</span></div>
                      <b>{row.status==='open'?'Live':'Finished'}</b>
                    </div>)}
                  </div>
                </section>}
              </>
            ) : (
              <>
                <section className="session-hero together-active-hero">
                  <div className="together-active-head">
                    <div>
                      <span className="card-label">{activeSession.status === 'open' ? 'LIVE NOW' : 'SESSION SUMMARY'}</span>
                      <h2>{sharedMeta?.program_name || programs[sharedProgramId]?.shortName || activeSession.program}</h2>
                      <p>{sharedMeta ? 'Week '+sharedMeta.week+' · '+sharedMeta.workout_title : 'Week '+activeSession.week+' · '+activeSession.lift}</p>
                    </div>
                    <div className="together-live-count"><strong>{participants.length+sharedManagedPartners.length}</strong><span>people</span></div>
                  </div>

                  {activeSession.status === 'open' && !ownSessionResult?.completed_at&&<button className="primary-action together-resume-button" onClick={openSharedWorkout}>{sharedWorkoutActive?'Resume workout':'Open my workout'}</button>}

                  <div className="together-session-share">
                    <div className="together-code-compact"><span>Join code</span><strong>{activeSession.join_code}</strong></div>
                    {activeSession.status==='open'&&<div className="together-share-actions">
                      <button type="button" onClick={shareSession}>Share</button>
                      <button type="button" onClick={()=>setShowSessionQr(v=>!v)}>{showSessionQr?'Hide QR':'QR code'}</button>
                      {activeSession.host_user_id===session.user.id&&<button type="button" onClick={()=>setInvitePanelOpen(v=>!v)}>Notify</button>}
                    </div>}
                  </div>

                  {showSessionQr&&<div className="together-qr-card">
                    {sessionQr?<img src={sessionQr} alt={'QR code to join Workset session '+activeSession.join_code}/>:<div className="qr-loading">Generating QR…</div>}
                    <div><strong>Scan to join</strong><span>or enter {activeSession.join_code}</span></div>
                  </div>}

                  {invitePanelOpen&&activeSession.host_user_id===session.user.id&&<div className="together-notify-panel">
                    <span>Invite to this workout</span>
                    {friends.length>0&&<>
                      <p>Your Workset friends</p>
                      <div className="active-session-friend-invites">{friends.map(friend=><button type="button" key={friend.user_id} onClick={()=>inviteFriendToActiveSession(friend)}>{friend.display_name}</button>)}</div>
                    </>}
                    <p>{friends.length?'Or invite another Workset user by exact email.':'Enter their exact Workset account email. They will get an invite inside Together.'}</p>
                    <div><input type="email" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="name@example.com"/><button type="button" onClick={sendTogetherInvite}>Send invite</button></div>
                  </div>}

                  {togetherMessage&&<p className="status-message">{togetherMessage}</p>}
                </section>

                <section className="summary-grid together-summary">
                  <div><span>People</span><strong>{participants.length+sharedManagedPartners.length}</strong></div>
                  <div><span>Finished</span><strong>{sessionResults.filter(r => r.completed_at).length}</strong></div>
                  <div><span>Combined volume</span><strong>{formatWeight(combinedSessionVolume)} lb</strong></div>
                </section>

                <section className="simple-card">
                  <div className="section-heading"><div><span className="card-label">SESSION TIMER</span><h3>Shared workout clock</h3></div></div>
                  <SharedTimer
                    session={activeSession}
                    isHost={activeSession.host_user_id === session.user.id}
                    onChanged={() => refreshTogether(activeSession.id)}
                  />
                </section>

                {activeSession.session_note !== undefined && (
                  <section className="simple-card">
                    <div className="section-heading"><div><span className="card-label">SESSION NOTE</span><h3>Group note</h3></div></div>
                    {activeSession.host_user_id === session.user.id ? (
                      <textarea
                        className="notes"
                        defaultValue={activeSession.session_note || ''}
                        placeholder="Shared cue, goal, substitutions, or session note…"
                        onBlur={e => saveTogetherNote(e.target.value)}
                      />
                    ) : (
                      <p className="helper-text">{activeSession.session_note || 'No shared note from the host.'}</p>
                    )}
                  </section>
                )}

                <section className="simple-card">
                  <div className="section-heading"><div><span className="card-label">PARTNERS</span><h3>Live results</h3></div></div>
                  <div className="partner-list">
                    {participants.map(person => {
                      const result = sessionResults.find(r => r.user_id === person.user_id)
                      return (
                        <div className="partner-row" key={person.user_id}>
                          <div>
                            <strong>{person.user_id===session.user.id?socialDisplayName(profile?.display_name,'You'):socialDisplayName(person.display_name)}{person.user_id === session.user.id ? ' (You)' : ''}</strong>
                            <span>{result?.completed_at ? 'Finished' : result ? 'Working' : 'Not started'}</span>
                          </div>
                          <div>
                            <strong>{result ? formatWeight(result.total_volume) + ' lb' : '—'}</strong>
                            <span>{result?.estimated_1rm ? 'e1RM ' + formatWeight(result.estimated_1rm) : ''}</span>
                          </div>
                        </div>
                      )
                    })}
                    {sharedManagedPartners.map(athlete=><div className="partner-row managed" key={'managed:'+athlete.id}>
                      <div><strong>{athlete.display_name}</strong><span>My Team · targets shown in workout</span></div>
                      <div><strong>—</strong><span>No login required</span></div>
                    </div>)}
                  </div>
                </section>

                {ownSessionResult?.completed_at && (
                  <div className="completed-callout">✓ Your workout is finished. Your personal history and this shared summary both have it.</div>
                )}

                {activeSession.host_user_id === session.user.id && activeSession.status === 'open' && (
                  <button className="secondary-action danger-lite" onClick={endTogetherSession}>End shared session</button>
                )}

                {activeSession.status === 'completed' && activeSession.host_user_id === session.user.id && (
                  <button className="primary-action" onClick={repeatTogetherSession}>Repeat this session</button>
                )}

                <button className="secondary-action" onClick={leaveTogetherView}>Leave this view</button>
                {togetherMessage && <p className="status-message">{togetherMessage}</p>}
              </>
            )}
            </>}
          </section>
        ) : activeTab === 'program' ? (
          <PlanPage key={session.user.id+':'+(currentImportRoute||'plan')}
            session={session}
            initialImportView={currentImportRoute==='program-upload'?'upload':currentImportRoute==='program-manage'?'manage':null}
            onMoreImportOptions={()=>openImportDestination('options','program-upload')}
            profile={profile}
            programs={programs}
            programOrder={programOrder}
            activeProgram={activeProgram}
            chooseProgram={chooseProgram}
            completedByWeek={completedByWeek}
            week={week}
            lifts={lifts}
            jumpToWorkout={jumpToWorkout}
            onTrackingChanged={refreshTrackedProgramsInfo}
            onProgramCompleted={track=>setProgramCompletionPrompt({name:track?.program_name||'Program'})}
            onStartStrengthBaseline={startStrengthBaseline}
            onScheduleClassicWorkout={scheduleClassicWorkoutFromPlan}
            onScheduleChanged={refreshPlannedToday}
            onOpenCommunity={()=>{setTogetherView('feed');navigateTo('together')}}
            oneRepMaxes={oneRepMaxes}
            onSaveStartingMaxes={queueOneRmPatch}
          />
        ) : activeTab === 'whiteboard' ? (
          <WhiteboardPage key={session.user.id+':'+(currentImportRoute||whiteboardWorkoutSection||'draw')} session={session} isAdmin={isAdmin} onStartWorkout={startReviewedWorkout} startError={workoutStartError} initialWorkoutSection={currentImportRoute==='whiteboard-create'?'create':currentImportRoute==='whiteboard-mine'?'mine':whiteboardWorkoutSection} onMoreImportOptions={()=>openImportDestination('options','whiteboard-create')}/>
        ) : activeTab === 'mobility' ? (
          <MobilitySession session={session} initialMode={mobilityMode}
            onBack={()=>Number(window.history.state?.worksetDepth||0)>0?navigateBack():navigateTo('today',{replace:true})}
            onSaved={async row=>{
              setCompletionSummary({title:row.title,program:row.program,workout:row.workout,trainingSessionId:row.id,volume:0})
              setBaselineFinishReview(null)
              navigateTo('today',{replace:true})
              await refreshPlannedToday()
            }}/>
        ) : activeTab === 'nutrition' ? (
          <NutritionPage key={(session?.user?.id||'')+':'+nutritionStartView}
            session={session} initialView={nutritionStartView} onBack={()=>Number(window.history.state?.worksetDepth||0)>0?navigateBack():navigateTo('today',{replace:true})}/>
        ) : activeTab === 'history' ? (
          <WorkoutHistory session={session} initialWorkoutId={historyWorkoutId} onOpenAnalytics={historyOpenedFromProgress?null:()=>openProgress('Overview')}
            legacyHistory={progress.completed}
            fromProgress={historyOpenedFromProgress}
            origin={window.history.state?.historyOrigin||null}
            fromCompletion={Boolean(window.history.state?.historyFromCompletion&&completionSummary)}
            onBack={navigateBack} onChanged={async row=>{
              if(row?.id){
                setCompletionSummary(current=>current?.trainingSessionId===row.id?{...current,workout:row.workout,title:row.title,volume:row.total_volume,sets:completionCounts(row.workout).sets,exercises:completionCounts(row.workout).exercises}:current)
                setTodayCompletedWorkouts(list=>list.map(x=>x.id===row.id?row:x))
                setCompletedTrainingSessions(list=>list.map(x=>x.id===row.id?row:x))
                if(row.legacy_log_id)setHistory(list=>list.map(x=>x.id===row.legacy_log_id?{...x,workout:row.workout,updated_at:row.updated_at}:x))
              }
              await Promise.all([refreshPlannedToday(),refreshOneRmCandidates()])
            }}/>
        ) : activeTab === 'progress' ? (
          <section className="page-section progress-page">
            <div className="progress-page-top">
              <div>
                <span className="card-label">YOUR PROGRESS</span>
                <h2>Progress & Analytics</h2>
                <p>Training trends and records. Choose a section below.</p>
              </div>
            </div>
            <PlatformProgress
              key={session.user.id}
              view="mine"
              session={session}
              profile={profile}
              setProfile={setProfile}
              progress={progress}
              lifts={lifts}
              formatWeight={formatWeight}
              programs={programs}
              dbNameToProgram={dbNameToProgram}
              trackedProgramInfo={trackedTodayInfo}
              trackedProgramsInfo={trackedProgramsInfo}
              initialSection={progressStartSection}
              oneRepMaxes={oneRepMaxes}
              onTrackStrength={()=>openTrack('strength')}
              onTrackMeasurements={()=>openTrack('measurements')}
              onSectionChange={section=>openProgress(section)}
              onOpenHistory={()=>openHistory()}
              onOpenWorkout={id=>openHistory(id)}
            />
            {progressStartSection==='Overview'&&<GuidanceProgress key={session.user.id} userId={session.user.id} rows={completedTrainingSessions} onOpenWorkout={id=>openHistory(id)}/>}
          </section>
        ) : activeTab === 'admin' ? (
          !isAdmin?<section className="page-section"><div className="simple-card" role="status"><h2>Account permissions</h2><p>{adminAccessStatus==='offline'?'Reconnect to verify access.':adminAccessStatus==='checking'?'Checking account permissions…':adminAccessStatus==='unavailable'?'Account permissions could not be verified.':'This account does not have access to Administration.'}</p>{adminAccessStatus==='unavailable'&&<button type="button" className="secondary-action" onClick={retryAdminAccess}>Retry permission check</button>}<button type="button" className="wide-button" onClick={()=>navigateTo('me',{replace:true})}>Back to Me</button></div></section>:
          <section className="page-section">
                {isAdmin&&<section className="simple-card admin-coaching-card my-team-card">
                  <div className="section-heading">
                    <div><span className="card-label">ADMIN · OPTIONAL COACHING</span><h3>Managed athletes</h3></div>
                    <button type="button" className="secondary-action compact-action" onClick={()=>openManagedAthleteEditor(null)}>+ Add person</button>
                  </div>
                  <p className="helper-text">Manage people without WorkSet accounts. Friends with accounts manage their own workouts and 1RMs in Together.</p>
                  {managedAthletes.length>0?<div className="together-partner-chips">
                    {managedAthletes.map(athlete=><button
                      type="button"
                      key={athlete.id}
                      className={selectedManagedAthleteIds.includes(athlete.id)?'selected':''}
                      onClick={()=>setSelectedManagedAthleteIds(ids=>ids.includes(athlete.id)?ids.filter(id=>id!==athlete.id):[...ids,athlete.id])}
                    ><strong>{athlete.display_name}</strong><span>{selectedManagedAthleteIds.includes(athlete.id)?'Selected for coaching session':'Team member'}</span></button>)}
                  </div>:<div className="my-team-empty"><strong>No team members yet</strong><span>Add someone you are coaching or tracking for.</span></div>}
                  {managedAthletes.length>0&&<button type="button" className="together-manage-link" onClick={()=>{setManagedAthleteEditorOpen(v=>!v);setManagedAthleteDraft({id:null,display_name:'',Squat:'',Bench:'',Deadlift:'',Press:''})}}>{managedAthleteEditorOpen?'Close team management':'Manage My Team'}</button>}
                  {managedAthleteEditorOpen&&managedAthletes.length>0&&<div className="together-partner-manage-list">
                    {managedAthletes.map(athlete=><div key={athlete.id}><span>{athlete.display_name}</span><div><button type="button" onClick={()=>openManagedAthleteEditor(athlete)}>Edit</button><button type="button" onClick={()=>deleteManagedAthlete(athlete)}>×</button></div></div>)}
                  </div>}
                  {managedAthleteEditorOpen&&<div className="managed-athlete-editor">
                    <label><span>Name</span><input className="text-input" value={managedAthleteDraft.display_name} onChange={e=>setManagedAthleteDraft(v=>({...v,display_name:e.target.value}))} placeholder="Team member name"/></label>
                    <div className="managed-athlete-max-grid">
                      {lifts.map(lift=><label key={lift}><span>{lift}</span><div className="input-with-unit"><input type="number" inputMode="decimal" value={managedAthleteDraft[lift]} onChange={e=>setManagedAthleteDraft(v=>({...v,[lift]:e.target.value===''?'':Math.max(0,Number(e.target.value)||0)}))} placeholder="0"/><b>lb</b></div></label>)}
                    </div>
                    <div className="managed-athlete-editor-actions"><button type="button" className="secondary-action" onClick={()=>setManagedAthleteEditorOpen(false)}>Cancel</button><button type="button" className="primary-action" onClick={saveManagedAthlete}>Save team member</button></div>
                    {managedAthleteDraft.id&&<button type="button" className="danger-lite" onClick={()=>deleteManagedAthlete(managedAthleteDraft)}>Remove from My Team</button>}
                  </div>}
                  {selectedManagedAthleteIds.length>0&&<button type="button" className="wide-button" onClick={()=>{setTogetherView('live');setTogetherAction('start');navigateTo('together')}}>Start selected coaching session</button>}
                  {managedAthleteMessage&&<p className="status-message" role="status">{managedAthleteMessage}</p>}
                </section>}
            <AdminPanel key={session.user.id} programs={programs} />
          </section>
        ) : (
          <MePage
            session={session}
            onReplayWelcomeTour={()=>setTourReplayFor(session.user.id)}
            displayName={displayName} onSaveDisplayName={saveDisplayName}
            onOpenHistory={()=>openHistory()}
            onReviewLatest={(todayCompletedWorkouts[0]?.id||completedTrainingSessions[0]?.id)?()=>openHistory(todayCompletedWorkouts[0]?.id||completedTrainingSessions[0]?.id):null}
            accountAccess={accountAccess}
            onOpenNutrition={openNutrition}
            onWorkoutConflictResolved={onWorkoutConflictResolved}
            onOpenProgress={()=>openProgress('Overview')}
            onOpenWeight={()=>openTrack('measurements')}
            onOpenPrograms={()=>navigateTo('program')}
            onImportDestination={openImportDestination} onImportPaste={()=>{setWorkoutStartError('');openFreeWorkoutRoute({view:'import'})}} importReturn={currentImportRoute==='options'} onImportBack={navigateBack}
            autoOpenSection={trackFocus}
            profile={profile} setProfile={setProfile}
            communitySharing={communitySharing} onCommunitySharingChange={changeCommunitySharing}
            progress={progress} lifts={lifts} formatWeight={formatWeight}
            programs={programs} dbNameToProgram={dbNameToProgram}
            oneRepMaxes={oneRepMaxes} strengthPending={Boolean(pendingUpsertsForTable(session.user.id,'one_rep_maxes').length||pendingUpsertsForTable(session.user.id,'training_maxes').length)} onSaveOneRm={(name,value)=>setOneRm(name,value,{notify:true})}
            oneRmWeight={oneRmWeight} setOneRmWeight={setOneRmWeight}
            oneRmReps={oneRmReps} setOneRmReps={setOneRmReps}
            oneRmEstimate={oneRmEstimate} oneRmRounded={oneRmRounded}
            oneRmTrainingMax={oneRmTrainingMax}
            oneRmLift={oneRmLift} setOneRmLift={setOneRmLift}
            oneRmNotice={oneRmNotice} calculatedOneRms={calculatedOneRms}
            baselineTestChoice={baselineTestChoice} setBaselineTestChoice={setBaselineTestChoice}
            onStartBaseline={startSelectedBaseline}
            trackedProgramsInfo={trackedProgramsInfo} personalProgramName={personalProgram.name}
            shareInvite={shareInvite} inviteState={inviteState}
            isAdmin={isAdmin} adminAccessStatus={adminAccessStatus} onRetryAdminAccess={retryAdminAccess} feedbackUnread={feedbackUnread}
            onOpenAdmin={()=>{setFeedbackUnread(0);navigateTo('admin')}}
            onSignOut={async()=>{
              const pending=getPendingOfflineCount(session.user.id)
              const guestWarning=isGuestAccount(session.user)?'Your guest account cannot be recovered after signing out unless you verify your email. ':''
              const signOutMessage=guestWarning+(pending?'You have '+pending+' pending updates. They will remain on this device for this account. Sign out anyway?':'Sign out of WorkSet on this device?')
              if(!await confirmWorkset(signOutMessage,{title:'Sign out?',confirmLabel:'Sign out',cancelLabel:'Stay'}))return
              try{
                // Sign out this device, not every other device's session.
                const {error}=await supabase.auth.signOut({scope:'local'})
                if(error)throw error
                writeMessageDrafts(session.user.id,{})
                clearNavigationMirror()
                clearOfflineSession()
                setWorksetAccountOwner(null)
                setSession(null)
              }catch(error){
                void noticeWorkset('Sign out could not finish. '+(error?.message||'Try again after reconnecting.'))
              }
            }}
            appUrl={appUrl()}
            onRefreshWorkset={refreshWorkset}
            refreshBlocked={updateBlocked}
            friends={friends} notificationPeople={[...friends,...incomingFriendRequests,...outgoingFriendRequests]} inboxRequest={inboxRequest} onInboxOpen={openMeInbox}
            homeRequest={inboxRequest.homeToken||0}
            onInboxOpenTogether={view=>{setTogetherView(view);navigateTo('together')}}
            onInboxAcceptLive={async sessionId=>{
              if(!sessionId){setTogetherView('live');navigateTo('together');return}
              const {data:joined}=await supabase.from('shared_sessions').select('*').eq('id',sessionId).maybeSingle()
              if(joined){setActiveSession(joined);await refreshTogether(joined.id)}
              setTogetherView('live');navigateTo('together')
            }}
          />
        )}

        </Suspense>
        <div className="bottom-space" />
      </main>

      <nav className="mobile-bottom-nav app-level-mobile-nav" aria-label="Workset mobile navigation">
        <button className={activeTab==='today'?'active':''} aria-label="Today" aria-current={activeTab==='today'?'page':undefined} onClick={openToday}><b>●</b><span>Today</span></button>
        <button className={activeTab==='together'?'active':''} aria-label="Together" aria-current={activeTab==='together'?'page':undefined} disabled={isGuestAccount(session.user)} onClick={()=>navigateTo('together')}><b>⇄</b><span>Together</span>{(incomingTogetherInvites.length+incomingFriendRequests.length)>0&&<i className="nav-invite-badge">{incomingTogetherInvites.length+incomingFriendRequests.length}</i>}</button>
        <button className={activeTab==='program'?'active':''} aria-label="Plan" aria-current={activeTab==='program'?'page':undefined} onClick={()=>navigateTo('program')}><b>▦</b><span>Plan</span></button>
        <button className={activeTab==='whiteboard'?'active':''} aria-label="Board" aria-current={activeTab==='whiteboard'?'page':undefined} onClick={()=>navigateTo('whiteboard')}><b>□</b><span>Board</span></button>
        <button type="button" className={meNavActive?'active':''} aria-current={meNavActive?'page':undefined} onClick={openMe}><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="7.5" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg><span>Me</span></button>
      </nav>

      <WelcomeTourController key={session.user.id} session={session} ready={!dataLoading&&!plannedToday&&!activeSession} replay={tourReplayFor===session.user.id} onReplayClosed={()=>setTourReplayFor(null)} onExplorePrograms={()=>navigateTo('program')}/>



      {releaseUpdate&&!updateBlocked&&activeTab!=='me'&&!Capacitor.isNativePlatform()&&<div className="release-update-toast" role="status">
        <div><strong>WorkSet update ready</strong><span>{updateBlocked?'Finish the workout and sync pending changes before updating.':'Safe to update — your workout data is preserved.'}</span></div>
        <button type="button" onClick={applyReleaseUpdate} disabled={updateBlocked}>{updateBlocked?'Later':'Update'}</button>
      </div>}

      {feedbackToast&&isAdmin&&<button className="admin-feedback-toast" onClick={()=>{setFeedbackUnread(0);setFeedbackToast(null);navigateTo('admin')}}>
        <span>New feedback · {feedbackToast.category}</span>
        <strong>{String(feedbackToast.message||'').slice(0,120)}</strong>
      </button>}

      {oneRmNotice&&<div className={'one-rm-save-toast '+(oneRmNotice.type==='error'?'error':'success')} role="status">{oneRmNotice.type==='success'?'✓ ':''}{oneRmNotice.text}</div>}

      {syncReviewOwner===session.user.id&&<WorkoutConflictRecovery key={'quick-sync:'+session.user.id} userId={session.user.id} onResolved={onWorkoutConflictResolved} quick onClose={()=>setSyncReviewOwner(null)}/>}
      {completedDeletePrompt&&<OverlayPortal onDismiss={()=>!deletingCompletedWorkout&&setCompletedDeletePrompt(null)}><div className="same-day-sheet-backdrop" onClick={()=>!deletingCompletedWorkout&&setCompletedDeletePrompt(null)}>
        <section className="same-day-sheet completed-workout-delete-sheet" onClick={e=>e.stopPropagation()}>
          <span className="card-label">DELETE WORKOUT</span>
          <h3>Delete this completed workout?</h3>
          <p>{completedDeletePrompt.title||'Workout'}{completedDeletePrompt.completed_at?' · '+new Date(completedDeletePrompt.completed_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):''}</p>
          <p>This removes it from your history and Community. This cannot be undone.</p>
          {workoutStartError&&<p className="delete-workout-error">{workoutStartError}</p>}
          <div>
            <button className="secondary-action" type="button" disabled={deletingCompletedWorkout} onClick={()=>setCompletedDeletePrompt(null)}>Keep workout</button>
            <button className="danger-action" type="button" disabled={deletingCompletedWorkout} onClick={()=>deleteCompletedWorkout(completedDeletePrompt)}>{deletingCompletedWorkout?'Deleting…':'Delete workout'}</button>
          </div>
        </section>
      </div></OverlayPortal>}

      {programCompletionPrompt&&!completionSummary&&<OverlayPortal onDismiss={()=>setProgramCompletionPrompt(null)}><div className="same-day-sheet-backdrop" onClick={()=>setProgramCompletionPrompt(null)}>
        <section className="same-day-sheet" onClick={e=>e.stopPropagation()}>
          <span className="card-label">PROGRAM COMPLETE</span>
          <h3>{programCompletionPrompt.name} complete. Update your 1 rep maxes?</h3>
          <p>Review workout-calculated estimates, enter a number manually, or start a strength baseline.</p>
          <div><button className="secondary-action" onClick={()=>setProgramCompletionPrompt(null)}>Not now</button><button className="primary-action" onClick={openOneRmReview}>Review 1RMs</button></div>
        </section>
      </div></OverlayPortal>}

      {freeRoute&&<OverlayPortal onDismiss={()=>{if(!freeHubBusyRef.current)closeFreeWorkout()}} onBack={backFreeWorkout}><div className="same-day-sheet-backdrop smart-builder-backdrop" onClick={()=>{if(!freeHubBusyRef.current)closeFreeWorkout()}}><section className="smart-builder-overlay" role="dialog" aria-modal="true" aria-label="Free workout builder" onClick={e=>e.stopPropagation()}>{freeRoute.view==='import'?<><button type="button" className="secondary-action workset-back-control" onClick={backFreeWorkout}>← Back</button><Suspense fallback={<p role="status">Opening import…</p>}><PastedWorkoutEditor key={session.user.id+':paste'} session={session} mode="paste" busyRef={freeHubBusyRef} onMoreImportOptions={activeTab==='today'?openMoreFreeImportOptions:null} onStart={input=>startReviewedWorkout(input,{source:'paste'})} startError={workoutStartError}/></Suspense></>:freeRoute.view==='generate'?<SmartProgramBuilder key={session.user.id} session={session} oneRepMaxes={oneRepMaxes} single onStart={startSmartWorkout} onClose={backFreeWorkout} onManual={()=>closeFreeWorkout(()=>void startStandaloneWorkout('free'))}/>:<FreeWorkoutHub key={session.user.id} userId={session.user.id} route={freeRoute} busyRef={freeHubBusyRef} onBack={backFreeWorkout} onNavigate={navigateFreeWorkout} onGenerate={()=>navigateFreeWorkout('generate')} onBuild={()=>navigateFreeWorkout('build')} onManualBuild={()=>closeFreeWorkout(()=>void startStandaloneWorkout('free'))} onImport={()=>{setWorkoutStartError('');navigateFreeWorkout('import')}} onPublic={()=>closeFreeWorkout(()=>{setWhiteboardWorkoutSection('public');setWorkoutStartError('');navigateTo('whiteboard')})} onStart={startSmartWorkout}/> }</section></div></OverlayPortal>}
      {pendingWorkoutStart&&<OverlayPortal onDismiss={()=>setPendingWorkoutStart(null)}><div className="same-day-sheet-backdrop" onClick={()=>setPendingWorkoutStart(null)}>
        <section className="same-day-sheet" onClick={e=>e.stopPropagation()}>
          <span className="card-label">ANOTHER WORKOUT TODAY</span>
          <h3>You already completed {todayCompletedWorkouts.length||trackedProgramsInfo[0]?.workoutsToday||trackedTodayInfo?.workoutsToday||1} workout{(todayCompletedWorkouts.length||trackedProgramsInfo[0]?.workoutsToday||trackedTodayInfo?.workoutsToday||1)===1?'':'s'} today.</h3>
          <p>Start <strong>{pendingWorkoutStart.label}</strong> anyway?</p>
          <div><button className="secondary-action" onClick={()=>setPendingWorkoutStart(null)}>Cancel</button><button className="primary-action" onClick={confirmPendingWorkout}>Yes, start it</button></div>
        </section>
      </div></OverlayPortal>}
    </>
  )
}

export default App
