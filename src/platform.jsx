import {profilePublicName} from './publicIdentity.js'
import {readStartupBatch,confirmedReadRows} from './startupDeadline.js'
import {communityMemberLabel,communityMemberHandle,communityRelationshipActions,joinCommunityMembers,communityActionMessage} from './communityMembers.js'
import {communityErrorDiagnostic,communityDiagnosticMessage} from './communityWorkoutShare.js'
import {guestDisplayLabel,adminGuestRow,visibleAdminUsers,workoutCountLabel} from './guestOnboarding.js'
import {accountGateEnabled} from './accountAccessRules.js'
// Self-service production activation must never unlock the retired admin paths.
const deletionPreviewEnabled=accountGateEnabled(import.meta.env.VITE_WORKSET_DELETION_STAGING,import.meta.env.VITE_SUPABASE_URL)
import {ContentReport,AdminContentReports} from './ContentReport.jsx'
import {BlockMember} from './BlockMember.jsx'
import DetachedRestrictionReview from './DetachedRestrictionReview.jsx'
import CommunitySharingControl from './CommunitySharingControl.jsx'
import {AdminDeletionRequests} from './AccountDeletionRequest.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import {ProgramSuggestions} from './TrainingGuidance.jsx'
import SmartProgramBuilder from './SmartProgramBuilder.jsx'
import {progressWorkoutLink} from './historyNavigation.js'
import {completedMainLiftSets,strengthTrendFromCompletedSets,completedStrengthSets} from './personalRecords.js'
import {analyticsDay,analyticsDateKey,weeklyTrend,strengthSummary} from './analyticsTrends.js'
import {AnalyticsRange,WeeklyTrendChart,StrengthTrendSnapshot} from './AnalyticsCharts.jsx'
import { supabase } from './supabase'
import {attemptWorksetInviteEmail} from './inviteDelivery.js'
import {sendPendingFriendEmail} from './friendInviteEmail.js'
import { DialogPortal,OverlayPortal,confirmWorkset } from './worksetDialogs'
import { allArchivePrograms, archiveProgramById, makePlannedFromArchive } from './archivePrograms'
import {ORIGINAL_CHALLENGE_ID,originalChallengeStartingMaxes} from './originalChallengeCycle.js'
import ProgramUpload from './ProgramUpload.jsx'
import {canEditImportedProgram} from './importedProgramEdit.js'
import {importedProgramFromLibrary,importedProgramKey,makePlannedFromImported,validateReviewedProgram,normalizeReviewedProgram,normalizeProgramAuthor} from './importedPrograms.js'
import {programWeightNotes,programCalculationBasis} from './programWeightNotes.js'
import ProgramCommunity from './ProgramCommunity.jsx'
import ProgramPreviewDialog from './ProgramPreviewDialog.jsx'
import { ProgressToolbox, WorkoutTemplates } from './trainingTools'
import { AdvancedProgressCenter, PlannedWorkoutTools, ShareImportPanel, AdminDashboardSummary } from './advancedFeatures'
import { readOfflineState, writeOfflineState, upsertOfflineFirst } from './offline'
import { RouteMap, outdoorMetrics, formatPace, formatOutdoorDuration, outdoorActivityKind } from './outdoorTracking'
import { effectiveSteps } from './stepTracking'
import { hasReliableOutdoorRoute,hasVerifiedOutdoorRoute,outdoorDistancePresentation } from './trackingRules'

function startOfWeek(date = new Date()) {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  d.setHours(0,0,0,0)
  return d
}

function isoDate(date) {
  return date.toISOString().slice(0,10)
}

function localDateKey(value=new Date()) {
  const d=value instanceof Date?value:new Date(value)
  if(Number.isNaN(d.getTime()))return ''
  const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0')
  return `${y}-${m}-${day}`
}

function weekDays() {
  const start = startOfWeek()
  return Array.from({length:7},(_,i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return d
  })
}

function quickWorkoutPayload(lift, scheme, notes='') {
  const rx = scheme === '3x10' ? '3 × 10'
    : scheme === '5x5' ? '5 × 5'
    : scheme === '531-fsl' ? '65% × 5, 75% × 5, 85% × 5+; then FSL 5 × 5'
    : 'Custom - use notes'
  return {
    version:2,
    type:'flexible',
    scheme,
    notes,
    sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:'',
    exercises:[{id:'main',name:lift,prescription:rx,note:notes,result:'',done:false}],
  }
}


function AnalyticsLineChart({series=[],unit='lb',emptyText='Not enough data to draw this trend yet.',showPointLabels=false}) {
  const cleaned=series.map(item=>({
    ...item,
    points:(item.points||[])
      .filter(point=>analyticsDay(point?.date)&&Number.isFinite(Number(point.value))&&Number(point.value)>0)
      .sort((a,b)=>analyticsDay(a.date)-analyticsDay(b.date))
  })).filter(item=>item.points.length)
  const points=cleaned.flatMap(item=>item.points)
  if(!points.length)return <div className="empty-state action-empty"><strong>No chart data yet.</strong><span>{emptyText}</span></div>

  const times=points.map(point=>analyticsDay(point.date).getTime())
  const values=points.map(point=>Number(point.value))
  const minTime=Math.min(...times),maxTime=Math.max(...times)
  const minValue=Math.min(...values),maxValue=Math.max(...values)
  const width=720,height=230,left=65,right=22,top=18,bottom=26
  const x=time=>minTime===maxTime ? left+(width-left-right)/2 : left+((time-minTime)/(maxTime-minTime))*(width-left-right)
  const paddedMin=minValue===maxValue?minValue-Math.max(1,Math.abs(minValue)*.05):minValue
  const paddedMax=minValue===maxValue?maxValue+Math.max(1,Math.abs(maxValue)*.05):maxValue
  const y=value=>top+(1-(value-paddedMin)/Math.max(.000001,paddedMax-paddedMin))*(height-top-bottom)
  const dateLabel=value=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'})

  return <div className={"analytics-line-chart"+(showPointLabels?" analytics-chart-point-labels":"")}>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Training trend chart">
      {[0,.25,.5,.75,1].map(step=><g key={step}><line className="analytics-grid-line" x1={left} x2={width-right} y1={top+step*(height-top-bottom)} y2={top+step*(height-top-bottom)}/><text className="analytics-axis-label" x={left-5} y={top+step*(height-top-bottom)+4} textAnchor="end">{Number((paddedMax-step*(paddedMax-paddedMin)).toFixed(1)).toLocaleString()}</text></g>)}
      {cleaned.map((item,index)=>{
        const path=item.points.map((point,i)=>{
          const px=x(analyticsDay(point.date).getTime()),py=y(Number(point.value))
          return `${i?'L':'M'} ${px.toFixed(1)} ${py.toFixed(1)}`
        }).join(' ')
        const last=item.points.at(-1)
        return <g key={item.name} className={`analytics-series analytics-series-${index%4}`}>
          <path d={path}/>
          {item.points.map((point,i)=>{
            const px=x(analyticsDay(point.date).getTime()),py=y(Number(point.value))
            const label=Number(point.value).toLocaleString(undefined,{maximumFractionDigits:2})
            return <g key={i}><circle cx={px} cy={py} r={i===item.points.length-1?4:3}/>{showPointLabels&&item.points.length<=12&&<text className="analytics-point-label" x={px} y={Math.max(12,py-8)} textAnchor="middle">{label}</text>}</g>
          })}
        </g>
      })}
    </svg>
    <div className="analytics-chart-range"><span>{dateLabel(minTime)}</span><span>{dateLabel(maxTime)}</span></div>
    <div className="analytics-chart-legend">{cleaned.map((item,index)=>{
      const last=item.points.at(-1)
      return <div key={item.name} className={`analytics-legend-item analytics-series-${index%4}`}><i/><span>{item.name}</span><strong>{Math.round(Number(last?.value||0)).toLocaleString()} {unit}</strong></div>
    })}</div>
  </div>
}

function CommunityMemberProfile({item,userId,onClose,onRelationshipChanged}){
  const [menu,setMenu]=useState(false)
  const [action,setAction]=useState(null)
  const [member,setMember]=useState(item.member)
  const [busy,setBusy]=useState(true)
  const [message,setMessage]=useState('')
  const revision=useRef(0)
  const mutation=useRef(false)
  const label=communityMemberLabel(item,member)
  const handle=communityMemberHandle(item,member)
  const actions=communityRelationshipActions(member?.status)
  const refresh=async()=>{
    if(mutation.current)return
    const n=++revision.current
    setBusy(true)
    try{
      const {data,error}=await supabase.rpc('workset_community_friend',{p_post:item.id,p_peer:item.user_id,p_action:'status'})
      if(n!==revision.current)return
      if(error||data?.user_id!==item.user_id||data?.post_id!==item.id){setMember(null);setMessage('Member details could not be confirmed.');return}
      setMember(data)
    }catch{if(n===revision.current){setMember(null);setMessage('Member details could not be confirmed.')}}
    finally{if(n===revision.current)setBusy(false)}
  }
  useEffect(()=>{
    void refresh()
    const focus=()=>{if(document.visibilityState!=='hidden')void refresh()}
    window.addEventListener('focus',focus)
    document.addEventListener('visibilitychange',focus)
    return()=>{++revision.current;window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus)}
  },[item.id,userId])
  const run=async kind=>{
    if(busy||mutation.current||!member||navigator.onLine===false)return
    if(kind==='remove'&&!await confirmWorkset('Remove '+label+' from your friends?'))return
    if(mutation.current)return
    mutation.current=true
    const n=++revision.current
    setBusy(true);setMessage('');setMenu(false)
    try{
      const {data,error}=await supabase.rpc('workset_community_friend',{p_post:item.id,p_peer:item.user_id,p_action:kind})
      if(n!==revision.current)return
      if(error){setMember(null);setMessage('Request could not be confirmed. Refresh member details before retrying.');return}
      if(data?.user_id===item.user_id&&data?.post_id===item.id){
        setMember(data)
        const emailStatus=kind==='send'&&data.status==='outgoing'
          ?await sendPendingFriendEmail({client:supabase,owner:userId,result:data,peer:item.user_id,action:kind,isCurrent:()=>n===revision.current,deliver:attemptWorksetInviteEmail})
          :null
        if(n!==revision.current)return
        onRelationshipChanged?.(data)
        setMessage([communityActionMessage(kind,data,communityMemberLabel(item,data)),emailStatus].filter(Boolean).join(' '))
      }
      else{setMessage(communityActionMessage(kind,data,label));if(data?.status!=='rate_limited')setMember(null)}
    }catch{if(n===revision.current){setMember(null);setMessage('Request could not be confirmed. Refresh member details before retrying.')}}
    finally{mutation.current=false;if(n===revision.current)setBusy(false)}
  }
  const names={send:'Add Friend',pending:'Request Pending',cancel:'Cancel Request',accept:'Accept',decline:'Decline',friends:'Friends',remove:'Remove Friend',report:'Report post',reportUser:'Report member',block:'Block'}
  return <DialogPortal label={label} role="dialog" onDismiss={onClose}>
    <div className="community-member-profile">
      <div className="community-profile-heading"><div><small className="card-label">COMMUNITY MEMBER</small><h3>{label}</h3>{handle&&<small className="community-identity-handle">{handle}</small>}</div><button type="button" className="icon-close" aria-label="Close profile" onClick={onClose}>×</button></div>
      {!action&&<><div className="community-profile-actions">
        {actions.primary.map(kind=><button key={kind} type="button" className={['cancel','decline'].includes(kind)?'secondary-action':'primary-action'} disabled={busy||['pending','friends'].includes(kind)} onClick={()=>void run(kind)}>{names[kind]}</button>)}
        {actions.menu.length>0&&<button type="button" className="secondary-action community-profile-menu" aria-label="More member actions" aria-expanded={menu} disabled={busy} onClick={()=>setMenu(v=>!v)}>⋮</button>}
      </div>
      {busy&&<small className="helper-text" role="status">Checking relationship…</small>}
      {message&&<p className="helper-text" role="status">{message}</p>}
      {!busy&&!member&&<button type="button" className="secondary-action" onClick={()=>void refresh()}>Retry member details</button>}
      {member?.status==='declined'&&<small className="helper-text">A previous request was declined.</small>}
      {menu&&<div className="community-profile-menu-items" aria-label="Member actions">
        {actions.menu.map(kind=><button key={kind} type="button" className="secondary-action" disabled={busy} onClick={()=>{setMenu(false);if(kind==='remove')void run(kind);else setAction(kind)}}>{names[kind]}</button>)}
      </div>}</>}
      {action&&<><button type="button" className="secondary-action" onClick={()=>setAction(null)}>← Member actions</button>
        {['report','reportUser'].includes(action)?<ContentReport key={action+':'+item.id} initialOpen userId={userId} kind={action==='reportUser'?'user':'community_post'} contentId={action==='reportUser'?item.user_id:item.id}/>:<BlockMember initialOpen userId={userId} peerId={item.user_id} peerName={label} onChanged={onClose}/>}
      </>}
    </div>
  </DialogPortal>
}

