import UsernameFriendPanel from './UsernameFriendPanel.jsx'
import AccountDeletionPanel from './AccountDeletionPanel.jsx'
import {AccountDeletionRequest} from './AccountDeletionRequest.jsx'
import {productionLifecycleEnabled} from './accountAccessRules.js'
const hostedDeletion=productionLifecycleEnabled(import.meta.env.VITE_WORKSET_DELETION_PRODUCTION,import.meta.env.VITE_SUPABASE_URL)
import GuestDeletionPanel from './GuestDeletionPanel.jsx'
import {guestDeletionPreview} from './guestDeletionClient.js'
import GuestEmailBanner from './GuestEmailBanner.jsx'
import {isGuestAccount,guestDisplayLabel} from './guestOnboarding.js'
import PrivacyPolicyLink from './PrivacyPolicyLink.jsx'
import CommunitySharingControl from './CommunitySharingControl.jsx'
import WorkoutConflictRecovery from './WorkoutConflictRecovery.jsx'
import {deletionPreviewEnabled} from './useAccountAccess.js'
import {BlockedMembers} from './BlockMember.jsx'
import {PostingStatus} from './ContentReport.jsx'
import {FeedbackPanel} from './platform'
import {InstallAppButton,AppUpdateControls,ExportDataButton} from './productFeatures'
import {AccountSecurityPanel,BackupRestorePanel,WorkoutSettingsPanel} from './advancedFeatures'
import {MeSection,MeDisplayNameEditor,MeOneRmEditor} from './MeSections'
import {ProgressToolbox} from './trainingTools'
import {useEffect,useRef,useState} from 'react'
import {isNativeAndroid} from './androidUpdates.js'
import WorksetInbox from './WorksetInbox.jsx'
import {ScreenErrorBoundary} from './WorksetErrorBoundary.jsx'
import ExerciseHistoryManager from './ExerciseHistoryManager.jsx'
import WhatsNewPage from './WhatsNewPage.jsx'
import {HelpTips} from './WelcomeTour.jsx'
import {downloadDiagnostics} from './diagnostics.js'

