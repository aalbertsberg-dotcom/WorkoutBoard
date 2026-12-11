import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {supabase} from './supabase'
import {attemptWorksetInviteEmail} from './inviteDelivery.js'
import {confirmWorkset} from './worksetDialogs'
import {blankTeamStatus,teamStatusSnapshot,latestSharedTeamWorkout} from './teamProgress.js'

// Program groups are private. Joining explicitly opts in to sharing completed
// summaries with that group; members can switch it off and delete old summaries.
export default function ProgramGroups(props){
  // Do not paint any previous account's groups, join codes, or shared details.
  return <AccountProgramGroups key={props.session?.user?.id||'signed-out'} {...props}/>
}
function AccountProgramGroups({session,profile,friends=[],programOptions=[],tracks=[],planned=null}){
  const userId=session?.user?.id
  const activeUserRef=useRef(userId)
  const activeGroupRef=useRef('')
  const groupRequestVersion=useRef(0)
  const recapRequestVersion=useRef(0)
  activeUserRef.current=userId
  useEffect(()=>{
    activeUserRef.current=userId
    return()=>{activeUserRef.current=null;++groupRequestVersion.current;++recapRequestVersion.current}
  },[userId])
  const [groups,setGroups]=useState([])
  const [selectedId,setSelectedId]=useState('')
  const [memberRowsState,setMembers]=useState([])
  const [postRowsState,setPosts]=useState([])
  const [resultRowsState,setResults]=useState([])
  const [statusRowsState,setStatuses]=useState([])
  const [loadedGroup,setLoadedGroup]=useState('')
  const [statusAvailable,setStatusAvailable]=useState(false)
  const members=loadedGroup===selectedId?memberRowsState:[]
  const posts=loadedGroup===selectedId?postRowsState:[]
  const results=loadedGroup===selectedId?resultRowsState:[]
  const statuses=loadedGroup===selectedId?statusRowsState:[]
  const [name,setName]=useState('')
  const [program,setProgram]=useState('')
  const [code,setCode]=useState('')
  const [friendToInvite,setFriendToInvite]=useState('')
  const [form,setForm]=useState('')
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(false)
  const [groupsLoading,setGroupsLoading]=useState(true)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const selected=groups.find(group=>group.id===selectedId)
  activeGroupRef.current=selectedId
  const me=members.find(member=>member.user_id===userId)
  const options=useMemo(()=>[...new Set(programOptions.map(choice=>choice.name).filter(Boolean))],[programOptions])

  const loadGroups=useCallback(async(preferId='')=>{
    if(!userId)return
    const version=++groupRequestVersion.current
    setGroupsLoading(true)
    const {data,error:loadError}=await supabase.from('program_groups')
      .select('id,owner_user_id,name,program_name,join_code,created_at')
      .order('created_at',{ascending:false})
    if(activeUserRef.current!==userId||version!==groupRequestVersion.current)return
    setGroupsLoading(false)
    if(loadError){setGroups([]);setSelectedId('');setError('Could not load program groups: '+loadError.message);return}
    const next=data||[]
    setGroups(next)
    setSelectedId(previous=>{
      if(preferId&&next.some(row=>row.id===preferId))return preferId
      return next.some(row=>row.id===previous)?previous:(next[0]?.id||'')
    })
  },[userId])

  const loadRecaps=useCallback(async()=>{
    if(!selectedId||!userId)return
    const version=++recapRequestVersion.current
    const isCurrent=()=>activeUserRef.current===userId&&activeGroupRef.current===selectedId&&version===recapRequestVersion.current
    const clearSharedDetails=()=>{setMembers([]);setPosts([]);setResults([]);setStatuses([]);setLoadedGroup('');setStatusAvailable(false)}
    const [{data:memberRows,error:memberError},{data:postRows,error:postError},statusResult]=await Promise.all([
      supabase.from('program_group_members').select('user_id,display_name,share_workouts,joined_at')
        .eq('group_id',selectedId).order('joined_at',{ascending:true}),
      supabase.from('program_group_posts').select('id,group_id,week,workout_key,title,first_completed_at,updated_at')
        .eq('group_id',selectedId).order('updated_at',{ascending:false}).limit(80),
      supabase.from('program_group_member_status').select('*').eq('group_id',selectedId)
    ])
    if(!isCurrent())return
    if(memberError||postError){clearSharedDetails();setError('Could not load group activity: '+(memberError||postError).message);return}
    const nextPosts=postRows||[]
    const ids=nextPosts.map(row=>row.id)
    let resultRows=[]
    if(ids.length){
      const {data,error:resultError}=await supabase.from('program_group_results')
        .select('post_id,user_id,display_name,total_volume,estimated_1rm,completed_at').in('post_id',ids)
      if(!isCurrent())return
      if(resultError){clearSharedDetails();setError('Could not load group results: '+resultError.message);return}
      resultRows=data||[]
    }
    if(!isCurrent())return
    setMembers(memberRows||[])
    setPosts(nextPosts)
    const eligible=new Set((memberRows||[]).map(row=>row.user_id))
    const sharing=new Set((memberRows||[]).filter(row=>row.share_workouts).map(row=>row.user_id))
    setResults(resultRows.filter(row=>sharing.has(row.user_id)))
    setStatuses(statusResult.error?[]:(statusResult.data||[]).filter(row=>eligible.has(row.user_id)&&row.group_id===selectedId))
    setStatusAvailable(!statusResult.error)
    setLoadedGroup(selectedId)
    setError('')
  },[selectedId,userId])

  useEffect(()=>{
    ++groupRequestVersion.current
    ++recapRequestVersion.current
    if(!userId){setGroups([]);setSelectedId('');setMembers([]);setPosts([]);setResults([]);return}
    loadGroups()
  },[userId,loadGroups])
  useEffect(()=>{
    const refresh=()=>loadGroups()
    window.addEventListener('workset:groups-updated',refresh)
    window.addEventListener('online',refresh)
    return()=>{window.removeEventListener('workset:groups-updated',refresh);window.removeEventListener('online',refresh)}
  },[loadGroups])
  useEffect(()=>{
    ++recapRequestVersion.current
    if(!userId||!selectedId){setMembers([]);setPosts([]);setResults([]);return}
    setLoadedGroup('');setStatuses([]);setStatusAvailable(false)
    setMembers([]);setPosts([]);setResults([])
    setLoading(true)
    loadRecaps().finally(()=>{if(activeUserRef.current===userId&&activeGroupRef.current===selectedId)setLoading(false)})
    const interval=setInterval(()=>{if(document.visibilityState!=='hidden')loadRecaps()},12000)
    const onFocus=()=>{if(!document.hidden)loadRecaps()}
    window.addEventListener('focus',onFocus)
    window.addEventListener('online',onFocus)
    document.addEventListener('visibilitychange',onFocus)
    return()=>{++recapRequestVersion.current;clearInterval(interval);window.removeEventListener('focus',onFocus);window.removeEventListener('online',onFocus);document.removeEventListener('visibilitychange',onFocus)}
  },[userId,selectedId,loadRecaps])

  const execute=async(action,success,preferId='')=>{
    if(busy||!userId)return
    setBusy(true);setError('');setMessage('')
    try{
      const {data,error:actionError}=await action()
      if(actionError){setError(actionError.message);return}
      await loadGroups(preferId||(typeof data==='string'?data:''))
      setMessage(success)
      return data
    }catch(e){setError(e?.message||'Could not complete this action.')}
    finally{setBusy(false)}
  }

  const create=async()=>{
    if(!name.trim()||!program){setError('Choose a program and enter a group name.');return}
    const id=await execute(()=>supabase.rpc('create_program_group',{
      group_name:name.trim(),group_program:program,
      member_name:profile?.display_name||session.user.email?.split('@')[0]||'Member'
    }),'Group created. Share its private join code.')
    if(id){setName('');setForm('')}
  }
  const join=async()=>{
    const joinCode=code.trim().toUpperCase()
    if(!joinCode){setError('Enter the group join code.');return}
    const id=await execute(()=>supabase.rpc('join_program_group',{
      group_code:joinCode,
      member_name:profile?.display_name||session.user.email?.split('@')[0]||'Member'
    }),'Joined. Your future completed workouts for this program will appear in the private group.')
    if(id){setCode('');setForm('')}
  }
  const inviteFriend=async()=>{
    if(!selected||!friendToInvite||busy)return
    const id=await execute(()=>supabase.rpc('invite_workset_friend_to_group',{
      target_group:selected.id,friend_user_id:friendToInvite
    }),'In-app group invite sent.',selected.id)
    if(id){
      setFriendToInvite('')
      const emailStatus=await attemptWorksetInviteEmail('program_invite',id)
      setMessage(emailStatus)
    }
  }
  const messageGroup=()=>{
    if(!selected)return
    window.dispatchEvent(new CustomEvent('workset:open-messages',{
      detail:{programGroupId:selected.id}
    }))
  }

  const toggleSharing=async()=>{
    if(!selected||!me)return
    await execute(()=>supabase.rpc('set_program_group_sharing',{
      target_group:selected.id,enabled:!me.share_workouts
    }),me.share_workouts?'Sharing stopped. Your previously shared group results were removed.':'Sharing enabled for future completed workouts.',selected.id)
    await loadRecaps()
  }
  const toggleStatusSharing=async()=>{
    if(!selected||!me||busy||!statusAvailable||loadedGroup!==selectedId)return
    const groupId=selected.id
    const existing=statuses.some(row=>row.user_id===userId)
    setBusy(true);setError('');setMessage('')
    try{
      const response=existing?await supabase.from('program_group_member_status').delete().eq('group_id',groupId).eq('user_id',userId):
        await supabase.from('program_group_member_status').insert({group_id:groupId,user_id:userId,...(teamStatusSnapshot(userId,selected.program_name,tracks,planned)||blankTeamStatus())})
      if(activeUserRef.current!==userId||activeGroupRef.current!==groupId)return
      if(response.error){setError(response.error.message);return}
      setMessage(existing?'Your current program status is now private.':'Current program status sharing enabled for this team.')
      window.dispatchEvent(new Event('workset:team-sharing-updated'))
      await loadRecaps()
    }catch(e){setError(e?.message||'Could not update team sharing.')}
    finally{setBusy(false)}
  }
  const leave=async()=>{
    if(!selected||!await confirmWorkset('Leave this group and remove your shared results?',{title:'Leave program group?',confirmLabel:'Leave group',cancelLabel:'Stay'}))return
    await execute(()=>supabase.rpc('leave_program_group',{target_group:selected.id}),
      'You left the group.')
  }
  const deleteGroup=async()=>{
    if(!selected||!await confirmWorkset('Delete this group and its shared recaps for everyone?',{title:'Delete program group?',confirmLabel:'Delete group',cancelLabel:'Keep group'}))return
    await execute(()=>supabase.rpc('delete_program_group',{target_group:selected.id}),
      'Group deleted.')
  }
  const shareCode=async()=>{
    if(!selected)return
    const invitation='Join '+selected.name+' ('+selected.program_name+') in WorkSet Together → My Team. Group code: '+selected.join_code
    try{
      if(navigator.share)await navigator.share({title:selected.name,text:invitation})
      else if(navigator.clipboard){await navigator.clipboard.writeText(invitation);setMessage('Invitation copied.')}
      else setMessage(invitation)
    }catch(e){if(e?.name!=='AbortError')setMessage(invitation)}
  }

  const totals=postId=>results.filter(row=>row.post_id===postId)
  const sharingCount=members.filter(row=>row.share_workouts).length
  return <section className="simple-card program-groups">
    <div className="section-heading">
      <div><span className="card-label">TRAIN THE SAME PROGRAM</span><h3>Program groups</h3></div>
    </div>
    <p className="helper-text">Train the same program on your own schedule. See your teammates’ last shared workout and, when they opt in, their current week, day and next or started workout.</p>
    <p className="helper-text">Group sharing is visible only to group members. Current program status and completed workout summaries are separate private sharing choices. Community posts remain separate.</p>
    <div className="program-group-actions">
      <button type="button" className="secondary-action" onClick={()=>{setForm(form==='create'?'':'create');setError('')}}>+ Create group</button>
      <button type="button" className="secondary-action" onClick={()=>{setForm(form==='join'?'':'join');setError('')}}>Join by code</button>
    </div>
    {form==='create'&&<div className="program-group-form">
      <label>Group name<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} placeholder="December 5/3/1 Crew"/></label>
      <label>Program<select value={program} onChange={e=>setProgram(e.target.value)}>
        <option value="">Choose a program</option>
        {options.map(option=><option key={option} value={option}>{option}</option>)}
      </select></label>
      {!options.length&&<small>First choose or track a program under Plan.</small>}
      <p className="helper-text">Creating the group opts you in to sharing completed workout summaries with members only.</p>
      <button type="button" className="primary-action" onClick={create} disabled={busy||!program||!name.trim()}>Create private group</button>
    </div>}
    {form==='join'&&<div className="program-group-form">
      <label>Group code<input value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g,''))} maxLength={12} placeholder="12-character code"/></label>
      <p className="helper-text">Joining opts you in to sharing future completed summaries for this program with group members. You can turn sharing off at any time.</p>
      <button type="button" className="primary-action" onClick={join} disabled={busy||!code.trim()}>Join private group</button>
    </div>}
    {groupsLoading&&!groups.length&&<p className="helper-text" role="status">Loading your teams…</p>}
    {error&&<div className="status-message" role="alert"><p>{error}</p><button type="button" className="secondary-action" onClick={()=>{setError('');loadGroups();if(selectedId)loadRecaps()}}>Retry loading teams</button></div>}
    {message&&<p className="status-message" role="status">{message}</p>}
    {groups.length>0&&<>
      <label className="program-group-picker">My teams
        <select value={selectedId} onChange={e=>setSelectedId(e.target.value)}>
          {groups.map(group=><option key={group.id} value={group.id}>{group.name} · {group.program_name}</option>)}
        </select>
      </label>
      {selected&&<div className="program-group-current">
        <div className="program-group-code"><span>Private invite code</span><strong>{selected.join_code}</strong><button type="button" onClick={shareCode}>Share</button></div>
        <button type="button" className="program-group-message-button" onClick={messageGroup}>Message group</button>
        {selected.owner_user_id===userId&&loadedGroup===selectedId&&friends.length>0&&<div className="program-group-invite-row">
          <select value={friendToInvite} onChange={e=>setFriendToInvite(e.target.value)} aria-label="Choose friend to invite">
            <option value="">Invite a WorkSet friend</option>
            {friends.filter(friend=>!members.some(m=>m.user_id===friend.user_id)).map(friend=>
              <option key={friend.user_id} value={friend.user_id}>{friend.display_name}</option>)}
          </select>
          <button type="button" disabled={busy||!friendToInvite} onClick={inviteFriend}>Send invite</button>
        </div>}
        <section className="team-member-progress" aria-label="Team member progress">
          <div className="program-group-feed-head"><strong>Team progress ({members.length})</strong><button type="button" className="mini-action" disabled={loading} onClick={loadRecaps}>Refresh</button></div>
          {loading&&!members.length&&<p className="helper-text" role="status">Loading team progress…</p>}
          {members.map(member=>{
            const status=statuses.find(row=>row.user_id===member.user_id)
            const last=member.share_workouts?latestSharedTeamWorkout(member,posts,results):null
            return <article key={member.user_id} className="team-progress-member">
              <strong>{member.display_name}{member.user_id===userId?' (You)':''}</strong>
              {status?<div className="team-member-current">
                <span>{status.activity==='started'?'Last reported: workout started':status.activity==='complete'?'Program complete':status.activity==='next'?'Next workout':'No active program reported'}</span>
                {(status.week||status.day_number)&&<b>{[status.week&&'Week '+status.week,status.day_number&&'Day '+status.day_number].filter(Boolean).join(' · ')}</b>}
                {status.workout_title&&<strong>{status.workout_title}</strong>}
                {status.total_count>0&&<><small>{status.completed_count} of {status.total_count} workouts complete</small><progress value={status.completed_count} max={status.total_count}/></>}
                <small>Updated {new Date(status.updated_at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small>
              </div>:<small>Current program status not shared.</small>}
              {last&&<small>Last completed: Week {last.week} · {last.title} · {new Date(last.completed_at).toLocaleDateString([], {month:'short',day:'numeric'})}</small>}
              {!last&&<small>{member.share_workouts?'No shared completed workout yet.':'Completed workouts private.'}</small>}
            </article>
          })}
          <div className="program-group-privacy">
            <span><strong>Share my current program status</strong><small>Week, day, workout title and progress only. Team members only.</small></span>
            <button type="button" className="secondary-action" onClick={toggleStatusSharing} disabled={busy||!me||!statusAvailable||loadedGroup!==selectedId}>{statuses.some(row=>row.user_id===userId)?'Turn off status':'Share status'}</button>
          </div>
          {!statusAvailable&&!loading&&loadedGroup===selectedId&&<small>Current status sharing is unavailable. Shared workout recaps still work.</small>}
        </section>
        <div className="program-group-privacy">
          <span><strong>Share my completed workouts</strong><small>{me?.share_workouts?'On · Group members only':'Off · Previous group results removed'}</small></span>
          <button type="button" className="secondary-action" onClick={toggleSharing} disabled={busy||!me}>{me?.share_workouts?'Turn off':'Turn on'}</button>
        </div>
        <div className="program-group-feed-head"><strong>Group workout recaps</strong><button type="button" className="mini-action" disabled={loading} onClick={loadRecaps}>Refresh</button></div>
        {loading&&!posts.length&&<p className="helper-text">Loading group activity…</p>}
        {!loading&&!posts.length&&<p className="helper-text">No completed workouts shared yet. The first member to finish starts a group recap.</p>}
        <div className="program-group-feed">
          {posts.map(post=>{
            const finishers=totals(post.id)
            const complete=sharingCount>0&&finishers.length>=sharingCount
            return <article key={post.id} className="program-group-post">
              <div className="program-group-post-head"><strong>Week {post.week} · {post.title}</strong><small>{complete?'Everyone shared':'Awaiting results'}</small></div>
              <div className="program-group-progress"><span>{finishers.length} of {sharingCount} sharing members shared</span><div><i style={{width:((sharingCount?finishers.length/sharingCount:0)*100)+'%'}}/></div></div>
              <div className="program-group-finishers">{finishers
                .sort((a,b)=>String(a.completed_at).localeCompare(String(b.completed_at)))
                .map(row=><div key={row.user_id}><span>✓ {row.display_name}</span><small>{Number(row.total_volume||0).toLocaleString()} lb volume{Number(row.estimated_1rm)>0?' · e1RM '+Math.round(Number(row.estimated_1rm))+' lb':''} · {new Date(row.completed_at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small></div>)}
                {members.filter(member=>member.share_workouts&&!finishers.some(row=>row.user_id===member.user_id))
                  .map(member=><div key={member.user_id}><span>○ {member.display_name}</span><small>No shared result yet</small></div>)}
              </div>
            </article>
          })}
        </div>
        <button type="button" className="danger-lite program-group-leave" onClick={selected.owner_user_id===userId?deleteGroup:leave} disabled={busy}>{selected.owner_user_id===userId?'Delete group':'Leave group'}</button>
      </div>}
    </>}
  </section>
}
