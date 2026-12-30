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
  autoOpenSection=null,
  friends=[],notificationPeople=friends,inboxRequest={id:0,view:'notifications',chatId:null,groupId:null},
  onInboxOpen,onInboxOpenTogether,onInboxAcceptLive,homeRequest=0,
}){
  if(isGuestAccount(session?.user))displayName=guestDisplayLabel(session.user.id)
  const savedNav=()=>window.history.state?.tab==='me'?window.history.state:null
  const [meView,setMeView]=useState(()=>savedNav()?.meView||'home')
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
    if(state){
      const previous=state.meView||'home'
      if(previous==='updates'&&state.meUpdatesParent&&!replace&&(view==='settings'||view==='home')){
        window.history.go(view==='home'&&state.meParent?-2:-1)
        return
      }
      if(view==='home'&&previous!=='home'&&state.meParent&&!replace){
        window.history.back()
        return
      }
      if(view!==previous||track!==state.meTrack){
        const nestedUpdates=!replace&&previous==='settings'&&view==='updates'
        const push=!replace&&((previous==='home'&&view!=='home')||nestedUpdates)
        const next={...state,meView:view,meTrack:track,meParent:(!nestedUpdates&&push)||(!replace&&state.meParent),meUpdatesParent:nestedUpdates,meFromProgress:!replace&&state.meFromProgress,
          worksetDepth:Math.max(0,Number(state.worksetDepth)||0)+(push?1:0)}
        if(push)window.history.pushState(next,'',window.location.href)
        else window.history.replaceState(next,'',window.location.href)
      }
    }
    setMeView(view)
    if(!track)setTrackTarget(null)
    window.scrollTo({top:0,behavior:'auto'})
  }
  useEffect(()=>{
    const restore=event=>{
      if(event.state?.tab!=='me')return
      setMeView(event.state.meView||'home')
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
      openMeView(meView==='updates'?'settings':'home')
    }
    window.addEventListener('workset-native-back',nativeBack)
    return()=>window.removeEventListener('workset-native-back',nativeBack)
  },[meView])
  const jumpToTrack=section=>{
    openMeView(['shortcuts','preferences','security','app-data','app-updates','community'].includes(section)?'settings':'training',{track:section})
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
        <span><strong>Settings &amp; Account</strong><small>Preferences, security and support</small><small className="me-version-label">WorkSet v{__WORKSET_APP_VERSION__} · Version &amp; updates</small></span>
        <b aria-hidden="true">›</b>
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
    <div className="me-help-actions" aria-label="Getting started actions"><button type="button" className="wide-button" onClick={()=>jumpToTrack('app-data')}>{isNativeAndroid()?'App installation & data':'Install WorkSet / home screen'} <span aria-hidden="true">›</span></button><button type="button" className="wide-button" onClick={shareInvite}>Share WorkSet</button>{inviteState&&<p role="status" className="me-inline-status">{inviteState}</p>}</div>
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


    </>:meView==='updates'?<WhatsNewPage onBack={()=>openMeView('settings')}/>:<>
    <div className="me-subpage-header">
      <button type="button" className="me-subpage-back workset-back-control" onClick={()=>openMeView('home')} aria-label="Back to Me">
        ← Back
      </button>
      <h2>Settings &amp; Account</h2>
      <p>Manage WorkSet preferences and your account</p>
    </div>
    <div className="me-section-group">
      <h3 className="me-section-group-label">Personal preferences</h3>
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
      <h3 className="me-section-group-label">Account &amp; data</h3>
      {!isGuestAccount(session.user)&&<MeSection id="public-username" title="Public username" description="Manage your exact friend lookup handle" icon="@"><UsernameFriendPanel key={session.user.id} session={session} displayName={profile?.display_name} manageOnly/></MeSection>}
      <MeSection id="security" title="Account & Security"
        description="Email confirmation and password access" icon="♧" openOnRequest={trackTarget==='security'?trackRequest:0}>
        {isGuestAccount(session.user)?<GuestEmailBanner key={session.user.id} session={session} appUrl={appUrl}/>:<AccountSecurityPanel session={session} appUrl={appUrl}/>}
        <div className="me-inner-card"><h4>Privacy &amp; your data</h4><p>Review how WorkSet handles your information and your account choices.</p><PrivacyPolicyLink/>{!isGuestAccount(session.user)&&<CommunitySharingControl profile={profile} state={communitySharing} onChange={onCommunitySharingChange}/>}</div>
        {!deletionPreviewEnabled&&!(guestDeletionPreview&&isGuestAccount(session.user))&&<div className="me-inner-card"><h4>Delete account</h4><p>Account deletion fulfillment is currently restricted to staging.</p></div>}
        {session.user.is_anonymous!==true&&deletionPreviewEnabled&&(hostedDeletion?<AccountDeletionPanel key={session.user.id} request={accountAccess.request} onStatusChange={accountAccess.onStatusChange}/>:<AccountDeletionRequest key={session.user.id} userId={session.user.id}/>)}
        {isGuestAccount(session.user)&&guestDeletionPreview&&<GuestDeletionPanel key={session.user.id} session={session}/>}
        {session.user.is_anonymous===true&&hostedDeletion&&<GuestDeletionPanel key={session.user.id} session={session} hosted request={accountAccess.guestRequest} onStatusChange={accountAccess.onStatusChange}/>}
        {isGuestAccount(session.user)&&deletionPreviewEnabled&&!hostedDeletion&&<p>Guest deletion requires staging verification; no automatic cleanup is enabled.</p>}
      </MeSection>
      {!isGuestAccount(session.user)&&<MeSection id="blocked-users" title="Blocked users" description="View and manage your blocked members" icon="⊘"><BlockedMembers key={'blocks:'+session.user.id} userId={session.user.id}/></MeSection>}
      <MeSection id="app-data" title="App & Data"
        description="Install, exports, backup and restore" icon="▣" openOnRequest={trackTarget==='app-data'?trackRequest:0}>
        <div className="me-inner-card">
          <div className="me-inner-heading"><span className="card-label">APP</span><h4>Install WorkSet</h4></div>
          {isNativeAndroid()
            ?<p>Installed Android app. Check for updates under App &amp; Support.</p>
            :<><p>Add WorkSet to your home screen. Check for updates or refresh WorkSet under App &amp; Support.</p>
                <InstallAppButton/></>}
        </div>
        <div className="me-inner-card">
          <div className="me-inner-heading"><span className="card-label">EXPORT</span><h4>Training history CSV</h4></div>
          <p>Download your completed session history.</p>
          <ExportDataButton userId={session.user.id}/>
        </div>
        <WorkoutConflictRecovery key={'workout-recovery:'+session.user.id} userId={session.user.id} onResolved={onWorkoutConflictResolved}/>
        <BackupRestorePanel session={session}/>
      </MeSection>
      <h3 className="me-section-group-label">App &amp; support</h3>
      <MeSection id="app-updates" title="App updates" description={'v'+__WORKSET_APP_VERSION__+' · Check updates'} icon="↻" openOnRequest={trackTarget==='app-updates'?trackRequest:0}>
        <AppUpdateControls onRefresh={onRefreshWorkset} refreshBlocked={refreshBlocked}/>
      </MeSection>
      <button type="button" className="whats-new-link me-settings-link" onClick={()=>openMeView('updates')}>
        <span className="me-section-icon" aria-hidden="true">✦</span>
        <span className="me-section-label"><strong>What's New</strong><small>New features and improvements</small></span>
        <span className="me-section-chevron" aria-hidden="true">›</span>
      </button>
      <MeSection id="community" title="Community & Support"
        description="Invitations and feedback" icon="♧" openOnRequest={trackTarget==='community'?trackRequest:0}>
        <div className="me-inner-card">
          <div className="me-inner-heading"><span className="card-label">INVITE</span><h4>Invite someone</h4></div>
          <p>Everyone receives their own account, programs, maxes, history and progress.</p>
          <button type="button" className="wide-button invite-button" disabled={isGuestAccount(session.user)} onClick={shareInvite}>Share WorkSet</button>
          {inviteState&&<p role="status" className="me-inline-status">{inviteState}</p>}
        </div>
        <div className="me-inner-card"><h4>Community safety</h4><p>Keep WorkSet respectful. Harassment, threats, hate, sexual exploitation, spam and sharing another person's private information without permission are not allowed.</p><p>Use Report on a message or community post to request review, or Block member to stop direct contact. Reports may lead to content removal or temporary posting restrictions. Manage blocked members under Settings &amp; Account.</p><p>For concerns, appeals or help with content that cannot be reported in the app, contact WorkSet support below.</p></div>
        {!isGuestAccount(session.user)&&<PostingStatus key={'posting-status:'+session.user.id} userId={session.user.id}/>}
        {!isGuestAccount(session.user)&&<FeedbackPanel session={session} profile={profile}/>}
        <div className="me-inner-card"><h4>WorkSet support</h4><p>Get help with your account, workouts, syncing and app updates.</p><a href="https://aalbertsberg-dotcom.github.io/WorkoutBoard/support/" target="_blank" rel="noopener noreferrer">Open support website</a></div>
        <div className="me-inner-card"><h4>App diagnostics</h4><p>Export a small local report of app errors and version information. No messages, workouts, account identifiers or authentication data are included.</p><button type="button" className="wide-button" onClick={downloadDiagnostics}>Export diagnostics</button></div>
      </MeSection>
    </div>


    <button type="button" className="signout-button me-signout" onClick={()=>{if(!isGuestAccount(session.user)||window.confirm('Your guest account cannot be recovered after signing out unless you verify your email. Sign out anyway?'))onSignOut()}}>Sign out</button>
    </>}
  </section>
}