export function PlatformProgress({
  session,
  profile,
  setProfile,
  progress,
  lifts,
  formatWeight,
  programs,
  dbNameToProgram,
  view=null,
  compact=false,
  onOpenProgress=null,
  onOpenWeight=null,
  onOpenMeasurements=null,
  onOpenHistory=null,
  onOpenWorkout=null,
  onSectionChange=null,
  oneRepMaxes={},
  onTrackStrength=null,
  onTrackMeasurements=null,
  trackedProgramInfo=null,
  trackedProgramsInfo=[],
  initialSection='Overview',
  communitySharing,communityShareResult=null,onCommunitySharingChange,friends=[],incomingFriendRequests=[],outgoingFriendRequests=[],onCommunityRelationshipChanged,
}) {
  const [mode,setMode] = useState('mine')
  const effectiveMode=view || mode
  const [community,setCommunity] = useState([])
  const [flexSessions,setFlexSessions] = useState([])
  const [measurements,setMeasurements] = useState([])
  const [oneRmHistory,setOneRmHistory] = useState([])
  const [oneRmHistoryError,setOneRmHistoryError] = useState('')
  const savedMaxChanges=oneRmHistory.filter(row=>row.change_source!=='baseline')
  const [ready,setReady] = useState(null)
  const [message,setMessage] = useState('')
  const [progressSection,setProgressSection] = useState(initialSection)
  const [trendWeeks,setTrendWeeks]=useState(8)
  const [strengthLift,setStrengthLift]=useState('All')
  const [cardioMetric,setCardioMetric]=useState('miles')
  const [personalDataError,setPersonalDataError]=useState('')
  const [quickWeight,setQuickWeight] = useState('')
  const [quickWeightStatus,setQuickWeightStatus] = useState('')
  const [quickWeightSavedValue,setQuickWeightSavedValue] = useState(null)
  const [bodyTrendRange,setBodyTrendRange] = useState('3M')
  const [bodyTrendMetric,setBodyTrendMetric] = useState('waist')
  const [selectedOutdoorId,setSelectedOutdoorId] = useState(null)
  const [communityMember,setCommunityMember]=useState(null)
  const [communityDeleteId,setCommunityDeleteId] = useState(null)
  const [communityDeleteBusy,setCommunityDeleteBusy] = useState(false)

  const bodyweightSaveLock=useRef(null)
  const bodyweightOwner=useRef(session?.user?.id)
  bodyweightOwner.current=session?.user?.id
  const [bodyweightSave,setBodyweightSave]=useState({owner:null,busy:false})
  const [communityLoadError,setCommunityLoadError]=useState(null)
  const communityLoadVersion=useRef(0)
  const feedRequest=useRef(null)
  const [communityFeedState,setCommunityFeedState]=useState({owner:null,status:'loading'})
  const bodyweightReadVersion=useRef(0)
  const [bodyweightPreference,setBodyweightPreference]=useState({owner:null,value:null,status:'loading'})
  const feedStatus=communityFeedState.owner===session?.user?.id?communityFeedState.status:'loading'
  const visibleCommunity=feedStatus==='ready'?community.filter(item=>profile?.community_opt_in||item.user_id!==session?.user?.id):[]
  const currentBodyweight=bodyweightPreference.owner===session?.user?.id?bodyweightPreference:{value:null,status:'loading'}
  const bodyweightConfirmed=currentBodyweight.status==='ready'&&typeof currentBodyweight.value==='boolean'
  const loadFeed=async({force=false}={})=>{
    const owner=session?.user?.id
    if(!owner)return
    if(!force&&feedRequest.current?.owner===owner)return
    feedRequest.current?.controller.abort()
    const controller=new AbortController(),request={owner,controller}
    feedRequest.current=request
    const version=++communityLoadVersion.current
    const current=()=>version===communityLoadVersion.current&&bodyweightOwner.current===owner&&feedRequest.current===request
    setCommunityLoadError(null);setCommunity([]);setCommunityMember(null)
    if(navigator.onLine===false||!session.access_token){
      setCommunityFeedState({owner,status:'offline'});feedRequest.current=null;return
    }
    setCommunityFeedState({owner,status:'loading'})
    let timedOut=false
    const timer=setTimeout(()=>{timedOut=true;controller.abort();if(current()){setCommunityFeedState({owner,status:'error'});setCommunityLoadError({stage:'feed',code:'UNKNOWN',category:'timeout'});feedRequest.current=null}},12000)
    try{
      const {data:posts,error}=await supabase.from('community_activity').select('*').order('created_at',{ascending:false}).limit(50).abortSignal(controller.signal)
      if(error)throw error
      if(!current()||controller.signal.aborted)return
      if(!Array.isArray(posts))throw Error('Feed not confirmed')
      let joined=[]
      if(posts.length){
        const {data:members,error:memberError}=await supabase.rpc('workset_community_members',{p_posts:posts.map(row=>row.id)}).abortSignal(controller.signal)
        if(memberError)throw memberError
        if(!Array.isArray(members))throw Error('Member visibility not confirmed')
        joined=joinCommunityMembers(posts,members)
      }
      if(!current()||controller.signal.aborted)return
      setCommunity(joined);setCommunityFeedState({owner,status:'ready'})
    }catch(error){
      if(!current()||controller.signal.aborted&&!timedOut)return
      setCommunity([]);setCommunityFeedState({owner,status:navigator.onLine===false?'offline':'error'})
      if(navigator.onLine!==false)setCommunityLoadError(communityErrorDiagnostic('feed',error))
    }finally{clearTimeout(timer);if(feedRequest.current===request)feedRequest.current=null}
  }
  const loadData = async () => {
    if (!session?.user) return
    if(effectiveMode==='community')return loadFeed({force:true})
    const version=++communityLoadVersion.current
    const owner=session.user.id
    if(navigator.onLine===false||!session.access_token){
      setCommunityFeedState({owner,status:'offline'})
      setCommunity([])
      const cached=readOfflineState(session.user.id,'progress-data',null)
      setPersonalDataError('Offline: showing saved history on this device. Reconnect for current trends.')
      const toolsCached=readOfflineState(session.user.id,'training-tools-data',null)
      if(cached||toolsCached){
        setReady(true)
        // Social content needs a current block/moderation policy check.
        setCommunity([])
        setFlexSessions(cached?.flexSessions||[])
        setMeasurements(toolsCached?.measurements||cached?.measurements||[])
        setOneRmHistory(cached?.oneRmHistory||[])
      }else setReady(true)
      return
    }
    const [{data:sessionRows,error:sessionError},{data:measurementRows,error:measurementError},{data:oneRmHistoryRows,error:oneRmHistoryLoadError}] = await Promise.all([
      supabase.from('training_sessions').select('*').eq('user_id',session.user.id).is('legacy_log_id',null).not('completed_at','is',null).order('completed_at',{ascending:false}).limit(250),
      supabase.from('body_measurements').select('*').eq('user_id',session.user.id).order('measured_on',{ascending:true}).limit(500),
      supabase.from('one_rep_max_history').select('id,lift,old_value,new_value,changed_by,change_source,recorded_at')
        .eq('user_id',session.user.id).order('recorded_at',{ascending:false}).limit(400),
    ])
    if(version!==communityLoadVersion.current||bodyweightOwner.current!==owner)return
    setReady(true)
    const cached=readOfflineState(session.user.id,'progress-data',null)
    setPersonalDataError(sessionError||measurementError?'Some personal history could not be loaded. Showing available records; reconnect and reopen Progress for complete trends.':'')
    const nextSessions=sessionError?(cached?.flexSessions||[]):(sessionRows||[])
    const nextMeasurements=measurementError?(cached?.measurements||[]):(measurementRows||[])
    const nextOneRmHistory=oneRmHistoryLoadError?[]:(oneRmHistoryRows||[])
    setOneRmHistoryError(oneRmHistoryLoadError?.message||'')
    setOneRmHistory(nextOneRmHistory)
    setFlexSessions(nextSessions)
    setMeasurements(nextMeasurements)
    writeOfflineState(session.user.id,'progress-data',{
      community:[],
      flexSessions:nextSessions,
      measurements:nextMeasurements,
      oneRmHistory:nextOneRmHistory,
    })
  }

  useEffect(() => { loadData();return()=>{communityLoadVersion.current++;feedRequest.current?.controller.abort();feedRequest.current=null} },[session?.user?.id,effectiveMode,profile?.community_opt_in,Boolean(session?.access_token)])
  useEffect(()=>{setCommunityMember(null)},[session?.user?.id,effectiveMode])
  useEffect(()=>{
    const changed=e=>{if(e.detail?.userId===session?.user?.id&&effectiveMode==='community'){setCommunity([]);setCommunityMember(null);void loadFeed({force:true})}}
    window.addEventListener('workset:block-changed',changed)
    return()=>window.removeEventListener('workset:block-changed',changed)
  },[session?.user?.id,effectiveMode])
  useEffect(() => { setProgressSection(initialSection) },[initialSection])

  const selectProgressSection=section=>{
    if(section===progressSection)return
    setProgressSection(section)
    onSectionChange?.(section)
    window.scrollTo({top:0,behavior:'auto'})
  }

  useEffect(() => {
    if(!session?.user || effectiveMode!=='community')return
    let timer=null
    const refresh=()=>{
      if(document.visibilityState==='hidden')return
      clearTimeout(timer)
      timer=setTimeout(()=>void loadFeed(),250)
    }
    const shared=e=>{if(e.detail?.userId===session.user.id&&e.detail?.outcome==='shared')void loadFeed({force:true})}
    const renamed=e=>{if(e.detail?.userId===session.user.id)void loadFeed({force:true})}
    const connectivity=()=>{clearTimeout(timer);void loadFeed({force:true})}
    window.addEventListener('online',connectivity)
    window.addEventListener('offline',connectivity)
    window.addEventListener('workset:username-changed',renamed)
    window.addEventListener('workset:display-name-changed',renamed)
    window.addEventListener('workset:community-share-result',shared)
    window.addEventListener('focus',refresh)
    window.addEventListener('pageshow',refresh)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      clearTimeout(timer)
      window.removeEventListener('workset:username-changed',renamed)
      window.removeEventListener('workset:display-name-changed',renamed)
      window.removeEventListener('workset:community-share-result',shared)
      window.removeEventListener('focus',refresh)
      window.removeEventListener('pageshow',refresh)
      window.removeEventListener('online',connectivity)
      window.removeEventListener('offline',connectivity)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[session?.user?.id,effectiveMode,Boolean(session?.access_token)])

  const deleteCommunityPost=async()=>{
    if(!session?.user?.id||!communityDeleteId||communityDeleteBusy)return
    setCommunityDeleteBusy(true)
    const {error}=await supabase.from('community_activity').delete()
      .eq('id',communityDeleteId).eq('user_id',session.user.id)
    setCommunityDeleteBusy(false)
    if(error){setMessage(error.message);return}
    setCommunity(rows=>rows.filter(row=>row.id!==communityDeleteId))
    setCommunityDeleteId(null)
    setMessage('Shared post removed. Your private workout history is unchanged.')
  }

  // A device may resume with a cached profile. Read the server's current
  // preference before allowing changes; ignore late reads during a write.
  const refreshBodyweightPreference=async()=>{
    const owner=session?.user?.id
    if(!owner||bodyweightOwner.current!==owner||bodyweightSaveLock.current)return
    const revision=++bodyweightReadVersion.current
    setBodyweightPreference(v=>({owner,value:v.owner===owner?v.value:null,status:'loading'}))
    if(navigator.onLine===false){setBodyweightPreference(v=>({...v,status:'offline'}));return}
    try{
      const {data,error}=await supabase.from('profiles').select('id,community_share_bodyweight').eq('id',owner).maybeSingle()
      if(revision!==bodyweightReadVersion.current||bodyweightOwner.current!==owner||bodyweightSaveLock.current)return
      if(error||data?.id!==owner||typeof data.community_share_bodyweight!=='boolean'){setBodyweightPreference(v=>({...v,status:'error'}));return}
      setBodyweightPreference({owner,value:data.community_share_bodyweight,status:'ready'})
      setProfile(v=>v?.id===owner?{...v,community_share_bodyweight:data.community_share_bodyweight}:v)
    }catch{if(revision===bodyweightReadVersion.current&&bodyweightOwner.current===owner)setBodyweightPreference(v=>({...v,status:'error'}))}
  }
  useEffect(()=>{
    if(effectiveMode!=='community'||!session?.user?.id)return
    const refresh=()=>{if(document.visibilityState!=='hidden')void refreshBodyweightPreference()}
    refresh()
    window.addEventListener('focus',refresh)
    window.addEventListener('pageshow',refresh)
    window.addEventListener('online',refresh)
    document.addEventListener('visibilitychange',refresh)
    return()=>{
      ++bodyweightReadVersion.current
      window.removeEventListener('focus',refresh)
      window.removeEventListener('pageshow',refresh)
      window.removeEventListener('online',refresh)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[session?.user?.id,effectiveMode,profile?.community_opt_in])
  const toggleBodyweight = async enabled => {
    const owner=session?.user?.id
    if(!owner||session.user.is_anonymous!==false||profile?.id!==owner||profile.community_opt_in!==true||bodyweightSaveLock.current||!bodyweightConfirmed||typeof enabled!=='boolean')return
    const token={owner}
    bodyweightSaveLock.current=token
    ++bodyweightReadVersion.current
    setBodyweightSave({owner,busy:true})
    setMessage('')
    try{
      const {data,error}=await supabase.from('profiles').update({community_share_bodyweight:enabled,updated_at:new Date().toISOString()})
        .eq('id',owner).select('id,community_share_bodyweight').maybeSingle()
      if(bodyweightOwner.current!==owner)return
      if(error||data?.id!==owner||data.community_share_bodyweight!==enabled)throw Error('Preference not confirmed')
      setBodyweightPreference({owner,value:enabled,status:'ready'})
      setProfile(v=>v?.id===owner?{...v,community_share_bodyweight:enabled}:v)
      setMessage(enabled?'Bodyweight sharing is on for future workout summaries.':'Bodyweight sharing is off for future workout summaries.')
    }catch{
      if(bodyweightOwner.current===owner){setBodyweightPreference(v=>({...v,status:'error'}));setMessage('Bodyweight preference could not be confirmed. Retry preference to verify before sharing.')}
    }finally{
      if(bodyweightSaveLock.current===token){bodyweightSaveLock.current=null;setBodyweightSave({owner,busy:false})}
    }
  }

  const now=Date.now()
  const dayMs=86400000
  const flexWithin=(row,minDays,maxDays=0)=>{
    const age=(now-new Date(row.completed_at||row.session_date).getTime())/dayMs
    return age<=minDays && age>maxDays
  }
  const legacyPrevious30=progress.completed.filter(r=>{
    const age=(now-new Date(r.completed_at).getTime())/dayMs
    return age>30&&age<=60
  }).reduce((sum,r)=>sum+Number(r._metrics?.volume||0),0)
  const flex30=flexSessions.filter(r=>flexWithin(r,30)).reduce((sum,r)=>sum+Number(r.total_volume||0),0)
  const flexPrev30=flexSessions.filter(r=>flexWithin(r,60,30)).reduce((sum,r)=>sum+Number(r.total_volume||0),0)
  const volume30=progress.volume30+flex30
  const previous30=legacyPrevious30+flexPrev30
  const volumeDeltaPct=previous30?Math.round((volume30-previous30)/previous30*100):null

  const monthKey=localDateKey().slice(0,7)
  const thisMonth=progress.completed.filter(r=>String(r.completed_at).slice(0,7)===monthKey).length+
    flexSessions.filter(r=>String(r.completed_at||r.session_date).slice(0,7)===monthKey).length

  const weekKey=value=>{
    const d=analyticsDay(value);if(!d)return ''
    const dow=d.getDay();d.setDate(d.getDate()+(dow===0?-6:1-dow));d.setHours(0,0,0,0);return analyticsDateKey(d)
  }
  const activeWeeks=new Set([
    ...progress.completed.map(r=>weekKey(r.completed_at)),
    ...flexSessions.map(r=>weekKey(r.completed_at||r.session_date))
  ])
  let activeWeekStreak=0
  const cursor=startOfWeek()
  if(!activeWeeks.has(localDateKey(cursor)))cursor.setDate(cursor.getDate()-7)
  while(activeWeeks.has(localDateKey(cursor))){
    activeWeekStreak++
    cursor.setDate(cursor.getDate()-7)
  }

  const completedLiftSets=useMemo(()=>
    completedMainLiftSets([...progress.completed,...flexSessions])
  ,[progress.completed,flexSessions])
  const completedLiftTrends=useMemo(()=>
    strengthTrendFromCompletedSets([...progress.completed,...flexSessions])
  ,[progress.completed,flexSessions])
  const volumeByLift=Object.fromEntries(lifts.map(x=>[x,0]))
  completedLiftSets.forEach(set=>{if(volumeByLift[set.lift]!=null)volumeByLift[set.lift]+=set.weight*set.reps})
  const maxLiftVolume=Math.max(1,...Object.values(volumeByLift))

  const flexBody=flexSessions.find(r=>Number(r.bodyweight||0))?.bodyweight
  const measurementBody=[...measurements].reverse().find(r=>Number(r.bodyweight||0))?.bodyweight
  const latestBodyweight=measurementBody||flexBody||progress.latestBodyweight
  const totalWorkouts=progress.completed.length+flexSessions.length
  const weeklyAnalytics=useMemo(()=>weeklyTrend([
    ...progress.completed.map(r=>({date:r.completed_at,volume:r._metrics?.volume})),
    ...flexSessions.map(r=>({date:r.completed_at||r.session_date,volume:r.total_volume}))
  ],['volume'],{weeks:trendWeeks}),[progress.completed,flexSessions,trendWeeks])

  const strengthTrendSeries=useMemo(()=>lifts.map(name=>({
    name,
    points:completedLiftTrends.filter(set=>set.lift===name).map(set=>({date:set.date,value:set.e1rm}))
  })).filter(series=>series.points.length),[completedLiftTrends,lifts])

  const bodyweightTrendSeries=useMemo(()=>[{
    name:'Bodyweight',
    points:[
      ...measurements.filter(r=>Number(r.bodyweight||0)>0).map(r=>({date:r.measured_on,value:Number(r.bodyweight)})),
      ...progress.completed.filter(r=>Number(r.workout?.bodyweight||0)>0).map(r=>({date:r.completed_at,value:Number(r.workout.bodyweight)})),
      ...flexSessions.filter(r=>Number(r.bodyweight||0)>0).map(r=>({date:r.completed_at||r.session_date,value:Number(r.bodyweight)})),
    ]
  }],[measurements,progress.completed,flexSessions])

  const measurementTotalInches=row=>{
    const fields=['left_forearm','right_forearm','neck','left_arm','right_arm','waist','hips','left_thigh','right_thigh','left_calf','right_calf','chest']
    const values=fields.map(key=>{
      let value=Number(row?.[key]||0)
      if(!value&&key==='left_arm')value=Number(row?.arm||0)
      if(!value&&key==='right_arm')value=Number(row?.arm||0)
      if(!value&&key==='left_thigh')value=Number(row?.thigh||0)
      if(!value&&key==='right_thigh')value=Number(row?.thigh||0)
      return value
    })
    if(values.some(value=>!Number.isFinite(value)||value<=0))return null
    return values.reduce((sum,value)=>sum+value,0)
  }

  const measurementTrendSeries=useMemo(()=>[
    {name:'Waist',points:measurements.filter(r=>Number(r.waist||0)>0).map(r=>({date:r.measured_on,value:Number(r.waist)}))},
    {name:'Chest',points:measurements.filter(r=>Number(r.chest||0)>0).map(r=>({date:r.measured_on,value:Number(r.chest)}))},
    {name:'Hips',points:measurements.filter(r=>Number(r.hips||0)>0).map(r=>({date:r.measured_on,value:Number(r.hips)}))},
    {name:'Total inches',points:measurements.map(r=>({date:r.measured_on,value:measurementTotalInches(r)})).filter(p=>p.value>0)},
  ].filter(series=>series.points.length),[measurements])

  const bodyTrendMetrics=[
    {key:'waist',label:'Waist',unit:'in'},
    {key:'hips',label:'Hips',unit:'in'},
    {key:'chest',label:'Chest',unit:'in'},
    {key:'neck',label:'Neck',unit:'in'},
    {key:'left_arm',label:'L arm',unit:'in'},
    {key:'right_arm',label:'R arm',unit:'in'},
    {key:'left_thigh',label:'L thigh',unit:'in'},
    {key:'right_thigh',label:'R thigh',unit:'in'},
    {key:'left_calf',label:'L calf',unit:'in'},
    {key:'right_calf',label:'R calf',unit:'in'},
    {key:'left_forearm',label:'L forearm',unit:'in'},
    {key:'right_forearm',label:'R forearm',unit:'in'},
    {key:'total_inches',label:'Total inches',unit:'in'},
    {key:'body_fat',label:'Body fat',unit:'%'},
  ]

  const rangeStart=range=>{
    const now=new Date()
    if(range==='30D'){const d=new Date(now);d.setDate(d.getDate()-30);return d}
    if(range==='3M'){const d=new Date(now);d.setMonth(d.getMonth()-3);return d}
    if(range==='1Y'){const d=new Date(now);d.setFullYear(d.getFullYear()-1);return d}
    return null
  }
  const filterTrendSeries=(series,range)=>{
    const start=rangeStart(range)
    if(!start)return series
    return series.map(item=>({...item,points:(item.points||[]).filter(point=>new Date(point.date)>=start)}))
  }
  const selectedBodyMetric=bodyTrendMetrics.find(item=>item.key===bodyTrendMetric)||bodyTrendMetrics[0]
  const selectedMeasurementSeries=useMemo(()=>{
    const points=measurements.map(row=>{
      const value=bodyTrendMetric==='total_inches'?measurementTotalInches(row):Number(row[bodyTrendMetric]||0)
      return {date:row.measured_on,value}
    }).filter(point=>Number(point.value)>0)
    return [{name:selectedBodyMetric.label,points}]
  },[measurements,bodyTrendMetric])
  const rangedWeightSeries=filterTrendSeries(bodyweightTrendSeries,bodyTrendRange)
  const rangedMeasurementSeries=filterTrendSeries(selectedMeasurementSeries,bodyTrendRange)

  const recentCombined=[
    ...progress.completed.map(r=>({
      id:'legacy-'+r.id,legacyId:r.id,date:r.completed_at,title:r.lift+' Day',
      subtitle:(programs[dbNameToProgram[r.program]]?.shortName||r.program)+(r.week?' · Week '+r.week:''),
      volume:r._metrics?.volume||0,e1rm:r._metrics?.estimated1rm||0
    })),
    ...flexSessions.map(r=>({
      id:'flex-'+r.id,sessionId:r.id,date:r.completed_at||r.session_date,title:r.title,
      subtitle:r.program||'Custom workout',volume:Number(r.total_volume||0),e1rm:Number(r.estimated_1rm||0),
      activityLabel:r.workout?.mobility
        ? (r.workout.mobility.items||[]).filter(x=>x.done).length+' movements'
        : outdoorActivityKind(r.workout?.quick_cardio_kind||r.workout?.metcon?.activity||r.title)
          ? (Number(r.workout?.outdoor?.distance_m||0)>0
              ? outdoorDistancePresentation(r.workout?.outdoor).label
              : 'Cardio session')
          : null
    }))
  ].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,15)

  const recentPrs=useMemo(()=>{
    const events=[]
    const best={}
    const rows=completedStrengthSets([...progress.completed,...flexSessions]).filter(set=>!set.isDropSet)
      .map(set=>({date:set.date,key:set.identity,label:set.name,e1rm:set.e1rm,set:{weight:set.weight,reps:set.reps}}))
      .sort((a,b)=>String(a.date).localeCompare(String(b.date)))
    // One candidate per exercise per completed session; the first session
    // establishes a baseline, not a new PR announcement.
    const sessionBests=new Map()
    for(const row of rows){
      if(!row.e1rm)continue
      const key=JSON.stringify([row.key,row.date])
      if(!sessionBests.has(key)||row.e1rm>sessionBests.get(key).e1rm)sessionBests.set(key,row)
    }
    for(const row of sessionBests.values()){
      const previous=best[row.key]||0
      if(row.e1rm>previous){
        best[row.key]=row.e1rm
        if(previous>0)events.push(row)
      }
    }
    return events.sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,3)
  },[progress.completed,flexSessions])

  const outdoorSessions=useMemo(()=>flexSessions
    .filter(row=>{
      const outdoor=row.workout?.outdoor
      const kind=outdoorActivityKind(row.workout?.quick_cardio_kind||row.workout?.metcon?.activity||row.title)
      return Boolean(kind&&outdoor&&(Number(outdoor.distance_m||0)>0||effectiveSteps(outdoor)>0))
    })
    .map(row=>{
      const kind=outdoorActivityKind(row.workout?.quick_cardio_kind||row.workout?.metcon?.activity||row.title)||'walk'
      const elapsed=Number(row.workout?.quick_timer_elapsed_seconds||row.workout?.outdoor?.elapsed_seconds||0)
      return {...row,_outdoorKind:kind,_outdoor:outdoorMetrics(row.workout.outdoor,elapsed,kind),
        _routeReady:hasVerifiedOutdoorRoute(row.workout.outdoor)}
    })
    .sort((a,b)=>String(b.completed_at||b.session_date).localeCompare(String(a.completed_at||a.session_date)))
  ,[flexSessions])

  const outdoor30=useMemo(()=>{
    const cutoff=Date.now()-30*dayMs
    const rows=outdoorSessions.filter(row=>new Date(row.completed_at||row.session_date).getTime()>=cutoff)
    return {
      rows,
      count:rows.length,
      miles:rows.reduce((sum,row)=>sum+(row._routeReady?Number(row._outdoor.miles||0):0),0),
      seconds:rows.reduce((sum,row)=>sum+Number(row._outdoor.elapsedSeconds||0),0),
      elevationFt:rows.reduce((sum,row)=>sum+(row._routeReady?Number(row._outdoor.elevationGainM||0)*3.28084:0),0),
    }
  },[outdoorSessions])

  const stepsHistory=useMemo(()=>flexSessions
    .filter(row=>['walk','run'].includes(outdoorActivityKind(row.workout?.quick_cardio_kind||row.workout?.metcon?.activity||row.title)))
    .map(row=>({...row,_steps:effectiveSteps(row.workout?.outdoor)}))
    .filter(row=>row._steps>0)
    .sort((a,b)=>String(b.completed_at||b.session_date).localeCompare(String(a.completed_at||a.session_date)))
  ,[flexSessions])
  const steps30=stepsHistory.filter(row=>
    new Date(row.completed_at||row.session_date).getTime()>=Date.now()-30*dayMs
  ).reduce((sum,row)=>sum+row._steps,0)

  const cardioWeekly=useMemo(()=>{
    const rows=new Map(outdoorSessions.map(row=>[row.id,{
      date:row.completed_at||row.session_date,
      miles:row._routeReady?Number(row._outdoor.miles||0):0,
      minutes:Number(row._outdoor.elapsedSeconds||0)/60,
      steps:0
    }]))
    for(const row of stepsHistory){
      const prior=rows.get(row.id)||{date:row.completed_at||row.session_date,miles:0,minutes:0}
      rows.set(row.id,{...prior,steps:row._steps})
    }
    return weeklyTrend([...rows.values()],['miles','minutes','steps'],{weeks:trendWeeks})
  },[outdoorSessions,stepsHistory,trendWeeks])

  const completedDateKeys=useMemo(()=>new Set([
    ...progress.completed.map(row=>analyticsDateKey(row.completed_at)),
    ...flexSessions.map(row=>analyticsDateKey(row.completed_at||row.session_date)),
  ].filter(Boolean)),[progress.completed,flexSessions])
  const consistencyDays=useMemo(()=>Array.from({length:84},(_,index)=>{
    const d=new Date()
    d.setHours(12,0,0,0)
    d.setDate(d.getDate()-(83-index))
    const key=localDateKey(d)
    return {key,label:d.toLocaleDateString(undefined,{month:'short',day:'numeric'}),done:completedDateKeys.has(key)}
  }),[completedDateKeys])
  const consistencyCount=consistencyDays.filter(day=>day.done).length

  const activeProgramProgress=(trackedProgramsInfo.length?trackedProgramsInfo:[trackedProgramInfo]).filter(Boolean)
  const selectedOutdoor=outdoorSessions.find(row=>row.id===selectedOutdoorId)||outdoorSessions[0]||null

  const milestoneItems=useMemo(()=>{
    const items=[]
    if(recentPrs[0])items.push({icon:'★',label:'Personal best',value:recentPrs[0].label,detail:recentPrs[0].set?recentPrs[0].set.weight+' × '+recentPrs[0].set.reps:'e1RM '+formatWeight(recentPrs[0].e1rm)+' lb'})
    if(activeWeekStreak>=2)items.push({icon:'◆',label:'Consistency',value:activeWeekStreak+' week streak',detail:'At least one completed workout each week'})
    const totalMilestone=[100,75,50,25,10].find(mark=>totalWorkouts>=mark)
    if(totalMilestone)items.push({icon:'✓',label:'Training milestone',value:totalMilestone+' workouts',detail:totalWorkouts+' completed workouts recorded'})
    if(outdoor30.miles>=5)items.push({icon:'↗',label:'Outdoor work',value:outdoor30.miles.toFixed(1)+' miles',detail:'Last 30 days'})
    return items.slice(0,4)
  },[recentPrs,activeWeekStreak,totalWorkouts,outdoor30.miles,formatWeight])


  const saveQuickWeight=async e=>{
    e.preventDefault()
    const value=Number(quickWeight)
    if(!session?.user||!Number.isFinite(value)||value<=0){
      setQuickWeightSavedValue(null)
      setQuickWeightStatus('Enter a valid bodyweight.')
      return
    }
    setQuickWeightSavedValue(null)
    setQuickWeightStatus('Saving…')
    const date=localDateKey()
    let existing=[...measurements].reverse().find(row=>row.measured_on===date)||null
    if(navigator.onLine!==false){
      const lookup=await supabase.from('body_measurements').select('*').eq('user_id',session.user.id).eq('measured_on',date).maybeSingle()
      if(!lookup.error)existing=lookup.data||existing
    }
    const payload={
      ...(existing||{}),
      user_id:session.user.id,
      measured_on:date,
      bodyweight:value,
    }
    if(String(payload.id||'').startsWith('offline-'))delete payload.id
    const result=await upsertOfflineFirst(supabase,{
      userId:session.user.id,
      table:'body_measurements',
      payload,
      onConflict:'user_id,measured_on',
      dedupeKey:'measurement:'+session.user.id+':'+date,
    })
    if(result.error){
      setQuickWeightSavedValue(null)
      setQuickWeightStatus(result.error.message)
      return
    }
    if(result.offline){
      const localRow={...payload,id:existing?.id||'offline-'+date}
      setMeasurements(rows=>[...rows.filter(row=>row.measured_on!==date),localRow].sort((a,b)=>String(a.measured_on).localeCompare(String(b.measured_on))))
      const nextMeasurements=[...measurements.filter(row=>row.measured_on!==date),localRow].sort((a,b)=>String(a.measured_on).localeCompare(String(b.measured_on)))
      writeOfflineState(session.user.id,'progress-data',{community,flexSessions,measurements:nextMeasurements})
      const toolsCached=readOfflineState(session.user.id,'training-tools-data',{})
      writeOfflineState(session.user.id,'training-tools-data',{...toolsCached,measurements:[...nextMeasurements].sort((a,b)=>String(b.measured_on).localeCompare(String(a.measured_on)))})
    }
    setQuickWeightSavedValue(value)
    setQuickWeight('')
    setQuickWeightStatus('Saved.')
    if(!result.offline)await loadData()
  }

  // Avoid briefly showing a false "no workouts / no PRs" dashboard while
  // the first online fetch is still in progress (visible on mobile navigation).
  if(!compact&&effectiveMode==='mine'&&ready===null){
    return <section className="page-section" aria-label="Loading progress">
      <div className="loading-card" role="status">{navigator.onLine===false?'Connect to load your saved progress.':'Loading your progress and personal records…'}</div>
    </section>
  }
  if(compact){
    const latestPr=recentPrs[0]
    return <section className="progress-summary-card">
      <div className="progress-summary-head">
        <div><span className="card-label">PROGRESS & ANALYTICS</span><h3>Your training at a glance</h3></div>
        <button type="button" className="progress-open-button" onClick={onOpenProgress}>Open Progress →</button>
      </div>
      <section className="summary-grid progress-home-kpis progress-summary-kpis">
        <div><span>Workouts this month</span><strong>{thisMonth}</strong></div>
        <div><span>30-day volume</span><strong>{formatWeight(volume30)} lb</strong></div>
        <div><span>Consecutive weeks</span><strong>{activeWeekStreak} wk</strong><small style={{display:'block',marginTop:4,color:'#74849c',fontSize:9,lineHeight:1.25}}>1+ completed workout each week</small></div>
        <div className="progress-weight-kpi"><span>Current weight</span><strong>{latestBodyweight?latestBodyweight+' lb':'—'}</strong><button type="button" onClick={onOpenWeight}>Log weight</button></div>
      </section>
      <div className="progress-summary-pr">
        <span>Latest PR</span>
        {latestPr?<><strong>{latestPr.label}</strong><b>{latestPr.set?latestPr.set.weight+' × '+latestPr.set.reps:'e1RM '+formatWeight(latestPr.e1rm)}</b></>:<small>No PRs yet — complete weighted sets and they’ll appear here.</small>}
      </div>
      <div className="progress-summary-actions">
        <button type="button" className="wide-button progress-open-wide" onClick={onOpenProgress}>Open Progress & Analytics</button>
        <button type="button" className="wide-button progress-measurements-wide" onClick={onOpenMeasurements||onOpenWeight}>Measurements</button>
      </div>
    </section>
  }

  return <section className={'page-section '+(view==='community'?'community-page-panel':'')}>
    {!view&&<div className="segmented">
      <button className={mode==='mine'?'active':''} onClick={()=>setMode('mine')}>Analytics</button>
      <button className={mode==='community'?'active':''} onClick={()=>setMode('community')}>Community</button>
    </div>}

    {effectiveMode==='mine'?<>
      <nav className="progress-section-tabs batch-g-progress-tabs" aria-label="Progress sections">
        {['Overview','Strength','Cardio','Weight & Measurements','History'].map(section=><button
          type="button" key={section} className={progressSection===section?'active':''}
          aria-current={progressSection===section?'page':undefined}
          onClick={()=>selectProgressSection(section)}>{section==='Weight & Measurements'?'Body & Photos':section}</button>)}
      </nav>
      {personalDataError&&<p className="helper-text analytics-data-notice" role="status">{personalDataError}</p>}

      {progressSection==='Overview'&&<>
        <section className="simple-card analytics-overview-summary" aria-label="Training overview">
          <div className="analytics-overview-title"><h3>Training overview</h3><small>Recent activity</small></div>
          <div className="analytics-overview-metrics">
            <div><span>Volume</span><strong>{formatWeight(volume30)} lb</strong><small>{personalDataError?'Available history only':volumeDeltaPct===null?'No prior 30-day baseline':(volumeDeltaPct>0?'+':'')+volumeDeltaPct+'% vs prior 30 days'}</small></div>
            <div><span>Consistency</span><strong>{activeWeekStreak} wk</strong><small>1+ workout each week</small></div>
            <div><span>Workouts</span><strong>{thisMonth}</strong><small>This calendar month</small></div>
            <div><span>Outdoor distance</span><strong>{outdoor30.miles.toFixed(1)} mi</strong><small>Verified routes · 30 days</small></div>
          </div>
        </section>
        <AnalyticsRange value={trendWeeks} onChange={setTrendWeeks}/>
        {ready===null?<p role="status" className="helper-text">Loading completed workouts…</p>:<>
        <section className="analytics-dashboard-grid">
          <WeeklyTrendChart title="Training volume" description="Weight × completed reps · all loaded workouts" buckets={weeklyAnalytics} metric="volume" unit="lb" comparison={!personalDataError} emptyText="Finish weighted sets to start building your volume trend."/>
          <WeeklyTrendChart title="Training consistency" description="Distinct training days per week" buckets={weeklyAnalytics} metric="activeDays" unit="days" comparison={!personalDataError} emptyText="Complete a workout to record an active training day."/>
        </section>
        <details className="simple-card consistency-card">
          <summary>Daily consistency · {consistencyCount} active days in 12 weeks</summary>
          <div className="consistency-heatmap" aria-label="Workout consistency over the last 12 weeks">
            {consistencyDays.map(day=><span key={day.key} className={day.done?'done':''} title={day.label+(day.done?' · workout completed':'')}/>)}
          </div>
          <div className="consistency-legend"><span>12 weeks ago</span><span>Today</span></div>
        </details></>}
        {activeProgramProgress.length>0&&<section className="simple-card progress-current-program">
          <div className="section-heading"><div><span className="card-label">{activeProgramProgress.length>1?'TRACKED PROGRAMS':'CURRENT PROGRAM'}</span><h3>{activeProgramProgress.length>1?'Your active programs':activeProgramProgress[0]?.name}</h3></div></div>
          <div className="visual-program-progress-list">{activeProgramProgress.map(info=>{
            const pct=info.total?Math.round(Math.min(100,Number(info.completed||0)/Number(info.total)*100)):0
            return <article key={info.key||info.name}>
              <div className="program-progress-ring" style={{'--program-progress':pct+'%'}}><strong>{pct}%</strong></div>
              <div><strong>{info.name}</strong><span>{info.complete?'Program complete':info.nextTitle?'Next: '+info.nextTitle:'Tracking in progress'}</span><small>{info.completed}/{info.total||'—'} workouts complete</small></div>
            </article>
          })}</div>
        </section>}

        <section className="simple-card recent-pr-home">
          <div className="section-heading"><div><span className="card-label">LATEST PRS</span><h3>Recent personal bests</h3></div><button type="button" className="secondary-action analytics-inline-link" onClick={()=>selectProgressSection('Strength')}>Strength ›</button></div>
          {recentPrs.length?<div className="recent-pr-list">{recentPrs.map((pr,i)=><div key={pr.key+'-'+i}><div><strong>{pr.label}</strong><span>{new Date(pr.date).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span></div><b>{pr.set?pr.set.weight+' × '+pr.set.reps:'e1RM '+formatWeight(pr.e1rm)}</b></div>)}</div>:<div className="empty-state action-empty"><strong>No PRs yet.</strong><span>Complete weighted sets and your bests will appear here automatically.</span></div>}
        </section>

        {milestoneItems.length>0&&<section className="simple-card milestone-card">
          <div className="section-heading"><div><span className="card-label">MILESTONES</span><h3>Reasons to keep going</h3></div></div>
          <div className="milestone-grid">{milestoneItems.map((item,index)=><article key={item.label+'-'+index}><i>{item.icon}</i><div><span>{item.label}</span><strong>{item.value}</strong><small>{item.detail}</small></div></article>)}</div>
        </section>}

      </>}

      {progressSection==='Strength'&&<>
        <section className="simple-card analytics-chart-card">
          <div className="section-heading"><div><span className="card-label">STRENGTH TREND</span><h3>Estimated 1RM over time</h3></div></div>
          <div className="analytics-lift-filter" role="group" aria-label="Strength exercise filter">{['All',...lifts].map(name=><button type="button" key={name} className={strengthLift===name?'active':''} aria-pressed={strengthLift===name} onClick={()=>setStrengthLift(name)}>{name}</button>)}</div>
          <AnalyticsLineChart series={strengthLift==='All'?strengthTrendSeries:strengthTrendSeries.filter(s=>s.name===strengthLift)} unit="lb" emptyText="Complete weighted sets for the selected lift to build this trend."/>
          {strengthLift!=='All'&&<StrengthTrendSnapshot summary={strengthSummary(strengthTrendSeries.find(s=>s.name===strengthLift)?.points)} formatWeight={formatWeight}/>}
          <p className="helper-text">Estimates reflect completed sets, not your saved training max. Choose one lift to compare latest, best and first recorded estimates.</p>
        </section>
        <section className="simple-card progress-saved-maxes" aria-label="Saved training 1RMs">
          <div className="section-heading"><div><span className="card-label">SAVED STRENGTH</span><h3>Your saved 1RMs</h3></div></div>
          <p className="helper-text">These values are used to calculate program weights. They are different from estimated 1RMs derived from finished workout sets below.</p>
          <div className="progress-saved-max-grid">{lifts.map(name=><div key={name}><span>{name}</span><strong>{Number(oneRepMaxes?.[name])>0?Number(oneRepMaxes[name]).toFixed(2)+' lb':'Not set'}</strong></div>)}</div>
          {onTrackStrength&&<button type="button" className="wide-button" onClick={onTrackStrength}>Track / update saved 1RMs ›</button>}
          <details className="progress-saved-max-history">
            <summary><span>Saved 1RM change history</span><span className="saved-max-history-count">{savedMaxChanges.length}</span></summary>
            <p className="helper-text">Changes to your saved training maxes by you or an admin. Estimated strength from workouts is shown separately.</p>
            {oneRmHistoryError?<p className="helper-text" role="status">History unavailable: {oneRmHistoryError}</p>:
              savedMaxChanges.length?<div className="recent-pr-list">
                {savedMaxChanges.slice(0,40).map(row=><div key={row.id}>
                  <div>
                    <strong>{row.lift} · {row.new_value==null?'Cleared':Number(row.new_value).toFixed(2)+' lb'}</strong>
                    <span>{new Date(row.recorded_at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}
                      {' · '}{row.change_source==='admin'?'Admin':row.change_source==='user'?'You':'Server-side change'}</span>
                  </div>
                  <b>{(row.old_value==null?'Not set':Number(row.old_value).toFixed(2))+' → '+(row.new_value==null?'—':Number(row.new_value).toFixed(2))}</b>
                </div>)}
              </div>:<p className="helper-text">No saved 1RM changes recorded yet.</p>}
          </details>
        </section>
        <section className="simple-card">
          <div className="section-heading"><div><span className="card-label">STRENGTH PROGRESS</span><h3>Estimated 1RM</h3></div></div>
          <div className="strength-list">{lifts.map(name=>{
            const stat=progress.strength[name]
            const completedSets=completedLiftTrends.filter(set=>set.lift===name)
            const bestSet=completedSets.length?completedSets.reduce((best,set)=>!best||set.e1rm>best.e1rm?set:best,null):null
            const shown=Math.max(stat?.latest||0,bestSet?.e1rm||0)
            return <div className="strength-row" key={name}><div><strong>{name}</strong><span>{bestSet?'Best finished set '+bestSet.weight+' × '+bestSet.reps:stat?.bestSet?'Best set '+stat.bestSet.weight+' × '+stat.bestSet.reps:'No completed sets yet'}</span></div><div className="strength-number"><strong>{shown?formatWeight(shown)+' lb':'—'}</strong>{stat&&<span className={stat.delta>=0?'positive':'negative'}>{stat.delta>=0?'+':''}{formatWeight(stat.delta)} since first log</span>}</div></div>
          })}</div>
        </section>

        <section className="simple-card">
          <div className="section-heading"><div><span className="card-label">MAIN-LIFT VOLUME</span><h3>Completed strength sets</h3></div></div>
          <p className="helper-text">Squat, Bench, Deadlift and Press sets only; total workout volume also includes accessory exercises.</p>
          <div className="volume-chart">{lifts.map(name=><div className="volume-bar-row" key={name}><span>{name}</span><div className="bar-track"><div className="bar-fill" style={{width:(volumeByLift[name]/maxLiftVolume*100)+'%'}}/></div><strong>{formatWeight(volumeByLift[name])}</strong></div>)}</div>
        </section>

        <ProgressToolbox session={session} legacyHistory={progress.completed} flexSessions={flexSessions} formatWeight={formatWeight} onlyTab="PRs"/>
      </>}

      {progressSection==='Cardio'&&<>
        <section className="progress-visual-hero cardio-progress-hero">
          <div className="progress-visual-hero-copy">
            <span className="card-label">OUTDOOR PROGRESS</span>
            <h2>{outdoorSessions.length?'Walks, rides and GPS routes':'Your outdoor history starts here'}</h2>
            <p>{outdoorSessions.length
              ? outdoor30.count+' outdoor activit'+(outdoor30.count===1?'y':'ies')+' in the last 30 days'
              : 'Start a Walk, Run or Bike from Today. Short GPS estimates stay in activity history without counting as recorded routes.'}</p>
          </div>
          <div className="progress-hero-kpis">
            <div><span>Activities</span><strong>{outdoor30.count}</strong><small>Last 30 days</small></div>
            <div><span>Route distance</span><strong>{outdoor30.miles.toFixed(1)}</strong><small>Route miles · 30 days</small></div>
            <div><span>Time</span><strong>{Math.round(outdoor30.seconds/60)}</strong><small>Minutes · 30 days</small></div>
            <div><span>Elevation</span><strong>{Math.round(outdoor30.elevationFt)}</strong><small>Feet gained</small></div>
          </div>
        </section>

        <AnalyticsRange value={trendWeeks} onChange={setTrendWeeks}/>
        <div className="analytics-lift-filter" role="group" aria-label="Cardio trend metric">{[['miles','Route distance'],['minutes','Activity time'],['steps','Steps']].map(([key,label])=><button type="button" key={key} className={cardioMetric===key?'active':''} aria-pressed={cardioMetric===key} onClick={()=>setCardioMetric(key)}>{label}</button>)}</div>
        <WeeklyTrendChart title={cardioMetric==='miles'?'Verified route distance':cardioMetric==='minutes'?'Recorded activity time':'Walk & run steps'}
          description={cardioMetric==='miles'?'Only verified GPS routes count':cardioMetric==='minutes'?'Duration of recorded outdoor or step-tracked activities':'Recorded phone-motion or manual steps'}
          buckets={cardioWeekly} metric={cardioMetric} unit={cardioMetric==='miles'?'mi':cardioMetric==='minutes'?'min':'steps'} digits={cardioMetric==='miles'?1:0} comparison={!personalDataError}
          emptyText="Log a walk, run or ride with the corresponding tracking data to build this chart."/>
        <section className="simple-card cardio-steps-history">
          <div className="section-heading"><div><span className="card-label">STEP PROGRESS</span><h3>Walks & runs</h3></div><strong>{steps30.toLocaleString()} steps · last 30 days</strong></div>
          <p className="helper-text">Phone-motion estimates or manually entered steps. Indoor walks count even without a saved GPS route.</p>
          {stepsHistory.length>0&&<div className="cardio-steps-recent">
            {stepsHistory.slice(0,6).map(row=><div key={row.id}>
              <span>{row.title||'Walk'} · {new Date(row.completed_at||row.session_date).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span>
              <strong>{row._steps.toLocaleString()} steps</strong>
            </div>)}
          </div>}
        </section>
        {selectedOutdoor&&<section className="simple-card outdoor-history-focus">
          <div className="section-heading"><div><span className="card-label">ACTIVITY DETAILS</span><h3>{selectedOutdoor.title}</h3></div><span>{new Date(selectedOutdoor.completed_at||selectedOutdoor.session_date).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span></div>
          {hasReliableOutdoorRoute(selectedOutdoor.workout?.outdoor)
            ? <RouteMap points={selectedOutdoor.workout?.outdoor?.points||[]}/>
            : <p className="outdoor-estimated-distance-note">{outdoorDistancePresentation(selectedOutdoor.workout?.outdoor).note}. No saved route or pace is shown for short GPS estimates.</p>}
          {!selectedOutdoor._routeReady&&hasReliableOutdoorRoute(selectedOutdoor.workout?.outdoor)&&
            <p className="outdoor-estimated-distance-note">Partial route: GPS stopped during tracking. Gaps are not connected or included in route-distance totals.</p>}
          <div className="outdoor-history-stats">
            <div><span>Distance</span><strong>{outdoorDistancePresentation(selectedOutdoor.workout?.outdoor).label}</strong></div>
            <div><span>Time</span><strong>{formatOutdoorDuration(selectedOutdoor._outdoor.elapsedSeconds)}</strong></div>
            <div><span>{selectedOutdoor._outdoorKind==='bike'?'Avg speed':'Avg pace'}</span><strong>{selectedOutdoor._outdoorKind==='bike'?(selectedOutdoor._outdoor.avgMph?selectedOutdoor._outdoor.avgMph.toFixed(1)+' mph':'—'):formatPace(selectedOutdoor._outdoor.avgPaceSecPerMile)}</strong></div>
            <div><span>Elevation</span><strong>{Math.round(selectedOutdoor._outdoor.elevationGainM*3.28084)} ft</strong></div>
          </div>
        </section>}

        <section className="simple-card outdoor-activity-history">
          <div className="section-heading"><div><span className="card-label">ACTIVITY HISTORY</span><h3>Walks, runs & rides</h3></div></div>
          {outdoorSessions.length?<div>{outdoorSessions.slice(0,12).map(row=><button type="button" key={row.id} className={selectedOutdoor?.id===row.id?'active':''} onClick={()=>setSelectedOutdoorId(row.id)}>
            <span className="outdoor-history-icon">{row._outdoorKind==='bike'?'🚴':row._outdoorKind==='run'?'🏃':'🚶'}</span>
            <span><strong>{row.title}</strong><small>{new Date(row.completed_at||row.session_date).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</small></span>
            <span><strong>{outdoorDistancePresentation(row.workout?.outdoor).label}</strong><small>{!row._routeReady?'GPS estimate · partial or no route':row._outdoorKind==='bike'?(row._outdoor.avgMph?row._outdoor.avgMph.toFixed(1)+' mph':'—'):formatPace(row._outdoor.avgPaceSecPerMile)}</small></span>
          </button>)}</div>:<div className="empty-state action-empty"><strong>Nothing to show yet.</strong><span>Your first GPS-tracked outdoor workout will appear here.</span></div>}
        </section>
      </>}

      {progressSection==='Weight & Measurements'&&<>
        <section className="simple-card progress-weight-readonly">
          <div className="section-heading"><div><span className="card-label">SAVED WEIGHT</span><h3>Your latest logged weight</h3></div><strong>{latestBodyweight?latestBodyweight+' lb':'Not logged'}</strong></div>
          <p className="helper-text">This page shows your trends. Record or update weight and measurements in Me → Track &amp; Update.</p>
          {onTrackMeasurements&&<button type="button" className="wide-button" onClick={onTrackMeasurements}>Track weight &amp; measurements ›</button>}
        </section>

        <AdvancedProgressCenter session={session} photoOnly/>

        <section className="body-trend-stack">
          <section className="simple-card analytics-chart-card body-trend-card">
            <div className="section-heading"><div><span className="card-label">WEIGHT TREND</span><h3>Your weight over time</h3></div></div>
            <div className="trend-range-tabs">{['30D','3M','1Y','All'].map(range=><button type="button" key={range} className={bodyTrendRange===range?'active':''} onClick={()=>setBodyTrendRange(range)}>{range}</button>)}</div>
            <AnalyticsLineChart series={rangedWeightSeries} unit="lb" showPointLabels emptyText="Log another weight on a different date and your trend line will grow here."/>
          </section>

          <section className="simple-card analytics-chart-card body-trend-card">
            <div className="section-heading"><div><span className="card-label">MEASUREMENT TREND</span><h3>{selectedBodyMetric.label} over time</h3></div></div>
            <div className="trend-metric-scroll">{bodyTrendMetrics.map(metric=><button type="button" key={metric.key} className={bodyTrendMetric===metric.key?'active':''} onClick={()=>setBodyTrendMetric(metric.key)}>{metric.label}</button>)}</div>
            <AnalyticsLineChart series={rangedMeasurementSeries} unit={selectedBodyMetric.unit} showPointLabels emptyText={'Save another '+selectedBodyMetric.label.toLowerCase()+' measurement on a different date and its trend will grow here.'}/>
          </section>
        </section>


      </>}

      {progressSection==='History'&&<>
        {onOpenHistory&&<button type="button" className="wide-button" onClick={onOpenHistory}>Open workout calendar and details ›</button>}
        <section className="simple-card">
          <div className="section-heading"><div><span className="card-label">RECENT WORKOUTS</span><h3>Completed workouts</h3></div></div>
          <div className="history-list">
            {ready===null&&<div className="history-loading-state" role="status">Loading completed workouts…</div>}
            {ready!==null&&recentCombined.map(row=><button type="button"
              className="progress-workout progress-workout-link" key={row.id}
              aria-label={'View '+row.title+' workout details'}
              onClick={()=>{const id=progressWorkoutLink(row);if(id){if(onOpenWorkout)onOpenWorkout(id);else onOpenHistory?.()}}}>
              <span className="progress-workout-copy"><strong>{new Date(row.date).toLocaleDateString(undefined,{month:'short',day:'numeric'})} · {row.title}</strong><small>{row.subtitle}</small></span>
              <span className="progress-workout-meta"><strong>{row.activityLabel||formatWeight(row.volume)+' lb'}</strong><small>{row.e1rm?'e1RM '+formatWeight(row.e1rm):'View details ›'}</small></span>
              <span className="progress-workout-arrow" aria-hidden="true">›</span>
            </button>)}
            {ready===false&&!recentCombined.length&&<div className="history-loading-state" role="status">Workout history is unavailable. Reconnect and reopen Progress.</div>}
            {ready===true&&!recentCombined.length&&<div className="empty-state action-empty"><strong>No completed workouts yet.</strong><span>Finish a workout and it will show here.</span></div>}
          </div>
        </section>

        <AdvancedProgressCenter session={session}/>
        <details className="progress-history-extra-tools">
          <summary>More history tools <small>Exercise library and calendar</small></summary>
          <ProgressToolbox session={session} legacyHistory={progress.completed} flexSessions={flexSessions} formatWeight={formatWeight} initialTab="Exercises" allowedTabs={['Exercises','Calendar']}/>
        </details>
      </>}    </>:<>
      {ready===false?<div className="setup-needed"><span className="card-label">COMMUNITY UNAVAILABLE</span><h2>Could not confirm Community</h2><p>Reconnect or try refreshing the feed.</p><button type="button" className="secondary-action" onClick={()=>void loadFeed({force:true})}>Retry feed</button></div>:<>
        <CommunitySharingControl compact profile={profile} state={communitySharing} onChange={onCommunitySharingChange}/>
        {communityShareResult?.outcome==='unconfirmed'&&profile?.community_opt_in&&<p className="helper-text" role="status">Your workout was saved, but its Community post could not be confirmed. {communityDiagnosticMessage(communityShareResult.diagnostic)}</p>}
        {profile?.community_opt_in&&<label className="privacy-row"><div><strong>Share bodyweight</strong><span>{bodyweightConfirmed?(currentBodyweight.value?'On · future summaries only':'Off · future summaries only'):currentBodyweight.status==='offline'?'Reconnect to verify preference.':currentBodyweight.status==='error'?'Could not verify preference.':'Checking saved preference…'}</span></div><input type="checkbox" checked={currentBodyweight.value===true} disabled={!bodyweightConfirmed||(bodyweightSave.owner===session?.user?.id&&bodyweightSave.busy)} onChange={e=>toggleBodyweight(e.target.checked)}/></label>}
        {profile?.community_opt_in&&['offline','error'].includes(currentBodyweight.status)&&<button type="button" className="secondary-action compact-action" onClick={()=>void refreshBodyweightPreference()}>Retry preference</button>}
        {message&&<div className="status-message">{message}</div>}
        {feedStatus==='error'&&communityLoadError&&<div role="alert" className="helper-text">Community could not be loaded. {communityLoadError.category==='timeout'?'The feed took too long to respond.':communityDiagnosticMessage(communityLoadError)} <button type="button" className="secondary-action" onClick={()=>void loadData()}>Retry feed</button></div>}
        <div className="community-feed" aria-busy={feedStatus==='loading'}>{visibleCommunity.map(item=>{const identity=item.user_id===session?.user?.id?{...item.member,display_name:profilePublicName(profile)||null}:item.member;const name=communityMemberLabel(item,identity),handle=communityMemberHandle(item,identity);return <article className="community-card" key={item.id}>
          <div className="community-card-head"><div className="community-identity">{item.user_id!==session?.user?.id?<button type="button" className="community-profile-link" onClick={()=>setCommunityMember(item)}>{name}</button>:<strong>{name}</strong>}{handle&&<small className="community-identity-handle">{handle}</small>}</div><span>{new Date(item.created_at).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span></div>
          <h3>{item.title}</h3>
          {item.user_id===session?.user?.id&&<button type="button" className="community-remove-post" onClick={()=>setCommunityDeleteId(item.id)}>Remove this post</button>}
          <div className="community-stats"><span>{item.summary?.distance_miles>0?Number(item.summary.distance_miles).toFixed(2)+' mi'+(item.summary.distance_source==='manual'?' · manual':item.summary.distance_source==='estimate'?' · estimated':''):item.summary?.volume?Number(item.summary.volume).toLocaleString()+' lb volume':'Workout complete'}</span>{item.summary?.duration_seconds>0?<span>{formatOutdoorDuration(item.summary.duration_seconds)}</span>:null}{item.summary?.estimated_1rm?<span>e1RM {Math.round(item.summary.estimated_1rm)} lb</span>:null}{item.summary?.bodyweight?<span>BW {item.summary.bodyweight} lb</span>:null}</div>
        </article>})}
        {feedStatus==='loading'&&<div className="history-loading-state" role="status">Loading Community…</div>}
        {feedStatus==='offline'&&<div className="history-loading-state" role="status">Reconnect to view current community posts. <button type="button" className="secondary-action" onClick={()=>void loadFeed({force:true})}>Retry feed</button></div>}
        {feedStatus==='ready'&&!visibleCommunity.length&&<div className="empty-state">No community workouts yet. Opt in above if you want to share completed workout summaries.</div>}</div>
        {communityMember&&<CommunityMemberProfile key={session.user.id+':'+communityMember.id} item={communityMember} userId={session.user.id} onClose={()=>setCommunityMember(null)} onRelationshipChanged={data=>{setCommunity(rows=>rows.map(row=>row.user_id===data.user_id?{...row,member:{...data,post_id:row.id}}:row));void onCommunityRelationshipChanged?.()}}/>}
        {communityDeleteId&&<DialogPortal label="Remove shared post?" onDismiss={()=>{if(!communityDeleteBusy)setCommunityDeleteId(null)}}><div className="simple-card community-delete-confirm">
          <h3>Remove this shared post?</h3>
          <p>This removes it from Community, not your workout history.</p>
          <div className="history-detail-actions">
            <button type="button" className="secondary-action" onClick={()=>setCommunityDeleteId(null)} disabled={communityDeleteBusy}>Keep post</button>
            <button type="button" className="danger-action" onClick={deleteCommunityPost} disabled={communityDeleteBusy}>{communityDeleteBusy?'Removing…':'Remove post'}</button>
          </div>
        </div></DialogPortal>}
      </>}
    </>}
  </section>
}

export function PlanPage({
  session,
  profile,
  programs,
  programOrder,
  activeProgram,
  chooseProgram,
  completedByWeek,
  week,
  lifts,
  jumpToWorkout,
  onTrackingChanged,
  onProgramCompleted,
  onStartStrengthBaseline,
  onScheduleClassicWorkout,
  onScheduleChanged,
  oneRepMaxes,
  onSaveStartingMaxes,
  onOpenCommunity=null,
  initialImportView=null,onMoreImportOptions=null,
}) {
  const [ready,setReady] = useState(null)
  const [trackingReady,setTrackingReady] = useState(true)
  const [trackingError,setTrackingError] = useState('')
  const [planned,setPlanned] = useState([])
  const [library,setLibrary] = useState([])
  const [tracking,setTracking] = useState([])
  const [sessions,setSessions] = useState([])
  const [showAdd,setShowAdd] = useState(false)
  const [showSubmit,setShowSubmit] = useState(initialImportView==='upload')
  const [showSmartBuilder,setShowSmartBuilder]=useState(false)
  const [submitMode,setSubmitMode] = useState(initialImportView==='upload'?'upload':'build')
  const [form,setForm] = useState({
    scheduled_date:localDateKey(), title:'Squat 3×10', lift:'Squat', scheme:'3x10', notes:'',
  })
  const [submission,setSubmission] = useState({name:'',description:'',source_url:'',visibility:'private'})
  const [message,setMessage] = useState('')
  const [maxPrompt,setMaxPrompt]=useState(null)
  const [maxInputs,setMaxInputs]=useState({})
  const [maxError,setMaxError]=useState('')
  const [maxSaving,setMaxSaving]=useState(false)
  const maxSavingRef=useRef(false)
  const maxPromptRef=useRef(null)
  const [shareCode,setShareCode] = useState('')
  const [shareLink,setShareLink] = useState('')
  const [sharedPreview,setSharedPreview] = useState(null)
  const [planMode,setPlanMode] = useState('programs')
  const [undoAction,setUndoAction] = useState(null)
  const [limitPrompt,setLimitPrompt] = useState(null)
  const [resumePrompt,setResumePrompt] = useState(null)
  const [cancelPrompt,setCancelPrompt] = useState(null)
  const [cancelBusy,setCancelBusy] = useState(false)
  const [category,setCategory] = useState(initialImportView==='manage'?'My Programs':'All')
  const [search,setSearch] = useState('')
  const [previewKey,setPreviewKey] = useState(()=>window.history.state?.planPreviewKey||'archive:squatober')
  const [previewOpen,setPreviewOpen] = useState(()=>Boolean(window.history.state?.tab==='program'&&window.history.state?.planPreviewKey))
  const previewOpener=useRef(null)
  const [editImportedRow,setEditImportedRow]=useState(null)
  const [previewWeek,setPreviewWeek] = useState(1)
  const [previewDay,setPreviewDay] = useState(0)
  const [expandedPreviewDay,setExpandedPreviewDay]=useState(0)
  useEffect(()=>setExpandedPreviewDay(previewDay),[previewKey,previewWeek,previewDay])
  const [scheduleDate,setScheduleDate] = useState(localDateKey())
  const [scheduleKey,setScheduleKey]=useState('')
  const [scheduleWeek,setScheduleWeek]=useState(1)
  const [scheduleDay,setScheduleDay]=useState(0)
  const [scheduleBusy,setScheduleBusy]=useState(false)
  const [scheduleMessage,setScheduleMessage]=useState('')
  const [previewScheduleOpen,setPreviewScheduleOpen]=useState(false)
  const [previewScheduleDate,setPreviewScheduleDate]=useState(localDateKey())
  const [previewScheduledKey,setPreviewScheduledKey]=useState('')
  const scheduleBusyRef=useRef(false)
  const [favorites,setFavorites] = useState(() => {
    const fromProfile=profile?.favorite_programs
    if (Array.isArray(fromProfile)) return fromProfile
    try { return JSON.parse(localStorage.getItem('wb-program-favorites') || '[]') } catch { return [] }
  })

  const classicMeta = {
    'andy-hybrid-12':{category:'Strength + Conditioning',difficulty:'Intermediate'},
    'andy-531-original-6':{category:'Strength',difficulty:'Intermediate'},
    'new-531-leader-anchor-11':{category:'Strength',difficulty:'Intermediate'},
    'andy-bbb-jokers-11':{category:'Strength',difficulty:'Intermediate'},
    'powerbuilding-8':{category:'Powerbuilding',difficulty:'Intermediate'},
    'strength-power-6':{category:'Strength + Power',difficulty:'Intermediate'},
    'reset-4':{category:'General',difficulty:'Beginner'},
  }

  const classicCatalog = useMemo(() => programOrder.map(id => {
    const p=programs[id]
    const meta=classicMeta[id] || {category:'Strength',difficulty:'Intermediate'}
    return {
      key:'classic:'+id,
      id,
      kind:'classic',
      name:p.name,
      shortName:p.shortName,
      description:p.description,
      category:meta.category,
      difficulty:meta.difficulty,
      weeksCount:p.weeksCount,
      daysPerWeek:lifts.length,
      weightBasis:p.basis,
      source:id==='andy-531-original-6' ? 'Andy_531 Spreadsheet.xlsx'
        : id==='new-531-leader-anchor-11' ? 'NEW 531 PROGRAM.docx'
        : id==='andy-bbb-jokers-11' ? 'ANDY 531-Boring But Big-Jokers.xlsx'
        : 'Workset built-in',
      dbName:p.dbName,
      transcriptionStatus:'full',
      getWeek:(targetWeek)=>lifts.map(liftName=>{
        const main=(p.main?.[targetWeek]||[]).map(set => set.pct != null ? `${set.pct}% × ${set.reps}` : `× ${set.reps}`)
        const secondary=p.secondary?.[targetWeek] || p.secondaryByLift?.[liftName]
        const exercises=[
          {name:liftName,prescription:main.length?main.join(', '):'Main work',note:p.rules?.[targetWeek]||''},
        ]
        if(secondary) exercises.push({name:secondary.label||'Supplemental',prescription:secondary.title||'Supplemental work',note:secondary.pct!=null?`${secondary.pct}% target`:''})
        ;(p.assistance?.[liftName]||[]).forEach(name=>exercises.push({name,prescription:'Log as performed',note:''}))
        const conditioning=p.conditioning?.(targetWeek,liftName)
        if(conditioning && conditioning!=='None') exercises.push({name:'Conditioning',prescription:conditioning,note:''})
        return {title:liftName+' Day',lift:liftName,exercises}
      })
    }
  }),[programs,programOrder,lifts])

  const archiveCatalog = useMemo(() => allArchivePrograms.map(p => ({
    ...p,
    key:'archive:'+p.id,
    kind:'archive',
    transcriptionStatus:p.getWeek?'full':(p.transcriptionStatus||'source'),
  })),[])

  const importedCatalog = useMemo(() => library
    .filter(row=>row.owner_user_id===session?.user?.id)
    .map(importedProgramFromLibrary).filter(Boolean),
    [library,session?.user?.id])
  const allPrograms = useMemo(() => [...classicCatalog,...archiveCatalog,...importedCatalog],
    [classicCatalog,archiveCatalog,importedCatalog])
  const programByKey = useMemo(() => Object.fromEntries(allPrograms.map(p=>[p.key,p])),[allPrograms])
  const preview = sharedPreview || programByKey[previewKey] || allPrograms[0]
  const previewLibraryRow=!sharedPreview&&preview?.kind==='custom'?library.find(row=>row.id===preview.id):null
  const calculationByKey=useMemo(()=>Object.fromEntries(allPrograms.map(p=>[p.key,programCalculationBasis(p,makePlannedFromArchive)])),[allPrograms])
  const previewCalculation=sharedPreview?programCalculationBasis(sharedPreview):calculationByKey[preview?.key]||programCalculationBasis(preview,makePlannedFromArchive)
  const previewRunnable = Boolean(preview?.getWeek)
  const previewDays = previewRunnable ? preview.getWeek(previewWeek) : []
  const schedulablePrograms=allPrograms.filter(item=>typeof item.getWeek==='function'&&item.weeksCount>0)
  const scheduleProgram=schedulablePrograms.find(item=>item.key===scheduleKey)
  const scheduleDays=scheduleProgram?.getWeek(scheduleWeek)||[]

  const [weekOffset,setWeekOffset]=useState(0)
  const days=useMemo(()=>{const d=new Date();d.setDate(d.getDate()+weekOffset*7);const start=startOfWeek(d);return Array.from({length:7},(_,i)=>{const day=new Date(start);day.setDate(day.getDate()+i);return day})},[weekOffset])
  const start=localDateKey(days[0]),end=localDateKey(days[6])
  const loadVersion=useRef(0)
  const cacheKey='plan-data:'+start
  const [calendarLoading,setCalendarLoading]=useState(true)
  const [programRefreshing,setProgramRefreshing]=useState(true)
  const previewEditable=trackingReady&&!programRefreshing&&canEditImportedProgram(previewLibraryRow,session.user.id,tracking)
  const shownPlanKey=useRef(null),confirmedCalendarKey=useRef(null)
  const [calendarReadError,setCalendarReadError]=useState('')

  const load = async () => {
    if(!session?.user)return
    const request=++loadVersion.current,owner=session.user.id
    const current=()=>request===loadVersion.current
    const cached=readOfflineState(owner,cacheKey,null)||(weekOffset===0?readOfflineState(owner,'plan-data',null):null)
    const changed=shownPlanKey.current!==cacheKey
    shownPlanKey.current=cacheKey
    setCalendarLoading(true);setProgramRefreshing(true);setCalendarReadError('')
    // Do not show a previous week's schedule or discard the saved program list.
    if(changed){
      setPlanned(cached?.planned||[])
      confirmedCalendarKey.current=cached?cacheKey:null
      if(cached){setReady(true);setLibrary(cached.library||[]);setTracking(cached.tracking||[]);setSessions(cached.sessions||[])}
    }
    const failed=(offline=false)=>{
      if(!current())return
      setProgramRefreshing(false);setCalendarLoading(false);setTrackingReady(false)
      setTrackingError(offline?'Reconnect to confirm your tracked programs. Saved information is still available.':'Could not refresh your programs. Saved information is still available.')
      if(confirmedCalendarKey.current!==cacheKey)setCalendarReadError(offline?'Reconnect to load this week’s schedule.':'This week’s schedule could not be loaded.')
      setReady(true)
    }
    if(navigator.onLine===false||!session.access_token){failed(true);return}
    try{
      const results=await readStartupBatch(signal=>Promise.all([
        supabase.from('planned_workouts').select('*').eq('user_id',owner).gte('scheduled_date',start).lte('scheduled_date',end).order('scheduled_date').abortSignal(signal),
        supabase.from('program_library').select('*').eq('owner_user_id',owner).order('created_at',{ascending:false}).abortSignal(signal),
        supabase.from('user_program_tracking').select('*').eq('user_id',owner).order('updated_at',{ascending:false}).abortSignal(signal),
        supabase.from('training_sessions').select('id,program,workout,completed_at').eq('user_id',owner).not('completed_at','is',null).order('completed_at',{ascending:false}).limit(1000).abortSignal(signal),
      ]))
      if(!current())return
      if(navigator.onLine===false||!confirmedReadRows(results)){failed(navigator.onLine===false);return}
      const [nextPlanned,nextLibrary,nextTracking,nextSessions]=results.map(r=>r.data)
      setReady(true);setTrackingReady(true);setTrackingError('')
      setPlanned(nextPlanned);setLibrary(nextLibrary);setTracking(nextTracking);setSessions(nextSessions)
      confirmedCalendarKey.current=cacheKey
      setCalendarReadError('');setCalendarLoading(false);setProgramRefreshing(false)
      writeOfflineState(owner,cacheKey,{planned:nextPlanned,library:nextLibrary,tracking:nextTracking,sessions:nextSessions})
    }catch{failed(navigator.onLine===false)}
  }

  useEffect(()=>{
    void load()
    const refresh=()=>void load()
    window.addEventListener('online',refresh)
    window.addEventListener('offline',refresh)
    return()=>{++loadVersion.current;window.removeEventListener('online',refresh);window.removeEventListener('offline',refresh)}
  },[session?.user?.id,start,Boolean(session?.access_token)])

  useEffect(() => {
    if(!session?.user)return
    const code=new URLSearchParams(window.location.search).get('program')?.trim().toUpperCase()
    if(!code)return
    let cancelled=false
    const loadSharedProgram=async()=>{
      const {data,error}=await supabase.from('shared_library_items').select('*').eq('share_code',code).eq('item_type','program').maybeSingle()
      if(cancelled)return
      if(error||!data){
        setMessage(error?.message||'Shared program link was not found.')
        return
      }
      const snap=data.payload||{}
      const shared={
        key:'shared:'+code,
        kind:'shared',
        name:snap.name||data.title||'Shared program',
        shortName:snap.name||data.title||'Shared program',
        source:snap.source||'Shared Workset link',
        author:normalizeProgramAuthor(snap.author),
        description:snap.description||'Shared Workset program.',
        category:snap.category||'Shared',
        difficulty:snap.difficulty||'',
        weeksCount:Number(snap.weeksCount||snap.weeks?.length||1),
        daysPerWeek:Number(snap.daysPerWeek||snap.weeks?.[0]?.days?.length||0),
        reviewed:Boolean(snap.kind==='custom'&&snap.reviewed===true),
        sourceWeeks:snap.weeks||[],
        durationLabel:snap.durationLabel||null,
        getWeek:(targetWeek)=>snap.weeks?.find(w=>Number(w.week)===Number(targetWeek))?.days||[],
      }
      setSharedPreview(shared)
      setPreviewKey(shared.key)
      setPreviewWeek(1)
      setPreviewDay(0)
      setPlanMode('programs')
      setSearch('')
      setCategory('All')
      setMessage('Shared program loaded from link.')
      showPreview(shared.key)
    }
    loadSharedProgram()
    return()=>{cancelled=true}
  },[session?.user?.id])

  const matchingSessions = track => {
    const p=programByKey[track.program_key]
    if(!p)return []
    return sessions.filter(row => {
      if(new Date(row.completed_at).getTime() < new Date(track.started_at).getTime()) return false
      if(row.workout?.tracking_program_key === track.program_key) return true
      if(p.kind==='classic') return row.program === p.dbName
      return row.program === p.name
    })
  }

  const expectedSessions = track => {
    const p=programByKey[track.program_key]
    if(!p)return 0
    if((p.kind==='archive'||p.kind==='custom')&&p.getWeek&&p.weeksCount){
      // Archive sources may have mixed 3- and 4-day weeks.
      return Array.from({length:Number(p.weeksCount)},(_,i)=>
        (p.getWeek(i+1)||[]).length).reduce((total,days)=>total+days,0)
    }
    return Number(p.weeksCount||0)*Number(p.daysPerWeek||0)
  }

  useEffect(() => {
    if(programRefreshing || navigator.onLine===false || !trackingReady || !tracking.length || !sessions.length)return
    const autoComplete=async()=>{
      let changed=false
      for(const track of tracking.filter(t=>t.status==='tracking')){
        const expected=expectedSessions(track)
        if(expected>0 && matchingSessions(track).length>=expected){
          const {error}=await supabase.rpc('complete_program_tracking',{target_tracking_id:track.id})
          if(!error) changed=true
        }
      }
      if(changed) await load()
    }
    autoComplete()
  },[programRefreshing,trackingReady,tracking.length,sessions.length])

  const tracked = tracking.filter(t=>t.status==='tracking')
  const paused = tracking.filter(t=>t.status==='paused')
  const cancelled = tracking.filter(t=>t.status==='cancelled')
  const completed = tracking.filter(t=>t.status==='completed')
  const trackedKeys = new Set(tracked.map(t=>t.program_key))
  const pausedKeys = new Set(paused.map(t=>t.program_key))
  const completedKeys = new Set(completed.map(t=>t.program_key))
  const activeProgramLimit=3

  const categories = useMemo(() => ['All','Favorites','My Programs',...Array.from(new Set(allPrograms.map(p=>p.category))).filter(category=>category!=='My Programs').sort()],[allPrograms])

  const recentProgramKeys = useMemo(()=>{
    const keys=[]
    for(const row of sessions){
      const match=allPrograms.find(p=>(p.kind==='classic'&&p.dbName===row.program)||p.name===row.program)
      if(match&&!keys.includes(match.key))keys.push(match.key)
      if(keys.length>=6)break
    }
    return keys
  },[sessions,allPrograms])

  const baselineSearchMatch = useMemo(() => {
    if(category!=='All' && category!=='Strength')return false
    const q=search.trim().toLowerCase()
    if(!q)return true
    return ['strength baseline','baseline','1rm','1 rep max','rep max','strength test','max test']
      .some(term=>term.includes(q)||q.includes(term))
  },[category,search])

  const availablePrograms = useMemo(() => {
    const q=search.trim().toLowerCase()
    return allPrograms.filter(p => {
      if(trackedKeys.has(p.key) || pausedKeys.has(p.key) || completedKeys.has(p.key)) return false
      const categoryOk = category === 'All' || (category === 'Favorites' ? favorites.includes(p.key) : p.category === category)
      const searchOk = !q || [p.name,p.category,p.description,p.source].some(v=>String(v||'').toLowerCase().includes(q))
      return categoryOk && searchOk
    }).sort((a,b)=>{
      const ar=recentProgramKeys.indexOf(a.key), br=recentProgramKeys.indexOf(b.key)
      if(ar>=0||br>=0){
        if(ar<0)return 1
        if(br<0)return -1
        return ar-br
      }
      const af=favorites.includes(a.key)?0:1, bf=favorites.includes(b.key)?0:1
      return af-bf || String(a.name).localeCompare(String(b.name))
    })
  },[allPrograms,category,search,favorites,tracking,recentProgramKeys])

  const addWorkout = async e => {
    e.preventDefault()
    const {error} = await supabase.from('planned_workouts').insert({
      user_id:session.user.id,
      scheduled_date:form.scheduled_date,
      title:form.title.trim() || form.lift + ' workout',
      source_program_name:form.scheme === '531-fsl' ? 'Custom 5/3/1' : 'Custom workout',
      source_day:form.lift,
      workout:quickWorkoutPayload(form.lift,form.scheme,form.notes),
      status:'planned',
    })
    if (error) { setMessage(error.message); return }
    setShowAdd(false)
    setMessage('Workout added. If it is scheduled for today, tap Today to run it.')
    await load()
    await onScheduleChanged?.()
  }

  const removePlanned = async id => {
    const row=planned.find(x=>x.id===id)
    if(!row||row.status!=='planned')return
    if(!await confirmWorkset('Remove this scheduled workout? Completed workout history is unchanged.',{title:'Remove planned workout?',confirmLabel:'Remove',cancelLabel:'Keep'}))return
    const {data,error}=await supabase.from('planned_workouts').delete().eq('id',id).eq('user_id',session.user.id).eq('status','planned').select('id').maybeSingle()
    if(error||!data){setMessage('Workout was not removed. Refresh the calendar and try again.');return}
    setUndoAction({label:'Workout removed',run:async()=>{const {error}=await supabase.from('planned_workouts').insert(row);if(error){setMessage('Could not restore workout.');return}setUndoAction(null);await load();await onScheduleChanged?.()}})
    await load()
    await onScheduleChanged?.()
  }

  const toggleFavorite = async key => {
    const next=favorites.includes(key) ? favorites.filter(x=>x!==key) : [...favorites,key]
    setFavorites(next)
    localStorage.setItem('wb-program-favorites',JSON.stringify(next))
    if(session?.user){
      const {error}=await supabase.from('profiles').update({favorite_programs:next,updated_at:new Date().toISOString()}).eq('id',session.user.id)
      if(error && !String(error.message).includes('favorite_programs')) setMessage(error.message)
    }
  }

  // A preview is a temporary view, not an item at the end of the library.
  const showPreview = key => {
    previewOpener.current=document.activeElement
    const state=window.history.state||{}
    if(state.planPreviewKey)window.history.replaceState({...state,planPreviewKey:key},'',location.href)
    else window.history.pushState({...state,worksetApp:true,tab:'program',planPreviewKey:key},'',location.href)
    setPreviewOpen(true)
  }
  const returnToProgramList=()=>{
    if(editImportedRow){setEditImportedRow(null);return}
    if(window.history.state?.planPreviewKey)window.history.back()
    else setPreviewOpen(false)
  }
  useEffect(()=>{
    const onPop=event=>{
      setEditImportedRow(null)
      const key=event.state?.tab==='program'&&event.state?.planPreviewKey
      if(key){setPreviewKey(key);setPreviewWeek(1);setPreviewDay(0);setExpandedPreviewDay(0);setPreviewOpen(true)}
      else{setPreviewOpen(false);setLimitPrompt(null);setResumePrompt(null);setCancelPrompt(null)}
    }
    window.addEventListener('popstate',onPop)
    return()=>window.removeEventListener('popstate',onPop)
  },[])
  const openPreview = key => {
    setSharedPreview(null)
    setPreviewKey(key)
    setPreviewWeek(1)
    setPreviewDay(0)
    setExpandedPreviewDay(0)
    setMaxPrompt(null);setMaxError('');setShareCode('');setShareLink('');setMessage('');setPreviewScheduleOpen(false);setPreviewScheduledKey('')
    showPreview(key)
  }

  const snapshotProgram = p => ({
    key:p.key,
    name:p.name,
    kind:p.kind,
    source:p.source,
    ...(p.author?{author:p.author}:{}),
    description:p.description,
    category:p.category,
    difficulty:p.difficulty,
    weeksCount:p.weeksCount,
    daysPerWeek:p.daysPerWeek,
    reviewed:Boolean(p.kind==='custom'&&p.reviewed===true),
    weeks:Array.from({length:Number(p.weeksCount||0)},(_,i)=>{
      const n=i+1
      return {week:n,days:p.getWeek?p.getWeek(n):[]}
    })
  })

  const createProgramVersion = async p => {
    const {data:latest}=await supabase.from('program_versions').select('version_number')
      .eq('user_id',session.user.id).eq('program_key',p.key)
      .order('version_number',{ascending:false}).limit(1)
    const version=Number(latest?.[0]?.version_number||0)+1
    const {data,error}=await supabase.from('program_versions').insert({
      user_id:session.user.id,
      program_key:p.key,
      version_number:version,
      title:p.name,
      snapshot:{...snapshotProgram(p),...(p.id===ORIGINAL_CHALLENGE_ID?{starting_one_rms:originalChallengeStartingMaxes(oneRepMaxes)}:{})}
    }).select('id').single()
    if(error)return null
    return data?.id||null
  }

  const shareProgram = async p => {
    if(!session?.user||!p)return
    setMessage('Creating share link…')
    setShareCode('')
    setShareLink('')
    const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const code=Array.from({length:8},()=>chars[Math.floor(Math.random()*chars.length)]).join('')
    const {error}=await supabase.from('shared_library_items').insert({
      owner_user_id:session.user.id,
      share_code:code,
      item_type:'program',
      title:p.name,
      payload:snapshotProgram(p)
    })
    if(error){setMessage('Could not create share link: '+error.message);return}
    const url=new URL(window.location.href)
    url.search=''
    url.hash=''
    url.searchParams.set('program',code)
    const link=url.toString()
    setShareCode(code)
    setShareLink(link)
    let copied=false
    try{await navigator.clipboard.writeText(link);copied=true}catch{}
    setMessage(copied?'Program link copied to clipboard.':'Share link created. Tap Copy link below.')
  }

  const copyShareCode = async () => {
    if(!shareCode)return
    try{
      await navigator.clipboard.writeText(shareCode)
      setMessage('Share code copied to clipboard.')
    }catch{
      setMessage('Copy was blocked by the browser. Select the code and copy it manually.')
    }
  }

  const copyShareLink = async () => {
    if(!shareLink)return
    try{
      await navigator.clipboard.writeText(shareLink)
      setMessage('Program link copied to clipboard.')
    }catch{
      setMessage('Copy was blocked by the browser. Select the link and copy it manually.')
    }
  }

  const saveSharedImportedProgram=async()=>{
    if(!session?.user?.id||!sharedPreview?.reviewed||!sharedPreview.sourceWeeks?.length)return
    const candidate={name:sharedPreview.name,weeks:sharedPreview.sourceWeeks}
    const problems=validateReviewedProgram(candidate)
    if(problems.length){
      setMessage('Shared program needs corrections before saving: '+problems[0])
      return
    }
    const normalized=normalizeReviewedProgram(candidate)
    const {data,error}=await supabase.from('program_library').insert({
      owner_user_id:session.user.id,name:sharedPreview.name,
      description:'Reviewed copy of shared '+sharedPreview.name,
      source_type:'manual',visibility:'private',status:'active',
      weeks_count:normalized.weekCount,
      plan:{schema_version:1,reviewed:true,import_source:'shared',
        ...(sharedPreview.author?{author_name:normalizeProgramAuthor(sharedPreview.author)}:{}),
        source_file:sharedPreview.source||'Shared WorkSet program',
        source_format:'shared',weeks:normalized.weeks},
    }).select('id').single()
    if(error){setMessage('Could not save shared program: '+error.message);return}
    await load()
    await onTrackingChanged?.()
    setSharedPreview(null)
    setPreviewKey(importedProgramKey(data.id))
    if(window.history.state?.planPreviewKey)window.history.replaceState({...window.history.state,planPreviewKey:importedProgramKey(data.id)},'',location.href)
    setPreviewWeek(1);setPreviewDay(0)
    setSearch('');setCategory('All')
    setMessage('Shared program saved privately. You can track it now.')
  }

  const nativeShareProgram = async () => {
    if(!shareLink||!navigator.share)return
    try{await navigator.share({title:preview?.name||'Workset program',text:'Workset program',url:shareLink})}catch{}
  }

  const startTracking = async p => {
    if(!session?.user || !p || programRefreshing)return
    if(navigator.onLine===false){setMessage('Reconnect before starting a tracked program.');return}
    if(!p.getWeek){
      setMessage(p.name+' is cataloged from your archive but still needs its source prescription transcribed before it can be tracked.')
      return
    }
    if(p.id===ORIGINAL_CHALLENGE_ID){
      const saved=originalChallengeStartingMaxes(oneRepMaxes)
      const missing=['Squat','Bench','Deadlift','Press'].filter(lift=>!saved[lift])
      if(missing.length){
        if(!previewOpen||preview?.key!==p.key)openPreview(p.key)
        setMaxInputs(Object.fromEntries(missing.map(lift=>[lift,''])))
        setMaxError('');setMaxPrompt({key:p.key,missing})
        requestAnimationFrame(()=>maxPromptRef.current?.scrollIntoView({block:'nearest'}))
        return
      }
    }
    if(tracked.length>=activeProgramLimit){setLimitPrompt(p);return}
    setMaxPrompt(null)
    const versionId=await createProgramVersion(p)
    if((p.id===ORIGINAL_CHALLENGE_ID||p.kind==='custom')&&!versionId){
      setMessage('Could not save this program version. Tracking was not started.')
      return
    }
    const {data,error}=await supabase.rpc('start_program_tracking',{
      target_program_key:p.key,
      target_program_name:p.name,
      target_program_kind:p.kind,
    })
    if(error){
      setTrackingReady(false)
      setMessage('Run the unified-program-tracking migration first: '+error.message)
      return
    }
    const trackId=Array.isArray(data)?data[0]?.id:data?.id
    if(trackId&&versionId)await supabase.from('user_program_tracking').update({program_version_id:versionId}).eq('id',trackId)
    if(p.kind==='classic') await chooseProgram(p.id)
    setMessage(p.name+' is now in Tracked Programs. Version snapshot saved.')
    await load()
    await onTrackingChanged?.()
  }

  const saveMissingMaxes=async event=>{
    event.preventDefault()
    if(maxSavingRef.current||!maxPrompt||!onSaveStartingMaxes)return
    const patch=Object.fromEntries(maxPrompt.missing.map(lift=>[lift,Number(maxInputs[lift])]))
    if(Object.values(patch).some(value=>!Number.isFinite(value)||value<=0)){setMaxError('Enter a positive full 1RM in pounds for each missing lift.');return}
    maxSavingRef.current=true;setMaxSaving(true);setMaxError('')
    try{
      const result=await onSaveStartingMaxes(patch)
      if(result?.error){setMaxError(result.error.message||'Could not save your 1RMs. Try again.');return}
      setMaxPrompt(null)
      setMessage(result?.offline?'1RMs saved on this device. Reconnect before tracking.':'✓ Starting 1RMs saved. Tap Track this program to continue.')
    }catch(error){setMaxError(error?.message||'Could not save your 1RMs. Try again.')}
    finally{maxSavingRef.current=false;setMaxSaving(false)}
  }

  const pauseTracking = async (track,{thenStart=null}={}) => {
    if(programRefreshing)return false
    const {error}=await supabase.rpc('pause_program_tracking',{target_tracking_id:track.id})
    if(error){
      setMessage(error.message.includes('function')?'Run the 3-program limit / pause migration in Supabase first.':error.message)
      return false
    }
    setLimitPrompt(null)
    await load()
    await onTrackingChanged?.()
    if(thenStart){
      const versionId=await createProgramVersion(thenStart)
      const {data:startData,error:startError}=await supabase.rpc('start_program_tracking',{
        target_program_key:thenStart.key,
        target_program_name:thenStart.name,
        target_program_kind:thenStart.kind,
      })
      if(startError){setMessage(startError.message);return false}
      const trackId=Array.isArray(startData)?startData[0]?.id:startData?.id
      if(trackId&&versionId)await supabase.from('user_program_tracking').update({program_version_id:versionId}).eq('id',trackId)
      if(thenStart.kind==='classic')await chooseProgram(thenStart.id)
      setMessage(track.program_name+' paused. '+thenStart.name+' is now active.')
      await load()
      await onTrackingChanged?.()
      return true
    }
    setMessage(track.program_name+' paused. Its progress is saved.')
    return true
  }

  const resumeTracking = track => {
    if(tracked.length>=activeProgramLimit){
      setMessage('You already have 3 active programs. Pause or complete one before resuming this program.')
      return
    }
    setResumePrompt(track)
  }

  const confirmResumeTracking = async restartFromBeginning => {
    const track=resumePrompt
    if(!track)return
    const {error}=await supabase.rpc('resume_program_tracking_with_option',{
      target_tracking_id:track.id,
      restart_from_beginning:Boolean(restartFromBeginning),
    })
    if(error){
      setMessage(error.message.includes('function')?'Run the follow-up pause/resume migration in Supabase first.':error.message)
      return
    }
    setResumePrompt(null)
    setMessage(restartFromBeginning
      ? track.program_name+' restarted from the beginning. Previous workout history is still preserved.'
      : track.program_name+' resumed where you left off.')
    await load()
    await onTrackingChanged?.()
  }

  const cancelTracking = track => setCancelPrompt(track)

  const confirmCancelTracking = async () => {
    const track=cancelPrompt
    if(!track||cancelBusy)return
    setCancelBusy(true)

    const {error}=await supabase.rpc('cancel_program_tracking',{target_tracking_id:track.id})
    if(error){
      // Never remove the tracking row when the server transition fails.
      // Retrying after the backend is ready preserves the stopped-program archive.
      setMessage('Could not stop tracking this program. Your program history is unchanged. Please try again.')
      setCancelBusy(false)
      return
    }

    setCancelPrompt(null)
    setMessage(track.program_name+' is no longer being tracked. Completed workouts remain in history; tracking it again will start from the beginning.')
    await load()
    await onTrackingChanged?.()
    setCancelBusy(false)
  }

  const markComplete = async track => {
    const {error}=await supabase.rpc('complete_program_tracking',{target_tracking_id:track.id})
    if(error){setMessage(error.message);return}
    setMessage('')
    setUndoAction({label:track.program_name+' marked complete',run:async()=>{await supabase.from('user_program_tracking').update({status:'tracking',completed_at:null,updated_at:new Date().toISOString()}).eq('id',track.id);setUndoAction(null);await load();await onTrackingChanged?.()}})
    await load()
    await onTrackingChanged?.()
    await onProgramCompleted?.(track)
  }

  const scheduleProgramWorkout = async (preview,previewWeek,previewDay,scheduleDate) => {
    if(!session?.user || !preview)return
    if(typeof preview.getWeek!=='function'){
      setMessage(preview.name+' is source-backed only right now. I will not create a fake workout from an untranscribed file.')
      return
    }
    const chosen=preview.getWeek(previewWeek)[previewDay]
    if(!chosen||!/^\d{4}-\d{2}-\d{2}$/.test(scheduleDate)){setMessage('Choose a valid workout and date.');return}

    if(preview.kind==='classic'&&onScheduleClassicWorkout){
      const targetLift=chosen?.lift||String(chosen?.title||'Squat').replace(/\s+Day$/i,'')
      const result=await onScheduleClassicWorkout({
        programId:preview.id,
        week:previewWeek,
        lift:targetLift,
        scheduledDate:scheduleDate,
      })
      if(result?.error){setMessage(result.error);return}
      setMessage(`${preview.name} · ${chosen.title} added to ${scheduleDate}.`)
      await load()
      await onScheduleChanged?.()
      return
    }

    let payload
    if(preview.kind==='archive'||preview.kind==='custom'){
      const activeTrack=tracking.find(track=>track.program_key===preview.key&&track.status==='tracking')
      if(preview.id===ORIGINAL_CHALLENGE_ID&&previewWeek>=7&&!activeTrack){
        setMessage('Track 531 Original Challenge first. Week 7 onward requires Week 6 test results from that program run.')
        return
      }
      let initialMaxes=oneRepMaxes||{}
      if(preview.id===ORIGINAL_CHALLENGE_ID&&activeTrack?.program_version_id){
        const {data:version,error:versionError}=await supabase.from('program_versions')
          .select('snapshot').eq('user_id',session.user.id)
          .eq('id',activeTrack.program_version_id).maybeSingle()
        if(versionError){setMessage('Could not load this program’s original 1RM baseline: '+versionError.message);return}
        const stored=version?.snapshot?.starting_one_rms
        if(stored&&Object.keys(stored).length===4){
          initialMaxes=stored
        }else{
          // A pre-upgrade tracked run has no initial baseline yet; capture
          // current saved maxima once so later scheduled days remain stable.
          const recovered=originalChallengeStartingMaxes(oneRepMaxes)
          if(Object.keys(recovered).length!==4){
            setMessage('Set all four starting 1RMs before scheduling this existing program run.')
            return
          }
          const {error:saveError}=await supabase.from('program_versions')
            .update({snapshot:{...(version?.snapshot||{}),starting_one_rms:recovered}})
            .eq('user_id',session.user.id).eq('id',activeTrack.program_version_id)
          if(saveError){setMessage('Could not lock the starting 1RMs: '+saveError.message);return}
          initialMaxes=recovered
        }
      }
      try{
        payload=preview.kind==='custom'
          ?makePlannedFromImported(preview,previewWeek,previewDay,scheduleDate,initialMaxes)
          :makePlannedFromArchive(preview,previewWeek,previewDay,scheduleDate,initialMaxes)
      }catch(error){setMessage(error.message||'Could not build imported workout.');return}
      payload.workout={...payload.workout,tracking_program_key:preview.key,
        ...(preview.id===ORIGINAL_CHALLENGE_ID?{challenge_starting_one_rms:originalChallengeStartingMaxes(initialMaxes)}:{}),
        tracking_started_at:activeTrack?.started_at||null}
    } else {
      payload={
        scheduled_date:scheduleDate,
        title:chosen.title,
        source_program_name:preview.name,
        source_week:previewWeek,
        source_day:chosen.title,
        workout:{
          version:2,type:'flexible',tracking_program_key:preview.key,source:preview.source,
          notes:'',exercises:(chosen.exercises||[]).map((item,i)=>({...item,id:`e${i+1}`,result:'',done:false})),
          sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:'',
        },
        status:'planned',
      }
    }
    payload.workout={...payload.workout,scheduled_explicitly:true,started_explicitly:false}
    const {error}=await supabase.from('planned_workouts').insert({...payload,user_id:session.user.id})
    if(error){setMessage(error.message);return}
    setMessage(`${preview.name} · ${payload.title} added to ${scheduleDate}.`)
    await load()
    await onScheduleChanged?.()
    return true
  }

  const submitScheduledProgram=async event=>{
    event.preventDefault()
    if(scheduleBusyRef.current||!scheduleProgram||!scheduleDays[scheduleDay]||!scheduleDate)return
    scheduleBusyRef.current=true;setScheduleBusy(true);setMessage('');setScheduleMessage('')
    try{await scheduleProgramWorkout(scheduleProgram,scheduleWeek,scheduleDay,scheduleDate)}
    catch{setScheduleMessage('Could not schedule this workout. Check your connection and try again.')}
    finally{scheduleBusyRef.current=false;setScheduleBusy(false)}
  }

  const previewScheduleKey=JSON.stringify([preview?.key,previewWeek,previewDay,previewScheduleDate])
  const scheduleReviewedDay=async event=>{
    event.preventDefault()
    if(scheduleBusyRef.current||programRefreshing||!trackingReady||preview?.kind!=='custom'||!preview?.reviewed||!previewDays[previewDay]||!previewScheduleDate||previewScheduledKey===previewScheduleKey)return
    scheduleBusyRef.current=true;setScheduleBusy(true);setMessage('')
    try{
      if(await scheduleProgramWorkout(preview,previewWeek,previewDay,previewScheduleDate))setPreviewScheduledKey(previewScheduleKey)
    }catch{setMessage('Could not schedule this workout. Check your connection and try again.')}
    finally{scheduleBusyRef.current=false;setScheduleBusy(false)}
  }

  const submitPlan = async e => {
    e.preventDefault()
    const sourceUrl=submitMode==='link'?submission.source_url.trim():null
    const name=submission.name.trim()||(submitMode==='link'?'Linked program':'Custom program')
    const {error}=await supabase.from('program_library').insert({
      owner_user_id:session.user.id,name,description:submission.description.trim()||null,
      source_type:submitMode==='link'?'url':'manual',source_url:sourceUrl||null,
      visibility:submission.visibility,status:'draft',
      plan:{submission_mode:submitMode,notes:submission.description.trim()},
    })
    if(error){setMessage(error.message);return}
    setShowSubmit(false)
    setSubmission({name:'',description:'',source_url:'',visibility:'private'})
    setMessage(submitMode==='link'?'Link saved as a draft.':'Workout plan draft saved.')
    await load()
  }

  // The title is a real keyboard-operable button. Non-interactive card
  // space opens the same preview; independent favorite/tracking actions
  // must never accidentally open it.
  const openProgramFromCard=(event,key)=>{
    if(event.target.closest('button,a,input,select,textarea,label,summary,[role="button"]'))return
    event.currentTarget.querySelector('.program-title-trigger')?.focus({preventScroll:true})
    openPreview(key)
  }
  const programTitle=p=><h3 className="program-title-heading"><button type="button" className="program-title-trigger" onClick={event=>{event.currentTarget.focus({preventScroll:true});openPreview(p.key)}}>{p.name}</button></h3>
  const renderProgramCard=p=>{
    const length=p.durationLabel || (p.weeksCount?(`${p.weeksCount} weeks`):'Program')
    const frequency=p.frequencyLabel||(p.daysPerWeek?(`${p.daysPerWeek} day${p.daysPerWeek===1?'':'s'}/wk`):'')
    return <article key={p.key} data-program-preview-key={p.key} className={'archive-card simplified-program-card program-open-card '+(previewKey===p.key?'selected':'')} onClick={event=>openProgramFromCard(event,p.key)}>
      <div className="archive-card-head">
        <span className="program-length">{length}{frequency?' · '+frequency:''}</span>
        <button className={'favorite-button '+(favorites.includes(p.key)?'active':'')} onClick={()=>toggleFavorite(p.key)} title="Favorite">{favorites.includes(p.key)?'★':'☆'}</button>
      </div>
      {programTitle(p)}{p.author&&<small className="program-author">By {p.author}</small>}
            <small className="program-calculation-basis">Weight basis: {calculationByKey[p.key]?.label||"Not confirmed"}</small>
      <div className="program-meta"><span>{p.category}</span></div>
      <button type="button" data-preview-trigger="true" className="wide-button" onClick={()=>openPreview(p.key)}>Preview</button>
    </article>
  }

  if(ready===false){
    return <section className="page-section"><div className="setup-needed">
      <span className="card-label">PLAN UNAVAILABLE</span>
      <h2>Could not load your plan</h2>
      <p>Check your connection and try again. Your saved programs are unchanged.</p>
      <button type="button" className="secondary-action" onClick={()=>void load()}>Retry Plan</button>
    </div></section>
  }

  return <section className="page-section">
    <section className="program-summary compact-plan-summary">
      <span className="card-label">PLAN</span>
      <h2>Programs & scheduling</h2>
      <p>Pick a program first. Scheduling and advanced tools stay out of the way until you need them.</p>
    </section>

    <div className="segmented plan-mode-tabs">
      <button className={planMode==='programs'?'active':''} onClick={()=>setPlanMode('programs')}>Programs</button>
      <button className={planMode==='tools'?'active':''} onClick={()=>{setPlanMode('tools');setMessage('')}}>Schedule & tools</button>
    </div>

    {!trackingReady&&<div className="setup-needed">
      <span className="card-label">PROGRAM CONNECTION</span>
      <h3>Program status not confirmed</h3>
      <p>{trackingError || 'Reconnect and retry. Program browsing still works.'}</p>
      <button type="button" className="secondary-action" disabled={programRefreshing} onClick={()=>void load()}>Retry programs</button>
    </div>}

    {undoAction&&<div className="undo-toast"><span>{undoAction.label}</span><button onClick={undoAction.run}>Undo</button></div>}
    {message&&<div className="status-message">{message}</div>}

    {planMode==='programs'?<>
      {programRefreshing&&<p className="helper-text plan-refresh-status" role="status">Refreshing your programs…</p>}
      {tracked.length>0&&<section className="program-state-section current-program-section">
        <div className="section-heading"><div><span className="card-label">CURRENT</span><h3>Programs you’re training</h3></div><b className="active-program-limit">{tracked.length}/{activeProgramLimit} active</b></div>
        <div className="archive-grid">{tracked.map(track=>{
          const p=programByKey[track.program_key]
          if(!p)return null
          const done=matchingSessions(track).length
          const expected=expectedSessions(track)
          return <article className="archive-card tracked-program-card program-open-card" key={track.id} onClick={event=>openProgramFromCard(event,p.key)}>
            <div className="archive-card-head"><span className="program-length">Run {track.run_number}</span><span className="tracking-badge">CURRENT</span></div>
            {programTitle(p)}{p.author&&<small className="program-author">By {p.author}</small>}
            <small className="program-calculation-basis">Weight basis: {calculationByKey[p.key]?.label||"Not confirmed"}</small>
            <div className="program-progress-track"><div style={{width:(expected ? Math.min(100,done/expected*100) : 0)+'%'}} /></div>
            <small>{done} of {expected||'—'} workouts</small>
            <div className="program-card-actions tracked-program-actions"><button className="wide-button" onClick={()=>openPreview(p.key)}>Preview</button><button className="secondary-action" onClick={()=>pauseTracking(track)}>Pause</button><button className="secondary-action" onClick={()=>markComplete(track)}>Complete</button></div>
          </article>
        })}</div>
      </section>}

      {paused.length>0&&<section className="program-state-section paused-program-section">
        <div className="section-heading"><div><span className="card-label">PAUSED</span><h3>Paused programs</h3></div><span className="helper-text">Progress is saved</span></div>
        <div className="archive-grid">{paused.map(track=>{
          const p=programByKey[track.program_key]
          if(!p)return null
          const done=matchingSessions(track).length
          const expected=expectedSessions(track)
          return <article className="archive-card paused-program-card program-open-card" key={track.id} onClick={event=>openProgramFromCard(event,p.key)}>
            <div className="archive-card-head"><span className="program-length">Run {track.run_number}</span><span className="paused-badge">PAUSED</span></div>
            {programTitle(p)}{p.author&&<small className="program-author">By {p.author}</small>}
            <small className="program-calculation-basis">Weight basis: {calculationByKey[p.key]?.label||"Not confirmed"}</small>
            <div className="program-progress-track"><div style={{width:(expected ? Math.min(100,done/expected*100) : 0)+'%'}} /></div>
            <small>{done} of {expected||'—'} workouts · progress saved</small>
            <div className="program-card-actions paused-program-actions"><button className="wide-button" onClick={()=>openPreview(p.key)}>Preview</button><button className="primary-action" disabled={tracked.length>=activeProgramLimit} onClick={()=>resumeTracking(track)}>{tracked.length>=activeProgramLimit?'3 active · pause one first':'Resume'}</button><button className="secondary-action stop-tracking-button" onClick={()=>cancelTracking(track)}>Stop tracking</button></div>
          </article>
        })}</div>
      </section>}

      <ProgramSuggestions key={session.user.id} userId={session.user.id} catalog={allPrograms} tracking={tracking} onPreview={openPreview}/>
      <section className="simple-card smart-builder-entry">{!showSmartBuilder&&<><div className="smart-builder-heading"><div><span className="card-label">YOUR EQUIPMENT · YOUR GOALS</span><h3>Build a program</h3></div><button type="button" className="secondary-action" onClick={()=>setShowSmartBuilder(v=>!v)}>Build</button></div><p className="helper-text">Optional single or multi-week workouts matched to your equipment.</p></>}{showSmartBuilder&&<SmartProgramBuilder key={session.user.id} session={session} displayName={profile?.display_name} oneRepMaxes={oneRepMaxes} onClose={()=>setShowSmartBuilder(false)} onSaved={async row=>{await load();await onTrackingChanged?.();setShowSmartBuilder(false);setSearch('');setCategory('All');setMessage(row.name+' saved to My Programs.');showPreview(importedProgramKey(row.id))}}/>}</section>
      <section className="library-toolbar simple-card program-picker-toolbar">
        <div className="section-heading"><div><span className="card-label">PROGRAM LIBRARY</span><h3>Find your next program</h3></div><button className="mini-action" onClick={()=>{setSubmitMode('upload');setShowSubmit(v=>!v)}}>{showSubmit?'Close importer':'+ Upload / Add'}</button></div>
        <input className="text-input program-search" value={search} onChange={e=>setSearch(e.target.value)} enterKeyHint="search" onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}} placeholder="Search 5/3/1, Squatober, powerbuilding…"/>
        <div className="category-chips">{categories.map(c=><button key={c} className={category===c?'active':''} onClick={()=>setCategory(c)}>{c}</button>)}</div>
        {recentProgramKeys.length>0&&<div className="recent-programs-row"><span>Recent</span>{recentProgramKeys.slice(0,4).map(key=>{const p=programByKey[key];return p?<button key={key} onClick={()=>openPreview(key)}>{p.name}</button>:null})}</div>}
      </section>

      {showSubmit&&<>
        <div className="segmented program-import-tabs" aria-label="Add a program">
          <button type="button" className={submitMode==='upload'?'active':''} onClick={()=>setSubmitMode('upload')}>Upload</button>
          <button type="button" className={submitMode==='build'?'active':''} onClick={()=>setSubmitMode('build')}>Build</button>
          <button type="button" className={submitMode==='link'?'active':''} onClick={()=>setSubmitMode('link')}>Link</button>
        </div>
        {submitMode==='upload'?<ProgramUpload
          session={session}
          displayName={profile?.display_name||''}
          onClose={()=>setShowSubmit(false)}
          onMoreImportOptions={onMoreImportOptions}
          onSaved={async row=>{
            await load()
            await onTrackingChanged?.()
            setPreviewKey(importedProgramKey(row.id))
            setPreviewWeek(1);setPreviewDay(0)
            setShowSubmit(false);setSearch('');setCategory('All')
            setMessage(row.name+' saved to My Programs. Preview, track or share it below.')
            showPreview(importedProgramKey(row.id))
          }}
        />:<form className="builder-card" onSubmit={submitPlan}>
          <label>Program name<input value={submission.name} onChange={e=>setSubmission(v=>({...v,name:e.target.value}))}/></label>
          {submitMode==='link'&&<label>Source URL<input type="url" required value={submission.source_url} onChange={e=>setSubmission(v=>({...v,source_url:e.target.value}))}/></label>}
          <label>{submitMode==='build'?'Program outline':'Notes'}<textarea value={submission.description} onChange={e=>setSubmission(v=>({...v,description:e.target.value}))}/></label>
          <label>Visibility<select value={submission.visibility} onChange={e=>setSubmission(v=>({...v,visibility:e.target.value}))}><option value="private">Private</option><option value="community">Community</option></select></label>
          <button className="primary-action">Save draft</button>
        </form>}
      </>}

      <div className="archive-grid">
        {baselineSearchMatch&&<article className="archive-card simplified-program-card strength-baseline-card">
          <div className="archive-card-head"><span className="program-length">Strength test · 4-rep baseline</span><span className="tracking-badge">BUILT IN</span></div>
          <h3>Strength Baseline</h3>
          <p>Estimate current 1RMs with controlled 4-rep test sets around RPE 8.5–9.</p>
          <div className="program-meta"><span>Strength</span><span>Single workout</span></div>
          <div className="program-card-actions">
            <button className="wide-button" onClick={()=>onStartStrengthBaseline?.('full')}>Start all 4 lifts</button>
            <button className="secondary-action" onClick={()=>onStartStrengthBaseline?.('upper')}>Upper</button>
            <button className="secondary-action" onClick={()=>onStartStrengthBaseline?.('lower')}>Lower</button>
          </div>
        </article>}
        {availablePrograms.map(renderProgramCard)}
        {!availablePrograms.length&&!baselineSearchMatch&&<div className="empty-state action-empty"><strong>No programs match.</strong><button onClick={()=>{setSearch('');setCategory('All')}}>Clear filters</button></div>}
      </div>

      {previewOpen&&preview&&<ProgramPreviewDialog opener={previewOpener.current} onDismiss={returnToProgramList}>
      <section className="program-preview-card" id="program-preview" aria-labelledby="program-preview-title">
        <div className="program-preview-toolbar">
          <button type="button" className="program-preview-return workset-back-control" aria-label="Back to program list" onClick={returnToProgramList}>← Back</button>
          <h2 id="program-preview-title" tabIndex={-1}>{preview.name}</h2>
          <button type="button" aria-label={favorites.includes(preview.key)?'Remove program from favorites':'Add program to favorites'} aria-pressed={favorites.includes(preview.key)} className={'favorite-button large '+(favorites.includes(preview.key)?'active':'')} onClick={()=>toggleFavorite(preview.key)}>{favorites.includes(preview.key)?'★':'☆'}</button>
        </div>
        {editImportedRow?<ProgramUpload key={editImportedRow.id+':'+editImportedRow.updated_at} session={session} displayName={profile?.display_name||''} editingRow={editImportedRow} onClose={()=>setEditImportedRow(null)} onSaved={async row=>{setLibrary(items=>items.map(item=>item.id===row.id?{...item,...row}:item));setEditImportedRow(null);setPreviewWeek(1);setPreviewDay(0);setMessage('Program updated. Saved training history is unchanged.');await load();await onTrackingChanged?.()}}/>:<>
        <div className="preview-head"><div>{preview.author&&<small className="program-author">By {preview.author}</small>}{preview.description&&<p>{preview.description}</p>}</div></div>
        <div className="preview-facts">
          <div><span>Category</span><strong>{preview.category}</strong></div>
          <div><span>Difficulty</span><strong>{preview.difficulty}</strong></div>
          <div><span>Length</span><strong>{preview.durationLabel || preview.weeksCount+' weeks'}</strong></div>
          <div><span>Frequency</span><strong>{preview.frequencyLabel||preview.daysPerWeek+' days/week'}</strong></div>
        </div>
        <div className="source-pill">Source: {preview.source}</div>
        <section className="program-weight-preview-note" aria-label="Weight calculation basis">
          <div className="preview-weight-summary"><span className="card-label">WEIGHT BASIS</span><strong>{previewCalculation.label}</strong></div>
          <details><summary>How weights are calculated</summary><p>{previewCalculation.description}</p>
          {programWeightNotes(preview)&&<p>{programWeightNotes(preview).detail}</p>}
          <small>Enter your actual or estimated full 1RM in Me. Do not reduce it to a training max yourself. Manual/accessory sets may use other targets.</small></details>
        </section>
        <div className="builder-two preview-controls">
          <label>Week<select value={previewWeek} onChange={e=>{setPreviewWeek(Number(e.target.value));setPreviewDay(0)}}>{Array.from({length:preview.weeksCount},(_,i)=>i+1).map(n=><option key={n} value={n}>Week {n}</option>)}</select></label>
          <div className="preview-workout-picker" role="group" aria-label="Choose workout day"><strong>Choose workout day</strong><div className={"preview-workout-options"+(previewDays.length>0&&previewDays.every(d=>/^(Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)$/i.test(String(d.title).trim()))?" compact-weekdays":"")}>{previewDays.map((d,i)=><button type="button" key={i} aria-pressed={previewDay===i} onClick={()=>{setPreviewDay(i);setExpandedPreviewDay(i)}}>{d.title}</button>)}</div></div>
        </div>
        {previewDays[previewDay]&&<section className="sample-workout preview-day-disclosure">
          <button type="button" className="preview-day-toggle" aria-expanded={expandedPreviewDay===previewDay}
            aria-controls="preview-day-exercises" onClick={()=>setExpandedPreviewDay(value=>value===previewDay?null:previewDay)}>
            <span><strong>{previewDays[previewDay].title}</strong><small>{(previewDays[previewDay].exercises||[]).length} exercises · {expandedPreviewDay===previewDay?'Hide details':'Show details'}</small></span>
            <b className="preview-detail-label">{expandedPreviewDay===previewDay?'Hide ▲':'Show ▼'}</b>
          </button>
          <div id="preview-day-exercises" hidden={expandedPreviewDay!==previewDay}>
            {expandedPreviewDay===previewDay&&previewDays[previewDay]?.exercises?.map((x,i)=><div className="sample-exercise" key={i}><strong>{x.name}</strong><span>{x.prescription}</span>{x.note&&<small>{x.note}</small>}</div>)}
          </div>
        </section>}
        <div className="program-preview-actions">
          {previewEditable&&<button type="button" className="secondary-action" disabled={scheduleBusy} onClick={()=>{setMessage('');setEditImportedRow(previewLibraryRow)}}>Edit imported program</button>}
          {preview.kind==='custom'&&preview.reviewed&&previewDays[previewDay]&&<>
            <button type="button" className="secondary-action" disabled={scheduleBusy||programRefreshing||!trackingReady} onClick={()=>setPreviewScheduleOpen(v=>!v)}>{previewScheduleOpen?'Close scheduling':'Schedule this workout day'}</button>
            {previewScheduleOpen&&<form className="builder-card" aria-label="Schedule imported workout day" onSubmit={scheduleReviewedDay}>
              <p className="helper-text">Add {previewDays[previewDay].title} to Plan without starting or tracking the entire program.</p>
              <label>Workout date<input aria-label="Workout date" type="date" required disabled={scheduleBusy} value={previewScheduleDate} onChange={e=>setPreviewScheduleDate(e.target.value)}/></label>
              <button type="submit" className="primary-action" disabled={scheduleBusy||programRefreshing||!trackingReady||!previewScheduleDate||previewScheduledKey===previewScheduleKey}>{scheduleBusy?'Scheduling…':previewScheduledKey===previewScheduleKey?'Added to schedule':'Add to schedule'}</button>
            </form>}
          </>}
          {sharedPreview?.reviewed&&<button type="button" className="primary-action" onClick={saveSharedImportedProgram}>Save shared copy to My Programs</button>}
          <button className="wide-button" onClick={()=>shareProgram(preview)}>Share program</button>
          {shareLink&&<div className="share-link-inline">
            <span>{shareLink}</span>
            <div><button type="button" onClick={copyShareLink}>Copy link</button>{navigator.share&&<button type="button" onClick={nativeShareProgram}>Share</button>}</div>
          </div>}
          {shareCode&&<div className="share-code-inline"><strong>{shareCode}</strong><button type="button" onClick={copyShareCode}>Copy code</button></div>}
          {maxPrompt?.key===preview.key&&<form ref={maxPromptRef} className="missing-max-callout" onSubmit={saveMissingMaxes} aria-label="Starting 1RMs required"><div role="alert"><strong>Starting 1RM required</strong><p>Enter your full 1RM for {maxPrompt.missing.join(', ')} before tracking {preview.name}. Existing program rules stay unchanged.</p></div>{maxPrompt.missing.map(lift=><label key={lift}>{lift} 1RM (lb)<input type="number" inputMode="decimal" min="0.01" step="any" required value={maxInputs[lift]||''} onChange={e=>setMaxInputs(v=>({...v,[lift]:e.target.value}))}/></label>)}{maxError&&<p role="alert">{maxError}</p>}<button type="submit" className="primary-action" disabled={maxSaving}>{maxSaving?'Saving…':'Save 1RMs and return to program'}</button><button type="button" className="secondary-action" disabled={maxSaving} onClick={()=>setMaxPrompt(null)}>Not now</button></form>}
          {trackingReady&&!trackedKeys.has(preview.key)&&!pausedKeys.has(preview.key)&&preview.kind!=='shared'&&<button className="wide-button" disabled={programRefreshing||maxSaving} onClick={()=>startTracking(preview)}>{tracked.length>=activeProgramLimit?'3 active · choose one to pause':completedKeys.has(preview.key)?'Track this program again':'Track this program'}</button>}
          {message&&<div className="status-message preview-action-status">{message}</div>}
        </div>
        <ProgramCommunity key={preview.key} programName={preview.name} session={session} sharingEnabled={Boolean(profile?.community_opt_in)} onOpenCommunity={onOpenCommunity?()=>{const {planPreviewKey,...state}=window.history.state||{};window.history.replaceState(state,'',location.href);setPreviewOpen(false);onOpenCommunity()}:null}/>
        </>}
      </section></ProgramPreviewDialog>}

      {limitPrompt&&<OverlayPortal onDismiss={()=>setLimitPrompt(null)}><div className="program-choice-backdrop" onClick={()=>setLimitPrompt(null)}>
        <section className="program-choice-sheet" onClick={e=>e.stopPropagation()}>
          <span className="card-label">3 ACTIVE PROGRAMS</span>
          <h3>Pause one to start {limitPrompt.name}</h3>
          <p>You can track up to 3 programs at once. Pausing saves that program's progress and frees a slot.</p>
          <div className="program-pause-choices">{tracked.map(track=><button key={track.id} onClick={()=>pauseTracking(track,{thenStart:limitPrompt})}>
            <span>Pause</span><strong>{track.program_name}</strong><small>and start {limitPrompt.name}</small>
          </button>)}</div>
          <button className="secondary-action" onClick={()=>setLimitPrompt(null)}>Cancel</button>
        </section>
      </div></OverlayPortal>}

      {resumePrompt&&<OverlayPortal onDismiss={()=>setResumePrompt(null)}><div className="program-choice-backdrop" onClick={()=>setResumePrompt(null)}>
        <section className="program-choice-sheet" onClick={e=>e.stopPropagation()}>
          <span className="card-label">RESUME PROGRAM</span>
          <h3>{resumePrompt.program_name}</h3>
          <p>Do you want to continue from where you paused, or restart this program from the beginning?</p>
          <button className="primary-action" onClick={()=>confirmResumeTracking(false)}>Continue where I left off</button>
          <button className="secondary-action restart-program-button" onClick={()=>confirmResumeTracking(true)}>Restart from the beginning</button>
          <small className="helper-text">Restarting resets this program's tracked progress to 0. Your previous workout history is not deleted.</small>
          <button className="secondary-action" onClick={()=>setResumePrompt(null)}>Cancel</button>
        </section>
      </div></OverlayPortal>}

      {cancelPrompt&&<OverlayPortal onDismiss={()=>{if(!cancelBusy)setCancelPrompt(null)}}><div className="program-choice-backdrop" onClick={()=>setCancelPrompt(null)}>
        <section className="program-choice-sheet" onClick={e=>e.stopPropagation()}>
          <span className="card-label">STOP TRACKING</span>
          <h3>{cancelPrompt.program_name}</h3>
          <p>This removes the program from Paused and your tracked-program list. Completed workouts stay in History. If you track this program again later, it starts a new run from the beginning.</p>
          <button className="danger-button" onClick={confirmCancelTracking} disabled={cancelBusy}>{cancelBusy?'Stopping…':'Stop tracking this program'}</button>
          <button className="secondary-action" onClick={()=>setCancelPrompt(null)} disabled={cancelBusy}>Keep it paused</button>
        </section>
      </div></OverlayPortal>}

      {cancelled.length>0&&<details className="completed-programs stopped-programs">
        <summary><span><b>Stopped programs</b><small>{cancelled.length} previous run{cancelled.length===1?'':'s'}</small></span></summary>
        <div className="archive-grid">{cancelled.map(track=>{const p=programByKey[track.program_key];if(!p)return null;return <article className="archive-card completed-program-card program-open-card" key={track.id} onClick={event=>openProgramFromCard(event,p.key)}>{programTitle(p)}{p.author&&<small className="program-author">By {p.author}</small>}
            <small className="program-calculation-basis">Weight basis: {calculationByKey[p.key]?.label||"Not confirmed"}</small><p>Stopped · completed workouts remain in history</p><button className="wide-button" onClick={()=>startTracking(p)}>{tracked.length>=activeProgramLimit?'3 active · choose one to pause':'Track again from beginning'}</button></article>})}</div>
      </details>}

      {completed.length>0&&<details className="completed-programs">
        <summary><span><b>Completed programs</b><small>{completed.length} run{completed.length===1?'':'s'}</small></span></summary>
        <div className="archive-grid">{completed.map(track=>{const p=programByKey[track.program_key];if(!p)return null;return <article className="archive-card completed-program-card program-open-card" key={track.id} onClick={event=>openProgramFromCard(event,p.key)}>{programTitle(p)}{p.author&&<small className="program-author">By {p.author}</small>}
            <small className="program-calculation-basis">Weight basis: {calculationByKey[p.key]?.label||"Not confirmed"}</small><p>{track.completed_at?'Completed '+new Date(track.completed_at).toLocaleDateString():'Completed'}</p><button className="wide-button" onClick={()=>startTracking(p)}>{tracked.length>=activeProgramLimit?'3 active · choose one to pause':'Track again'}</button></article>})}</div>
      </details>}
    </>:<>
      <section className="simple-card weekly-schedule-card">
        <div className="section-heading"><div><span className="card-label">{weekOffset===0?'THIS WEEK':'CALENDAR'}</span><h3>Scheduled workouts</h3></div></div>
        <div className="plan-week-navigation" aria-label="Schedule week"><button type="button" aria-label="Previous schedule week" onClick={()=>{setCalendarLoading(true);setWeekOffset(n=>n-1)}}>‹</button><strong>{days[0].toLocaleDateString(undefined,{month:'short',day:'numeric'})} – {days[6].toLocaleDateString(undefined,{month:'short',day:'numeric'})}</strong><button type="button" aria-label="Next schedule week" onClick={()=>{setCalendarLoading(true);setWeekOffset(n=>n+1)}}>›</button><button type="button" onClick={()=>{if(weekOffset!==0){setCalendarLoading(true);setWeekOffset(0)}}}>This week</button></div>
        {calendarLoading?<p role="status">Loading schedule…</p>:calendarReadError?<p role="status">{calendarReadError}</p>:<div className="weekly-plan">{days.map(calendarDay=>{
          const date=localDateKey(calendarDay),rows=planned.filter(item=>item.scheduled_date===date)
          return <article className="day-plan" key={date}>
            <div className="day-plan-head"><div><strong>{calendarDay.toLocaleDateString(undefined,{weekday:'short'})}</strong><span>{calendarDay.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span></div>{date===localDateKey()&&<b>Today</b>}</div>
            {rows.map(row=><div className="planned-item" key={row.id}><div><strong>{row.title}</strong><span>{row.source_program_name||row.workout?.scheme||'Workout'} · {row.status}</span></div>{row.status==='planned'&&<button type="button" aria-label={'Remove '+row.title} onClick={()=>removePlanned(row.id)}>×</button>}</div>)}
            {!rows.length&&<span className="rest-label">No workout planned</span>}
          </article>
        })}</div>}
        <button className="primary-action" onClick={()=>{if(!showAdd)setForm(v=>({...v,scheduled_date:weekOffset===0?localDateKey():start}));setShowAdd(v=>!v)}}>{showAdd?'Close':'+ Add one-off workout'}</button>
      </section>

      {showAdd&&<form className="builder-card" onSubmit={addWorkout}>
        <h3>Quick workout</h3>
        <label>Date<input type="date" value={form.scheduled_date} onChange={e=>setForm(v=>({...v,scheduled_date:e.target.value}))}/></label>
        <label>Name<input value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))}/></label>
        <div className="builder-two"><label>Primary lift<select value={form.lift} onChange={e=>setForm(v=>({...v,lift:e.target.value}))}>{lifts.map(x=><option key={x}>{x}</option>)}</select></label><label>Scheme<select value={form.scheme} onChange={e=>setForm(v=>({...v,scheme:e.target.value}))}><option value="3x10">3 × 10</option><option value="5x5">5 × 5</option><option value="531-fsl">5/3/1 + FSL 5×5</option><option value="custom">Custom</option></select></label></div>
        <label>Notes<textarea value={form.notes} onChange={e=>setForm(v=>({...v,notes:e.target.value}))}/></label>
        <button className="primary-action">Add to calendar</button>
      </form>}

      <details className="simple-card schedule-program-tools">
        <summary>Schedule a program workout</summary>
        <form className="builder-card" onSubmit={submitScheduledProgram}>
          <p className="helper-text">Choose a specific program day and date. Tracking a program is still managed under Programs.</p>
          <label>Program<select aria-label="Program" required value={scheduleKey} onChange={e=>{setScheduleKey(e.target.value);setScheduleWeek(1);setScheduleDay(0)}}><option value="">Choose a program</option>{schedulablePrograms.map(item=><option key={item.key} value={item.key}>{item.name}</option>)}</select></label>
          {scheduleProgram&&<div className="builder-two"><label>Week<select aria-label="Week" value={scheduleWeek} onChange={e=>{setScheduleWeek(Number(e.target.value));setScheduleDay(0)}}>{Array.from({length:scheduleProgram.weeksCount},(_,i)=><option key={i+1} value={i+1}>Week {i+1}</option>)}</select></label><label>Workout day<select aria-label="Workout day" value={scheduleDay} onChange={e=>setScheduleDay(Number(e.target.value))}>{scheduleDays.map((day,i)=><option key={i} value={i}>{day.title}</option>)}</select></label></div>}
          <label>Date<input aria-label="Date" type="date" required value={scheduleDate} onChange={e=>setScheduleDate(e.target.value)}/></label>
          <button type="submit" className="primary-action" disabled={scheduleBusy||programRefreshing||!scheduleProgram||!scheduleDays[scheduleDay]||!scheduleDate}>{scheduleBusy?'Scheduling…':'Add to schedule'}</button>
          {(scheduleMessage||message)&&<p role="status">{scheduleMessage||message}</p>}
        </form>
      </details>
      <PlannedWorkoutTools session={session} onChanged={async()=>{await load();await onScheduleChanged?.()}} />
      <ShareImportPanel session={session} />
      <WorkoutTemplates session={session} />

      {library.filter(item=>item.owner_user_id===session.user.id).length>0&&<section className="simple-card">
        <div className="section-heading"><div><span className="card-label">YOUR PROGRAM DRAFTS</span><h3>Drafts & links</h3></div></div>
        {library.filter(item=>item.owner_user_id===session.user.id).map(item=><div className="library-row" key={item.id}><div><strong>{item.name}</strong><span>{item.source_type==='url'?'Link · '+item.status:'Program · '+item.status}</span></div><span>{item.visibility}</span></div>)}
      </section>}
    </>}
  </section>
}


export function FeedbackPanel({session,profile}) {
  const [open,setOpen]=useState(false)
  const [category,setCategory]=useState('idea')
  const [message,setMessage]=useState('')
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)

  const submit=async e=>{
    e.preventDefault()
    const clean=message.trim()
    if(!clean||!session?.user)return
    setBusy(true);setStatus('')
    const payload={
      user_id:session.user.id,
      email:session.user.email||null,
      display_name:profile?.display_name||null,
      category,
      message:clean,
      page:window.location.pathname+window.location.search,
      user_agent:navigator.userAgent||null,
    }
    const {data,error}=await supabase.from('feedback_submissions').insert(payload).select('id').single()
    if(error){
      setStatus(error.code==='42P01'?'Feedback storage is not enabled yet.':'Could not send feedback: '+error.message)
      setBusy(false);return
    }
    try{
      await supabase.functions.invoke('feedback-notify',{body:{feedback_id:data.id}})
    }catch{}
    setMessage('')
    setStatus('Thank you — feedback sent.')
    setBusy(false)
  }

  return <section className="simple-card feedback-card">
    <div className="section-heading">
      <div><span className="card-label">FEEDBACK</span><h3>Help make Workset better</h3></div>
      <button type="button" className="feedback-toggle" onClick={()=>setOpen(v=>!v)}>{open?'Close':'Send feedback'}</button>
    </div>
    <p className="feedback-plea">Workset is being built for you. If something feels confusing, broken, annoying, or missing, tell me. I can’t make it better without your help.</p>
    {open&&<form className="feedback-form" onSubmit={submit}>
      <label>What kind of feedback?
        <select value={category} onChange={e=>setCategory(e.target.value)}>
          <option value="bug">Something is broken</option>
          <option value="confusing">Something is confusing</option>
          <option value="idea">I have an idea</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label>Tell me what happened or what you’d change
        <textarea value={message} onChange={e=>setMessage(e.target.value)} placeholder="The more specific you are, the easier it is to improve." rows="5"/>
      </label>
      <button className="primary-action" disabled={busy||!message.trim()}>{busy?'Sending…':'Submit feedback'}</button>
    </form>}
    {status&&<div className="status-message">{status}</div>}
  </section>
}

export function AdminPanel({ programs }) {
  const [users,setUsers] = useState([])
  const [showGuests,setShowGuests] = useState(false)
  const [deleteBusy,setDeleteBusy] = useState(false)
  const userLabel=u=>adminGuestRow(u)?guestDisplayLabel(u.user_id):(u.display_name||u.email||'Unnamed user')
  const [selected,setSelected] = useState(null)
  const selectedUserRef=useRef(null),listScrollRef=useRef(0),restoreListRef=useRef(false)
  const [blockStatus,setBlockStatus]=useState(null)
  const [maxes,setMaxes] = useState(null)
  const [maxDraft,setMaxDraft] = useState({squat:'',bench:'',deadlift:'',press:''})
  const [maxSaveBusy,setMaxSaveBusy] = useState(false)
  const [maxSaveFeedback,setMaxSaveFeedback] = useState(null)
  const [displayNameDraft,setDisplayNameDraft] = useState('')
  const [sessions,setSessions] = useState([])
  const [editSession,setEditSession] = useState(null)
  const [message,setMessage] = useState('')
  const [resetPassword,setResetPassword] = useState('')
  const [feedback,setFeedback] = useState([])
  const [feedbackMessage,setFeedbackMessage] = useState('')

  const loadUsers = async () => {
    let {data,error} = await supabase.rpc('workset_admin_user_overview_h')
    if(error) ({data,error}=await supabase.rpc('admin_user_overview_v2'))
    if (error) ({data,error}=await supabase.rpc('admin_user_overview'))
    if (error) { setMessage(error.message); return }
    setUsers(data || [])
  }
  const loadFeedback=async()=>{
    const {data,error}=await supabase.from('feedback_submissions').select('*').order('created_at',{ascending:false}).limit(100)
    if(error){if(error.code!=='42P01')setFeedbackMessage(error.message);return}
    setFeedback(data||[])
    const unread=(data||[]).filter(row=>row.status==='new').map(row=>row.id)
    if(unread.length){
      await supabase.from('feedback_submissions').update({status:'read',read_at:new Date().toISOString()}).in('id',unread)
      setFeedback(rows=>rows.map(row=>unread.includes(row.id)?{...row,status:'read'}:row))
    }
  }
  useEffect(() => { loadUsers();loadFeedback() },[])

  const closeUserDetail = () => {
    selectedUserRef.current=null;restoreListRef.current=true;setBlockStatus(null)
    setSelected(null)
    setMaxes(null)
    setMaxSaveFeedback(null)
    setSessions([])
    setEditSession(null)
    setMessage('')
  }

  useEffect(() => {
    const handlePopState = () => {
      if(selectedUserRef.current)closeUserDetail()
    }
    const back=e=>{
      if(!selectedUserRef.current)return
      e.preventDefault()
      if(window.history.state?.workoutboardCoachUser)window.history.back()
      else closeUserDetail()
    }
    window.addEventListener('popstate',handlePopState)
    window.addEventListener('workset-admin-back',back)
    window.addEventListener('workset-native-back',back)
    return () => {window.removeEventListener('popstate',handlePopState);window.removeEventListener('workset-admin-back',back);window.removeEventListener('workset-native-back',back)}
  },[])
  useEffect(()=>{
    if(selected){window.scrollTo({top:0,left:0,behavior:'auto'})}
    else if(restoreListRef.current){restoreListRef.current=false;window.scrollTo({top:listScrollRef.current,left:0,behavior:'auto'})}
  },[selected?.user_id])

  const openUser = async user => {
    listScrollRef.current=window.scrollY;selectedUserRef.current=user.user_id;setBlockStatus(null)
    if(!window.history.state?.workoutboardCoachUser){
      window.history.pushState(
        {...(window.history.state||{}),workoutboardCoachUser:user.user_id},
        '',
        window.location.href
      )
    }
    setSelected(user); setMessage(''); setMaxSaveFeedback(null);setEditSession(null);setDisplayNameDraft(user.display_name||'')
    void supabase.rpc('workset_admin_block_status',{p_target:user.user_id}).then(({data,error})=>{if(selectedUserRef.current!==user.user_id)return;setBlockStatus(!error&&data&&Number.isInteger(data.outgoing)&&Number.isInteger(data.incoming)?data:{unavailable:true})}).catch(()=>{if(selectedUserRef.current===user.user_id)setBlockStatus({unavailable:true})})
    const [{data:oneRm},{data:tm},{data:rows}] = await Promise.all([
      supabase.from('one_rep_maxes').select('*').eq('user_id',user.user_id).maybeSingle(),
      supabase.from('training_maxes').select('*').eq('user_id',user.user_id).maybeSingle(),
      supabase.from('training_sessions').select('*').eq('user_id',user.user_id).order('session_date',{ascending:false}).limit(50),
    ])
    if(selectedUserRef.current!==user.user_id)return
    const next=oneRm||{
      squat:tm?.squat==null?null:Math.round((Number(tm.squat)/.85)*100)/100,
      bench:tm?.bench==null?null:Math.round((Number(tm.bench)/.85)*100)/100,
      deadlift:tm?.deadlift==null?null:Math.round((Number(tm.deadlift)/.85)*100)/100,
      press:tm?.press==null?null:Math.round((Number(tm.press)/.85)*100)/100,
    }
    setMaxes(next)
    setMaxDraft({squat:next.squat??'',bench:next.bench??'',deadlift:next.deadlift??'',press:next.press??''})
    setSessions(rows || [])
  }

  const saveProgram = async (programId,week) => {
    if (!selected) return
    const {error}=await supabase.rpc('admin_set_user_program',{target_user:selected.user_id,new_program:programId,new_week:Number(week||1)})
    if(error){setMessage(error.message);return}
    setMessage('User program updated.')
    await loadUsers()
    setSelected(v=>v?{...v,active_program:programId,current_week:Number(week||1)}:v)
  }

  const resetUserPassword = async () => {
    if (!selected || resetPassword.length < 10) { setMessage('Enter a new password with at least 10 characters.'); return }
    const {error}=await supabase.rpc('admin_reset_user_password',{target_user:selected.user_id,new_password:resetPassword})
    setMessage(error?error.message:'Password reset successfully.')
    if(!error)setResetPassword('')
  }

  const saveMaxes = async () => {
    if(!selected||maxSaveBusy)return
    const num=v=>v===''||v==null?null:Math.round(Number(v)*100)/100
    const names=['squat','bench','deadlift','press']
    if(names.some(name=>String(maxDraft[name]??'').trim()!==''&&
      (!Number.isFinite(Number(maxDraft[name]))||Number(maxDraft[name])<0))){
      setMaxSaveFeedback({type:'error',text:'Enter a valid nonnegative 1RM for each lift.'})
      return
    }
    const draft=Object.fromEntries(names.map(name=>[name,num(String(maxDraft[name]??'').trim())]))
    const userId=selected.user_id
    setMaxSaveBusy(true)
    setMaxSaveFeedback({type:'saving',text:'Saving 1RMs…'})
    try{
      const {error}=await supabase.rpc('admin_set_one_rep_maxes',{
        target_user:userId,new_squat:draft.squat,new_bench:draft.bench,
        new_deadlift:draft.deadlift,new_press:draft.press
      })
      if(error)throw error
      const {data:confirmed,error:readError}=await supabase.from('one_rep_maxes')
        .select('squat,bench,deadlift,press').eq('user_id',userId).maybeSingle()
      if(readError||!confirmed)throw new Error('Save submitted, but the database confirmation could not be read. Refresh and verify before retrying.')
      if(names.some(name=>num(confirmed[name])!==draft[name]))
        throw new Error('Save submitted, but the returned database values do not match. Refresh before retrying.')
      if(selected?.user_id!==userId)return
      const verified=Object.fromEntries(names.map(name=>[name,confirmed[name]??'']))
      setMaxes({...confirmed})
      setMaxDraft(verified)
      setMaxSaveFeedback({type:'success',text:'✓ 1RMs saved and verified for '+(selected.display_name||'this athlete')+'. Program weights will use these values.',when:new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})})
    }catch(error){
      setMaxSaveFeedback({type:'error',text:'✕ '+(error?.message||'Could not save 1RMs. Please retry.')})
    }finally{setMaxSaveBusy(false)}
  }

  const saveUserProfile = async () => {
    if(!selected)return
    const clean=displayNameDraft.trim()
    if(!clean){setMessage('Display name cannot be blank.');return}
    const {error}=await supabase.rpc('admin_update_user_profile',{target_user:selected.user_id,new_display_name:clean})
    if(error){setMessage('Run the coaching/1RM migration first: '+error.message);return}
    setSelected(v=>v?{...v,display_name:clean}:v)
    setUsers(rows=>rows.map(row=>row.user_id===selected.user_id?{...row,display_name:clean}:row))
    setMessage('User profile updated.')
  }

  const resetUserTraining = async () => {
    if(!selected)return
    const label=selected.display_name||selected.email||'this user'
    if(!await confirmWorkset(`Reset ALL workouts and 1 rep maxes for ${label}? This cannot be undone.`))return
    setMessage('Resetting training data…')
    const {error}=await supabase.rpc('admin_reset_training',{target_user:selected.user_id})
    if(error){setMessage('Run the product-upgrades migration first: '+error.message);return}
    setMaxes({squat:null,bench:null,deadlift:null,press:null})
    setMaxDraft({squat:'',bench:'',deadlift:'',press:''});setSessions([])
    setSelected(v=>v?{...v,workout_count:0,total_volume:0,last_workout:null,current_week:1}:v)
    await loadUsers();setMessage('Workout history and 1 rep maxes reset.')
  }

  const saveSessionEdit = async () => {
    if(!selected||!editSession)return
    const {error}=await supabase.rpc('admin_update_training_session',{
      target_user:selected.user_id,target_session:editSession.id,new_title:editSession.title,
      new_total_volume:Number(editSession.total_volume||0),new_bodyweight:editSession.bodyweight===''?null:Number(editSession.bodyweight)
    })
    if(error){setMessage('Run the product-upgrades migration first: '+error.message);return}
    setSessions(rows=>rows.map(r=>r.id===editSession.id?{...r,...editSession}:r))
    setEditSession(null);setMessage('Completed session updated.')
  }

  const deleteSession = async row => {
    if(!selected||!await confirmWorkset(`Delete "${row.title}" from this user's history? This cannot be undone.`))return
    const {error}=await supabase.rpc('admin_delete_training_session',{target_user:selected.user_id,target_session:row.id})
    if(error){setMessage('Run the product-upgrades migration first: '+error.message);return}
    setSessions(rows=>rows.filter(r=>r.id!==row.id));setMessage('Session deleted.');await loadUsers()
  }

  const requestAdminDeletion=async()=>{
    if(!deletionPreviewEnabled||!selected||deleteBusy)return
    const target=selected.user_id
    if(!await confirmWorkset('Request permanent deletion of '+userLabel(selected)+'? This includes workouts, drafts and personal history. Staging operator fulfillment is required.'))return
    setDeleteBusy(true)
    try{
      const {data:identity,error:identityError}=await supabase.auth.getUser()
      if(identityError||!identity?.user?.id)throw Error('Administrator session required')
      const {error}=await supabase.rpc('workset_admin_request_deletion_h',{p_target:target,p_expected_user:identity.user.id,p_confirmation:'DELETE'})
      if(error)throw error
      setMessage('Deletion request recorded. No account has been deleted; staging fulfillment is required.')
    }catch{setMessage('Deletion request not confirmed. Check the request queue before retrying.')}
    finally{setDeleteBusy(false)}
  }

  const resolveFeedback=async id=>{
    const {error}=await supabase.from('feedback_submissions').update({status:'resolved',resolved_at:new Date().toISOString()}).eq('id',id)
    if(error){setFeedbackMessage(error.message);return}
    setFeedback(rows=>rows.map(row=>row.id===id?{...row,status:'resolved'}:row))
  }

  const fmtDate=value=>value?new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'Never'
  const fmtFeedbackTime=value=>value?new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''

  if(!selected){
    const totalWorkouts=users.reduce((sum,u)=>sum+Number(u.workout_count||0),0)
    return <section className="page-section">
      <AdminDashboardSummary />
      {deletionPreviewEnabled?<AdminDeletionRequests />:<section className="simple-card account-deletion-disabled" aria-label="Account deletion requests"><h3>Account deletion requests</h3><p className="deletion-disabled-label">Not enabled in production</p><p id="admin-deletion-queue-disabled-note">Account deletion review and fulfillment are unavailable in production.</p><button type="button" className="deletion-disabled-button" disabled aria-describedby="admin-deletion-queue-disabled-note">Load deletion requests</button></section>}
      <AdminContentReports />
      <section className="summary-grid"><div><span>Users</span><strong>{users.length}</strong></div><div><span>Completed workouts</span><strong>{totalWorkouts}</strong></div></section>
      <section className="simple-card admin-feedback-inbox">
        <div className="section-heading"><div><span className="card-label">FEEDBACK INBOX</span><h3>User feedback</h3></div><b className="feedback-count">{feedback.filter(row=>row.status!=='resolved').length}</b></div>
        {feedback.length?<div className="feedback-admin-list">{feedback.map(row=><article className={'feedback-admin-item '+(row.status==='resolved'?'resolved':'')} key={row.id}>
          <div className="feedback-admin-meta"><span className={'feedback-type '+row.category}>{row.category}</span><span>{fmtFeedbackTime(row.created_at)}</span></div>
          <strong>{row.display_name||row.email||'Workset user'}</strong>
          <p>{row.message}</p>
          <small>{row.email||''}{row.page?' · '+row.page:''}</small>
          {row.status!=='resolved'&&<button className="secondary-action" onClick={()=>resolveFeedback(row.id)}>Mark resolved</button>}
        </article>)}</div>:<div className="empty-state">No feedback yet.</div>}
        {feedbackMessage&&<div className="status-message">{feedbackMessage}</div>}
      </section>
      <section className="simple-card">
        <div className="section-heading"><div><span className="card-label">ADMIN</span><h3>Workset users</h3></div></div>
        <label><input type="checkbox" checked={showGuests} onChange={e=>setShowGuests(e.target.checked)}/> Show zero-workout guests (including inactive guests)</label>
        <div className="admin-user-list">{visibleAdminUsers(users,showGuests).map(user=><button className="admin-user-row" key={user.user_id} onClick={()=>openUser(user)}>
          <div><strong>{userLabel(user)}</strong><span>{user.email}</span></div>
          <div><strong>{workoutCountLabel(user.workout_count)}</strong><span>{fmtDate(user.last_workout)}</span></div>
        </button>)}</div>
        {!users.length&&<div className="empty-state">No users returned.</div>}
      </section>
      {message&&<div className="status-message">{message}</div>}
    </section>
  }

  return <section className="page-section">
    <button type="button" className="secondary-action" onClick={()=>{
      if(window.history.state?.workoutboardCoachUser)window.history.back()
      else closeUserDetail()
    }}>← All users</button>
    <section className="profile-card">
      <span className="card-label">COACH MODE</span><h2>{userLabel(selected)}</h2><p>{selected.email}</p>
      <div className="admin-meta"><span>{workoutCountLabel(selected.workout_count)}</span><span>{Number(selected.total_volume||0).toLocaleString()} lb tracked volume</span><span>Last: {fmtDate(selected.last_workout)}</span></div>
      <section className="simple-card" aria-label="Read-only block status"><h3>Block status</h3>{blockStatus?.unavailable?<p>Block status unavailable.</p>:blockStatus?<p>Blocked users: {blockStatus.outgoing} · Blocked by: {blockStatus.incoming}</p>:<p>Loading block status…</p>}<small>Read-only; members manage their own blocks.</small></section>
      <DetachedRestrictionReview key={selected.user_id} userId={selected.user_id}/>
    </section>

    <section className="simple-card">
      <div className="section-heading"><div><span className="card-label">ATHLETE PROFILE</span><h3>Edit user information</h3></div></div>
      <label className="admin-field">Display name<input value={displayNameDraft} onChange={e=>setDisplayNameDraft(e.target.value)} /></label>
      <button className="wide-button" onClick={saveUserProfile}>Save profile</button>
    </section>

    <section className="simple-card">
      <div className="section-heading"><div><span className="card-label">PROGRAM</span><h3>Manage current program</h3></div></div>
      <div className="builder-two">
        <label className="admin-field">Program<select id="admin-program" defaultValue={selected.active_program||'andy-hybrid-12'}>{Object.entries(programs).map(([id,p])=><option value={id} key={id}>{p.name}</option>)}</select></label>
        <label className="admin-field">Week<input id="admin-week" type="number" min="1" max="20" defaultValue={selected.current_week||1}/></label>
      </div>
      <button className="wide-button" onClick={()=>saveProgram(document.getElementById('admin-program').value,document.getElementById('admin-week').value)}>Save program/week</button>
    </section>

    <section className="simple-card">
      <div className="section-heading"><div><span className="card-label">1 REP MAXES</span><h3>Coach training numbers</h3></div></div>
      <p className="helper-text">These are the athlete's true saved 1RMs. Workset calculates each program's training max and working percentages from them.</p>
      <div className="admin-edit-max-grid">
        {['squat','bench','deadlift','press'].map(name=><label key={name}><span>{name[0].toUpperCase()+name.slice(1)}</span><input type="number" inputMode="decimal" value={maxDraft[name]} onChange={e=>{setMaxDraft(v=>({...v,[name]:e.target.value}));setMaxSaveFeedback(null)}} placeholder="—"/></label>)}
      </div>
      <button type="button" className="wide-button" onClick={saveMaxes} disabled={maxSaveBusy} aria-busy={maxSaveBusy}>{maxSaveBusy?'Saving 1RMs…':'Save 1 rep maxes'}</button>
      {maxSaveFeedback&&<div className={'admin-max-save-feedback '+maxSaveFeedback.type}
        role={maxSaveFeedback.type==='error'?'alert':'status'} aria-live={maxSaveFeedback.type==='error'?'assertive':'polite'}>
        <strong>{maxSaveFeedback.text}</strong>
        {maxSaveFeedback.when&&<small>Confirmed at {maxSaveFeedback.when}</small>}
      </div>}
    </section>

    <section className="simple-card">
      <div className="section-heading"><div><span className="card-label">ACCOUNT ACCESS</span><h3>Reset password</h3></div></div>
      <p className="helper-text">Set a new password for this user without email.</p>
      <div className="admin-password-row"><input type="password" value={resetPassword} onChange={e=>setResetPassword(e.target.value)} placeholder="New password (10+ characters)"/><button onClick={resetUserPassword}>Reset</button></div>
    </section>

    <section className="simple-card danger-card">
      <div className="section-heading"><div><span className="card-label">RESET TRAINING DATA</span><h3>Start this user over</h3></div></div>
      <p className="helper-text">Deletes workout history, planned workouts, shared results, community activity, and clears all saved 1 rep maxes. Account and program stay in place.</p>
      <button className="danger-button" onClick={resetUserTraining}>Reset workouts + 1RMs</button>
    </section>

    {deletionPreviewEnabled?<section className="simple-card danger-card"><h3>Delete user</h3><p>Staging only: requests require operator fulfillment.</p><button type="button" className="danger-button" disabled={deleteBusy} onClick={requestAdminDeletion}>Request user deletion</button></section>:<section className="simple-card account-deletion-disabled" aria-label="Delete user"><h3>Delete user</h3><p className="deletion-disabled-label">Not enabled in production</p><p id="admin-deletion-disabled-note">Account deletion requests and fulfillment are disabled. No account can be deleted here.</p><button type="button" className="deletion-disabled-button" disabled aria-describedby="admin-deletion-disabled-note">Request user deletion</button></section>}
    {editSession&&<section className="builder-card session-editor">
      <span className="card-label">EDIT COMPLETED SESSION</span>
      <label>Title<input value={editSession.title||''} onChange={e=>setEditSession(v=>({...v,title:e.target.value}))}/></label>
      <div className="builder-two"><label>Tracked volume<input type="number" value={editSession.total_volume??''} onChange={e=>setEditSession(v=>({...v,total_volume:e.target.value}))}/></label><label>Bodyweight<input type="number" value={editSession.bodyweight??''} onChange={e=>setEditSession(v=>({...v,bodyweight:e.target.value}))}/></label></div>
      <div className="session-edit-actions"><button className="secondary-action" onClick={()=>setEditSession(null)}>Cancel</button><button className="primary-action" onClick={saveSessionEdit}>Save session</button></div>
    </section>}

    <section className="simple-card">
      <div className="section-heading"><div><span className="card-label">RECENT HISTORY</span><h3>Training sessions</h3></div></div>
      <div className="admin-session-list">{sessions.map(row=><div className="library-row admin-history-row" key={row.id}>
        <div><strong>{row.title}</strong><span>{fmtDate(row.session_date)}{row.program?' · '+row.program:''}</span></div>
        <div className="admin-session-volume"><strong>{Number(row.total_volume||0).toLocaleString()} lb</strong><span>{row.estimated_1rm?'e1RM '+Math.round(row.estimated_1rm):''}</span></div>
        <div className="admin-history-actions"><button onClick={()=>setEditSession({...row,bodyweight:row.bodyweight??''})}>Edit</button><button className="danger-lite" onClick={()=>deleteSession(row)}>Delete</button></div>
      </div>)}
      {!sessions.length&&<div className="empty-state">No completed sessions yet.</div>}</div>
    </section>
    {message&&<div className="status-message">{message}</div>}
  </section>
}