const SETTINGS_DESTINATIONS=[
  {view:'settings-account',title:'Account & Security',description:'Profile, password, privacy and blocked users',icon:'account'},
  {view:'settings-preferences',title:'Preferences',description:'Workouts, equipment, timers and shortcuts',icon:'preferences'},
  {view:'settings-import',title:'Import Workouts & Programs',description:'Paste, upload, scan and manage your workouts',icon:'import'},
  {view:'settings-data',title:'Data & Sync',description:'Exports, backup, restore and sync recovery',icon:'data'},
  {view:'settings-support',title:'App & Support',description:'Install, updates, help and feedback',icon:'support'},
]
const settingsDetail=view=>SETTINGS_DESTINATIONS.some(item=>item.view===view)
const settingDestination=section=>({
  'public-username':'settings-account',security:'settings-account','blocked-users':'settings-account',
  shortcuts:'settings-preferences',preferences:'settings-preferences',
  'app-data':'settings-data','app-install':'settings-support','app-updates':'settings-support',community:'settings-support',
})[section]
const storedMeView=state=>state?.meView==='settings'&&settingDestination(state.meTrack)?settingDestination(state.meTrack):state?.meView||'home'
function SettingsGlyph({name}){
 const paths={
  account:<><path d="M12 3 4 6v5c0 5 3.5 8 8 10 4.5-2 8-5 8-10V6z"/><path d="m9 12 2 2 4-4"/></>,
  preferences:<><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/></>,
  data:<><ellipse cx="12" cy="5" rx="7" ry="3"/><path d="M5 5v7c0 2 3 3 7 3s7-1 7-3V5M5 12v6c0 2 3 3 7 3s7-1 7-3v-6"/></>,
  import:<><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></>,
  support:<><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M10 17h4M10 6h4"/></>,
 }
 return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

/** The Me landing page is navigation-first, with secondary tools closed by default.
 * Existing tools are mounted only when explicitly expanded. */
export default function MePage({
  session,displayName,onSaveDisplayName,onOpenHistory,onReviewLatest,onOpenNutrition,onOpenProgress,
  onOpenWeight,onOpenPrograms,onReplayWelcomeTour,onWorkoutConflictResolved,accountAccess,
  profile,setProfile,progress,lifts,formatWeight,programs,dbNameToProgram,
  communitySharing,onCommunitySharingChange,
  oneRepMaxes,onSaveOneRm,strengthPending=false,oneRmWeight,setOneRmWeight,oneRmReps,setOneRmReps,
  oneRmEstimate,oneRmRounded,oneRmTrainingMax,oneRmLift,setOneRmLift,oneRmNotice,
  calculatedOneRms,baselineTestChoice,setBaselineTestChoice,onStartBaseline,
  trackedProgramsInfo,personalProgramName,shareInvite,inviteState,
  isAdmin,adminAccessStatus,onRetryAdminAccess,feedbackUnread,onOpenAdmin,onSignOut,appUrl,onRefreshWorkset,refreshBlocked=false,
  autoOpenSection=null,onImportDestination,onImportPaste,importReturn=false,onImportBack,
  friends=[],notificationPeople=friends,inboxRequest={id:0,view:'notifications',chatId:null,groupId:null},
  onInboxOpen,onInboxOpenTogether,onInboxAcceptLive,homeRequest=0,
}){
  if(isGuestAccount(session?.user))displayName=guestDisplayLabel(session.user.id)
  const savedNav=()=>window.history.state?.tab==='me'?window.history.state:null
  const [meView,setMeView]=useState(()=>storedMeView(savedNav()))
  const [settingsParent,setSettingsParent]=useState(()=>Boolean(savedNav()?.meSettingsParent))
  const handledHomeRequest=useRef(homeRequest)
  const savedInbox=()=>{const value=savedNav()?.meInbox;return value?.userId===session?.user?.id?value:null}
  const rememberInbox=(view,chatId=null)=>{
    const state=savedNav()
    if(state?.meView==='inbox'&&session?.user?.id)window.history.replaceState({...state,meInbox:{userId:session.user.id,requestId:inboxRequest?.id||0,view,chatId,groupId:null}},'',window.location.href)
  }
  const inboxStart=savedInbox()
  const useSavedInbox=Boolean(inboxStart&&(!inboxRequest?.id||inboxStart.requestId===inboxRequest.id))
  const shortcutKey='workset:me-shortcuts:'+session?.user?.id
  const [shortcuts,setShortcuts]=useState(()=>{try{const raw=localStorage.getItem(shortcutKey);if(raw===null)return ['weight','strength'];const x=JSON.parse(raw);return Array.isArray(x)?[...new Set(x)].filter(k=>['review','nutrition','weight','strength','progress'].includes(k)).slice(0,4):[]}catch{return []}})
  const [shortcutNotice,setShortcutNotice]=useState('')
  const shortcutOptions=[['review','Latest workout summary',onReviewLatest],['nutrition','Log food & water',onOpenNutrition],['weight','Log bodyweight',()=>jumpToTrack('measurements')],['strength','Update 1RMs',()=>jumpToTrack('strength')],['progress','View progress',onOpenProgress]]
  const toggleShortcut=key=>{
    if(!shortcuts.includes(key)&&shortcuts.length>=4){setShortcutNotice('Four shortcuts selected. Uncheck one to add another.');return}
    const next=shortcuts.includes(key)?shortcuts.filter(x=>x!==key):[...shortcuts,key]
    try{localStorage.setItem(shortcutKey,JSON.stringify(next));setShortcuts(next);setShortcutNotice('Shortcuts saved on this device.')}catch{setShortcutNotice('Could not save shortcuts.')}
  }
  const [trackTarget,setTrackTarget]=useState(()=>autoOpenSection||savedNav()?.meTrack||null)
  const [trackRequest,setTrackRequest]=useState(()=>autoOpenSection||savedNav()?.meTrack?1:0)
  const openMeView=(view,{replace=false,track=null}={})=>{
    const state=savedNav()
    const previous=state?storedMeView(state):meView
    const nestedSettings=!replace&&previous==='settings'&&settingsDetail(view)
    const nestedUpdates=!replace&&previous==='settings-support'&&view==='updates'
    if(state){
      if(previous==='updates'&&state.meUpdatesParent&&!replace&&view==='settings-support'){
        window.history.back()
        return
      }
      if(settingsDetail(previous)&&state.meSettingsParent&&!replace&&view==='settings'){
        window.history.back()
        return
      }
      if(view==='home'&&previous!=='home'&&state.meParent&&!replace){
        const levels=1+(state.meSettingsParent?1:0)+(previous==='updates'&&state.meUpdatesParent?1:0)
        window.history.go(-levels)
        return
      }
      if(view!==previous||track!==state.meTrack){
        const push=!replace&&((previous==='home'&&view!=='home')||nestedSettings||nestedUpdates)
        const parent=nestedSettings||(!replace&&Boolean(state.meSettingsParent)&&(settingsDetail(view)||view==='updates'))
        const next={...state,meView:view,meTrack:track,
          meParent:(previous==='home'&&push)||(!replace&&Boolean(state.meParent)&&view!=='home'),
          meSettingsParent:parent,meUpdatesParent:nestedUpdates,meFromProgress:!replace&&state.meFromProgress,
          worksetDepth:Math.max(0,Number(state.worksetDepth)||0)+(push?1:0)}
        if(push)window.history.pushState(next,'',window.location.href)
        else window.history.replaceState(next,'',window.location.href)
      }
    }
    setSettingsParent(nestedSettings||(!replace&&settingsParent&&(settingsDetail(view)||view==='updates')))
    setMeView(view)
    setTrackTarget(track)
    window.scrollTo({top:0,behavior:'auto'})
  }
  const backFromSettings=()=>{if(meView==='settings-import'&&importReturn){onImportBack?.();return}openMeView(settingsParent?'settings':'home')}
  // Keep account navigation accessible while the long security panel scrolls.
  // Measure actual sticky chrome rather than assuming one fixed mobile height.
  useEffect(()=>{
    if(meView!=='settings-account')return
    const header=document.querySelector('.me-account-header')
    const chrome=[...document.querySelectorAll('.app-header,.primary-nav')].filter(el=>el.getClientRects().length)
    if(!header)return
    const update=()=>{
      const bottom=Math.max(0,...chrome.map(el=>{
        const r=el.getBoundingClientRect(),s=getComputedStyle(el),t=parseFloat(s.top)
        return s.position==='sticky'&&Number.isFinite(t)?t+r.height:r.bottom
      }))
      header.style.setProperty('--me-account-sticky-top',Math.ceil(bottom)+'px')
    }
    update()
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(update):null
    chrome.forEach(el=>observer?.observe(el))
    window.addEventListener('resize',update)
    return()=>{observer?.disconnect();window.removeEventListener('resize',update)}
  },[meView])
  useEffect(()=>{
    const restore=event=>{
      if(event.state?.tab!=='me')return
      setMeView(storedMeView(event.state))
      setSettingsParent(Boolean(event.state.meSettingsParent))
      setTrackTarget(event.state.meTrack||null)
      if(event.state.meTrack)setTrackRequest(n=>n+1)
      window.scrollTo({top:0,behavior:'auto'})
    }
    window.addEventListener('popstate',restore)
    return()=>window.removeEventListener('popstate',restore)
  },[])
  useEffect(()=>{
    const nativeBack=event=>{
      if(meView==='home')return
      event.preventDefault()
      if(meView==='updates')openMeView('settings-support')
      else if(settingsDetail(meView))backFromSettings()
      else openMeView('home')
    }
    window.addEventListener('workset-native-back',nativeBack)
    return()=>window.removeEventListener('workset-native-back',nativeBack)
  },[meView,settingsParent])
  const jumpToTrack=section=>{
    openMeView(settingDestination(section)||'training',{track:section})
    setTrackTarget(section)
    setTrackRequest(request=>request+1)
    // MeSection aligns itself after opening, including deep-link requests.
  }
  useEffect(()=>{if(autoOpenSection)jumpToTrack(autoOpenSection)},[autoOpenSection])
  useEffect(()=>{
    if(!inboxRequest?.id)return
    if(savedNav()?.meView==='inbox'&&savedInbox()?.requestId===inboxRequest.id)return
    openMeView('inbox')
    const state=savedNav()
    if(state)window.history.replaceState({...state,meInbox:{userId:session?.user?.id,requestId:inboxRequest.id,view:inboxRequest.view,chatId:inboxRequest.chatId,groupId:inboxRequest.groupId}},'',window.location.href)
  },[inboxRequest?.id])
  useEffect(()=>{
    // Progress deep links to edit a specific field take precedence over the
    // header's previous "Me home" request.
    if(homeRequest===handledHomeRequest.current)return
    handledHomeRequest.current=homeRequest
    if(homeRequest>0&&!inboxRequest?.id&&!autoOpenSection)openMeView('home',{replace:Boolean(savedNav()?.meFromProgress)})
  },[homeRequest])
  return <section className={'page-section me-page me-view-'+meView} aria-label="Me">
    {meView==='home'?<>
    {displayName==='WorkoutAdmin'&&!isAdmin&&<section className="admin-setup-warning">
      <span className="card-label">ADMIN SETUP INCOMPLETE</span>
      <h3>WorkoutAdmin account exists, but the admin role has not been granted yet.</h3>
      <p>Run the admin migration and one-time grant query in Supabase. Then sign out and back in.</p>
    </section>}

    <MeDisplayNameEditor name={displayName} email={session?.user?.email} onSave={onSaveDisplayName} onSignOut={onSignOut}/>

    <div className="me-quick-action-header"><h3>Quick actions</h3><button type="button" onClick={()=>jumpToTrack('shortcuts')}>Customize shortcuts</button></div>
    {shortcutOptions.some(([key,,action])=>shortcuts.includes(key)&&action)&&<div className="me-personal-shortcuts" aria-label="Pinned actions">{shortcuts.map(key=>shortcutOptions.find(item=>item[0]===key)).filter(item=>item?.[2]).map(([key,label,action])=><button type="button" key={key} onClick={()=>action()}>{label} <span aria-hidden="true">›</span></button>)}</div>}
    <nav className="me-quick-links me-main-menu" aria-label="Me menu">
      <div className="me-menu-group" role="group" aria-label="Your training">
        <h3 className="me-section-group-label">Your training</h3>
      <button type="button" onClick={onOpenHistory}>
        <span className="me-shortcut-icon" aria-hidden="true">▦</span>
        <span><strong>Workout History</strong><small>Calendar and completed workouts</small></span>
        <b aria-hidden="true">›</b>
      </button>
      <button type="button" onClick={onOpenProgress}>
        <span className="me-shortcut-icon" aria-hidden="true">⌁</span>
        <span><strong>Progress &amp; Analytics</strong><small>Records, charts and training trends</small></span>
        <b aria-hidden="true">›</b>
      </button>
      <button type="button" onClick={onOpenNutrition}>
        <span className="me-shortcut-icon" aria-hidden="true">◈</span>
        <span><strong>Food &amp; Water</strong><small>Meals, hydration, calories and macro goals</small></span>
        <b aria-hidden="true">›</b>
      </button>
      <button type="button" onClick={()=>openMeView('training')}>
        <span className="me-shortcut-icon" aria-hidden="true">◆</span>
        <span><strong>Training &amp; Goals</strong><small>Strength numbers, body measurements and personal goals</small></span>
        <b aria-hidden="true">›</b>
      </button>
      </div>
      <div className="me-menu-group" role="group" aria-label="Account and help">
        <h3 className="me-section-group-label">Account &amp; help</h3>
      <button type="button" onClick={()=>openMeView('help')}>
        <span className="me-shortcut-icon" aria-hidden="true">?</span>
        <span><strong>Help &amp; Tips</strong><small>Getting started, installation and sharing</small></span><b aria-hidden="true">›</b>
      </button>
      <button type="button" onClick={()=>openMeView('settings')}>
        <span className="me-shortcut-icon" aria-hidden="true">⚙</span>
        <span><strong>Settings &amp; Account</strong><small>Preferences, security and support</small></span>
        <b aria-hidden="true">›</b>
      </button>
      <button type="button" className="me-version-shortcut" onClick={()=>jumpToTrack('app-updates')}>
        <span className="me-shortcut-icon" aria-hidden="true">↻</span><span><strong className="me-version-label">WorkSet v{__WORKSET_APP_VERSION__}</strong><small>Version &amp; updates</small></span><b aria-hidden="true">›</b>
      </button>
      </div>
    </nav>
    {adminAccessStatus==='unavailable'&&!isAdmin&&<div className="simple-card" role="status"><p>Account permissions could not be verified.</p><button type="button" className="secondary-action" onClick={onRetryAdminAccess}>Retry permission check</button></div>}
    {isAdmin&&<button type="button" className="me-admin-link" onClick={onOpenAdmin}>
      <span><strong>Administration</strong><small>Manage WorkSet and feedback</small></span>
      <span>{feedbackUnread?'('+feedbackUnread+' new) ':''}›</span>
    </button>}


    </>:meView==='help'?<>
    <div className="me-subpage-header">
      <button type="button" className="me-subpage-back workset-back-control" onClick={()=>openMeView('home')} aria-label="Back to Me">← Back</button>
      <h2>Help &amp; Tips</h2><p>Find your way around WorkSet.</p>
    </div>
    <div className="me-help-actions" aria-label="Getting started actions"><button type="button" className="wide-button" onClick={()=>jumpToTrack('app-install')}>{isNativeAndroid()?'App installation & updates':'Install WorkSet / home screen'} <span aria-hidden="true">›</span></button><button type="button" className="wide-button" onClick={shareInvite}>Share WorkSet</button>{inviteState&&<p role="status" className="me-inline-status">{inviteState}</p>}</div>
    <HelpTips onReplay={onReplayWelcomeTour}/>
    </>:meView==='inbox'?<>
    <div className="me-subpage-header">
      <button type="button" className="me-subpage-back workset-back-control" onClick={()=>openMeView('home')} aria-label="Back to Me">
        ← Back
      </button>
      <h2>Inbox &amp; Messages</h2>
      <p>Notifications, invitations and private conversations</p>
    </div>
      {isGuestAccount(session.user)?<p className="helper-text">Verify your email to use messages and invitations.</p>:<ScreenErrorBoundary key={session?.user?.id||'signed-out'} label="Messages" onExit={()=>openMeView('home')}>
      <WorksetInbox session={session} profile={profile} setProfile={setProfile} friends={friends} notificationPeople={notificationPeople}
        initialView={(useSavedInbox?inboxStart.view:inboxRequest?.id?inboxRequest.view:null)||'notifications'}
        initialChatId={(useSavedInbox?inboxStart.chatId:inboxRequest?.id?inboxRequest.chatId:null)||null}
        initialProgramGroupId={(useSavedInbox?inboxStart.groupId:inboxRequest?.id?inboxRequest.groupId:null)||null}
        onNavigation={rememberInbox}
        openRequest={inboxRequest?.id||0}
        onOpenTogether={onInboxOpenTogether} onAcceptLive={onInboxAcceptLive}/>
      </ScreenErrorBoundary>}

    </>:meView==='training'?<>
    <div className="me-subpage-header">
      <button type="button" className="me-subpage-back workset-back-control" onClick={()=>openMeView('home')} aria-label={savedNav()?.meFromProgress?'Back to Progress':'Back to Me'}>
        ← Back
      </button>
      <h2>Training &amp; Goals</h2>
      <p>Edit training details whenever you need to</p>
    </div>
    <div className="me-section-group">
      <h3 className="me-section-group-label">Strength tools</h3>
      <MeSection id="strength" title="Saved 1RMs"
        description="View and update your full one-rep maxes" icon="◆"
        openOnRequest={trackTarget==='strength'?trackRequest:0}>
        <section className="me-inner-card" aria-label="Current 1 rep maxes">
          <div className="me-inner-heading">
            <span className="card-label">SAVED STRENGTH</span>
            <h4>Your current 1RMs</h4>
          </div>
          <p>Enter your full actual or estimated 1RM, not your training max. Programs using TM calculate 85% automatically; other programs use the full saved 1RM. See each program's weight calculation in Plan.</p>
          {strengthPending&&<p role="status" className="helper-text">1RM and training max changes saved on this device. Pending synchronization.</p>}
          <MeOneRmEditor lifts={lifts} values={oneRepMaxes} onSave={onSaveOneRm}/>
        </section>
      </MeSection>

        <MeSection id="strength-calculator" title="1RM Calculator"
          description="Estimate a max from your weight and reps" icon="≈">
          <section className="me-inner-card" aria-label="1 rep max calculator">
          <div className="me-inner-heading">
            <span className="card-label">1RM CALCULATOR</span>
            <h4>Estimate from a rep set</h4>
            {oneRmEstimate>0&&<b className="one-rm-result">{oneRmRounded} lb</b>}
          </div>
          <p>Uses Epley: weight × (1 + reps ÷ 30). The result is an estimate, not a tested max.</p>
          <div className="one-rm-inputs">
            <label><span>Weight lifted</span><div className="input-with-unit">
              <input type="number" min="0" step="0.01" inputMode="decimal" value={oneRmWeight} placeholder="225"
                onFocus={e=>e.currentTarget.select()}
                onChange={e=>setOneRmWeight(e.target.value===''?'':Math.max(0,Number(e.target.value)))}/>
              <b>lb</b>
            </div></label>
            <label><span>Reps</span><input type="number" inputMode="numeric" min="1" max="15"
              value={oneRmReps} onFocus={e=>e.currentTarget.select()}
              onChange={e=>setOneRmReps(Math.max(1,Math.min(15,Number(e.target.value)||1)))}/></label>
          </div>
          {oneRmEstimate>0&&<div className="one-rm-summary">
            <div><span>Estimated 1RM</span><strong>{oneRmRounded} lb</strong></div>
            <div><span>85% training max</span><strong>{oneRmTrainingMax} lb</strong></div>
          </div>}
          {strengthPending&&<p role="status" className="helper-text">1RM changes saved on this device. Pending synchronization.</p>}
          {oneRmEstimate>0&&<div className="one-rm-apply">
            <label className="one-rm-add-to"><span>Add estimate to</span>
              <select value={oneRmLift} onChange={e=>setOneRmLift(e.target.value)}>
                <option value="">Choose lift…</option>
                {lifts.map(name=><option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <button type="button" className="wide-button" disabled={!oneRmLift||!oneRmRounded}
              onClick={()=>onSaveOneRm(oneRmLift,oneRmRounded)}>
              {oneRmNotice?.type==='success'&&oneRmNotice.name===oneRmLift&&Number(oneRmNotice.value)===Number(oneRmRounded)
                ?(oneRmNotice.pending&&strengthPending?'✓ Saved on device; pending sync':'✓ Saved '+oneRmLift+' at '+oneRmRounded+' lb')
                :oneRmLift?'Add '+oneRmRounded+' lb to '+oneRmLift+' 1RM':'Choose a lift to save this estimate'}
            </button>
          </div>}
          </section>
        </MeSection>

        <MeSection id="strength-estimates" title="Best estimated 1RMs"
          description="Calculated from completed workouts" icon="▥">
          <section className="me-inner-card" aria-label="Estimated 1 rep maxes">
          <div className="me-inner-heading"><span className="card-label">CALCULATED FROM WORKOUTS</span><h4>Best estimated 1RMs</h4></div>
          <p>Calculated from completed lift sets. Use a result or run a strength baseline to verify it.</p>
          <div className="one-rm-summary">
            {lifts.map(name=>{
              const candidate=calculatedOneRms[name]
              return <div key={name}>
                <span>{name}</span><strong>{candidate?candidate.value.toFixed(2)+' lb':'—'}</strong>
                {candidate&&<small>{candidate.weight} × {candidate.reps}</small>}
                {candidate&&<button type="button" onClick={()=>onSaveOneRm(name,candidate.value)}>Use</button>}
              </div>
            })}
          </div>
          </section>
        </MeSection>

        <MeSection id="strength-baseline" title="Strength Baseline Tests"
          description="Test one lift, upper/lower, or all four" icon="◉">
          <section className="me-inner-card" aria-label="Strength baseline tests">
          <div className="baseline-test-picker">
            <label htmlFor="me-baseline-choice" className="me-baseline-label">Start a strength baseline</label>
            <select id="me-baseline-choice" value={baselineTestChoice} onChange={e=>setBaselineTestChoice(e.target.value)}>
              <option value="">Choose a baseline test…</option>
              <option value="full">All 4 lifts</option>
              <option value="upper">Upper</option>
              <option value="lower">Lower</option>
              {lifts.map(name=><option key={name} value={'single:'+name}>Test {name}</option>)}
            </select>
            <button type="button" className="wide-button" disabled={!baselineTestChoice} onClick={onStartBaseline}>Start test</button>
          </div>
          </section>
        </MeSection>

      <h3 className="me-section-group-label">Personal tracking</h3>
      <MeSection id="exercise-names" title="Exercise Names &amp; History"
        description="Review and match exercise names at any time" icon="≡"
        openOnRequest={trackTarget==='exercise-names'?trackRequest:0}>
        <ExerciseHistoryManager session={session}/>
      </MeSection>

      <MeSection id="measurements" title="Weight &amp; Measurements"
        description="Log today's weight, body measurements and check-ins" icon="◫"
        openOnRequest={trackTarget==='measurements'?trackRequest:0}>
        <ProgressToolbox session={session} legacyHistory={progress.completed}
          formatWeight={formatWeight} onlyTab="Measurements"/>
      </MeSection>

      <MeSection id="goals" title="Training Goals"
        description="Set and update training targets" icon="◎"
        openOnRequest={trackTarget==='goals'?trackRequest:0}>
        <ProgressToolbox session={session} legacyHistory={progress.completed}
          formatWeight={formatWeight} onlyTab="Goals"/>
      </MeSection>


    </div>


    </>:meView==='updates'?<WhatsNewPage onBack={()=>openMeView('settings-support')}/>:<>
    <div className={"me-subpage-header"+(meView==='settings-account'?' me-account-header':'')}>
      <button type="button" className="me-subpage-back workset-back-control" onClick={()=>settingsDetail(meView)?backFromSettings():openMeView('home')} aria-label={meView==='settings-import'&&importReturn?'Back to import source':settingsDetail(meView)&&settingsParent?'Back to Settings':'Back to Me'}>← Back</button>
      <h2>{meView==='settings-import'?'Import':SETTINGS_DESTINATIONS.find(item=>item.view===meView)?.title||'Settings & Account'}</h2>
      <p>{SETTINGS_DESTINATIONS.find(item=>item.view===meView)?.description||'Manage your preferences and account'}</p>
    </div>
    <div className="me-section-group">
      {meView==='settings'||!settingsDetail(meView)?<>
        <nav className="me-settings-destinations" aria-label="Settings sections">
          {SETTINGS_DESTINATIONS.map(item=><button key={item.view} type="button" className="me-settings-link" data-settings-destination={item.view} onClick={()=>openMeView(item.view)}>
            <span className="me-section-icon"><SettingsGlyph name={item.icon}/></span>
            <span className="me-section-label"><strong>{item.title}</strong><small>{item.description}</small></span>
            <span className="me-section-chevron" aria-hidden="true">›</span>
          </button>)}
        </nav>
      </>:meView==='settings-account'?<>
        {!isGuestAccount(session.user)&&<MeDisplayNameEditor name={displayName} email={session.user.email} onSave={onSaveDisplayName}/>}
      {!isGuestAccount(session.user)&&<MeSection id="public-username" title="Public username" description="Manage your exact friend lookup handle" icon="@" openOnRequest={trackTarget==='public-username'?trackRequest:0}><UsernameFriendPanel key={session.user.id} session={session} displayName={profile?.display_name} manageOnly/></MeSection>}
      <MeSection id="security" title="Email, privacy & account deletion"
        description="Email, password, privacy and account choices" icon="♧" openOnRequest={trackTarget==='security'?trackRequest:0}>
        {isGuestAccount(session.user)?<GuestEmailBanner key={session.user.id} session={session} appUrl={appUrl}/>:<AccountSecurityPanel session={session} appUrl={appUrl}/>}
        <div className="me-inner-card"><h4>Privacy &amp; your data</h4><p>Review how WorkSet handles your information and your account choices.</p><PrivacyPolicyLink/>{!isGuestAccount(session.user)&&<CommunitySharingControl profile={profile} state={communitySharing} onChange={onCommunitySharingChange}/>}</div>
        {!deletionPreviewEnabled&&!(guestDeletionPreview&&isGuestAccount(session.user))&&<div className="me-inner-card"><h4>Delete account</h4><p>Account deletion fulfillment is currently restricted to staging.</p></div>}
        {session.user.is_anonymous!==true&&deletionPreviewEnabled&&(hostedDeletion?<AccountDeletionPanel key={session.user.id} request={accountAccess.request} onStatusChange={accountAccess.onStatusChange}/>:<AccountDeletionRequest key={session.user.id} userId={session.user.id}/>)}
        {isGuestAccount(session.user)&&guestDeletionPreview&&<GuestDeletionPanel key={session.user.id} session={session}/>}
        {session.user.is_anonymous===true&&hostedDeletion&&<GuestDeletionPanel key={session.user.id} session={session} hosted request={accountAccess.guestRequest} onStatusChange={accountAccess.onStatusChange}/>}
        {isGuestAccount(session.user)&&deletionPreviewEnabled&&!hostedDeletion&&<p>Guest deletion requires staging verification; no automatic cleanup is enabled.</p>}
      </MeSection>
      {!isGuestAccount(session.user)&&<MeSection id="blocked-users" title="Blocked users" description="View and manage your blocked members" icon="⊘" openOnRequest={trackTarget==='blocked-users'?trackRequest:0}><BlockedMembers key={'blocks:'+session.user.id} userId={session.user.id}/></MeSection>}
      </>:meView==='settings-preferences'?<>
      <MeSection id="shortcuts" title="Quick shortcuts" description="Pin up to four actions to Me" icon="★" openOnRequest={trackTarget==='shortcuts'?trackRequest:0}>
        <div className="me-inner-card"><p>Choose up to four actions, or leave them empty. To replace a shortcut, uncheck one first. Saved privately on this device.</p>
          <small>{shortcuts.length} of 4 selected</small>
          {shortcutOptions.map(([key,label])=><label className="me-shortcut-choice" key={key}><input type="checkbox" checked={shortcuts.includes(key)} onChange={()=>toggleShortcut(key)}/>{label}</label>)}
          {shortcutNotice&&<p role="status">{shortcutNotice}</p>}
        </div>
      </MeSection>
      <MeSection id="preferences" title="Workout Preferences"
        description="Timers, sound, vibration and equipment" icon="⚙" openOnRequest={trackTarget==='preferences'?trackRequest:0}>
        <WorkoutSettingsPanel session={session}/>
      </MeSection>
      </>:meView==='settings-import'?<>
        <section aria-label="Import options">
          <div className="me-settings-destinations">
            {[
              {title:'Paste workout',description:'Review written instructions for a single workout',action:onImportPaste},
              {title:'Upload workout day or program',description:'Open the existing Excel or CSV program importer',action:()=>onImportDestination?.('program-upload')},
              {title:'Scan whiteboard',description:'Take or choose a photo in Whiteboard Workouts',action:()=>onImportDestination?.('whiteboard-create')},
            ].map(item=><button key={item.title} type="button" className="me-settings-link" onClick={item.action}>
              <span className="me-section-label"><strong>{item.title}</strong><small>{item.description}</small></span><span className="me-section-chevron" aria-hidden="true">›</span>
            </button>)}
          </div>
          <h3>Manage imports</h3>
          <div className="me-settings-destinations">
            {[
              ['Imported days & programs','Find your saved programs in Plan','program-manage'],
              ['Saved workouts & whiteboard scans','Open My workouts in Whiteboard Workouts','whiteboard-mine'],
              ['Workout history','Review your recorded workout results','history'],
            ].map(([title,description,target])=><button key={target} type="button" className="me-settings-link" onClick={()=>onImportDestination?.(target)}>
              <span className="me-section-label"><strong>{title}</strong><small>{description}</small></span><span className="me-section-chevron" aria-hidden="true">›</span>
            </button>)}
          </div>
        </section>
      </>:meView==='settings-data'?<>
      <MeSection id="app-data" title="Training data & backup" description="Export, resolve conflicts, back up and restore" icon="▣" openOnRequest={trackTarget==='app-data'?trackRequest:0}>
        <div className="me-inner-card">
          <div className="me-inner-heading"><span className="card-label">EXPORT</span><h4>Training history CSV</h4></div>
          <p>Download your completed session history.</p>
          <ExportDataButton userId={session.user.id}/>
        </div>
        <WorkoutConflictRecovery key={'workout-recovery:'+session.user.id} userId={session.user.id} onResolved={onWorkoutConflictResolved}/>
        <BackupRestorePanel session={session}/>
      </MeSection>
      </>:meView==='settings-support'?<>
      <MeSection id="app-updates" title="Installation & updates" description={'v'+__WORKSET_APP_VERSION__+' · Manage WorkSet on this device'} icon="↻" openOnRequest={['app-install','app-updates'].includes(trackTarget)?trackRequest:0}>
        <AppUpdateControls onRefresh={onRefreshWorkset} refreshBlocked={refreshBlocked}/>
        {!isNativeAndroid()&&<InstallAppButton/>}
      </MeSection>
      <button type="button" className="whats-new-link me-settings-link" onClick={()=>openMeView('updates')}>
        <span className="me-section-icon" aria-hidden="true">✦</span>
        <span className="me-section-label"><strong>What's New</strong><small>New features and improvements</small></span>
        <span className="me-section-chevron" aria-hidden="true">›</span>
      </button>
      <MeSection id="community" title="Community & feedback"
        description="Invitations and feedback" icon="♧" openOnRequest={trackTarget==='community'?trackRequest:0}>
        <div className="me-inner-card">
          <div className="me-inner-heading"><span className="card-label">INVITE</span><h4>Invite someone</h4></div>
          <p>Everyone receives their own account, programs, maxes, history and progress.</p>
          <button type="button" className="wide-button invite-button" disabled={isGuestAccount(session.user)} onClick={shareInvite}>Share WorkSet</button>
          {inviteState&&<p role="status" className="me-inline-status">{inviteState}</p>}
        </div>
        <div className="me-inner-card"><h4>Community safety</h4><p>Keep WorkSet respectful. Harassment, threats, hate, sexual exploitation, spam and sharing another person's private information without permission are not allowed.</p><p>Use Report on a message or community post to request review, or Block member to stop direct contact. Reports may lead to content removal or temporary posting restrictions. Manage blocked members under Settings &amp; Account → Account &amp; Security.</p><p>For concerns, appeals or help with content that cannot be reported in the app, contact WorkSet support below.</p></div>
        {!isGuestAccount(session.user)&&<PostingStatus key={'posting-status:'+session.user.id} userId={session.user.id}/>}
        {!isGuestAccount(session.user)&&<FeedbackPanel session={session} profile={profile}/>}
        <div className="me-inner-card"><h4>WorkSet support</h4><p>Get help with your account, workouts, syncing and app updates.</p><a href="https://aalbertsberg-dotcom.github.io/WorkoutBoard/support/" target="_blank" rel="noopener noreferrer">Open support website</a></div>
        <div className="me-inner-card"><h4>App diagnostics</h4><p>Export a small local report of app errors and version information. No messages, workouts, account identifiers or authentication data are included.</p><button type="button" className="wide-button" onClick={downloadDiagnostics}>Export diagnostics</button></div>
      </MeSection>
      </>:null}
    </div>
    </>}
  </section>
}
