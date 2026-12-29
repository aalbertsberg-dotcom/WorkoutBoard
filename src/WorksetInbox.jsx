import {socialDisplayName,socialNotification} from './publicIdentity.js'
import MemberProfileSheet from './MemberProfileSheet.jsx'
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {createVisiblePoll} from './visiblePoll.js'
import {readMessageDrafts,writeMessageDrafts,chatHasUnread,formatMessageTime} from './messagePresentation.js'

// Web-first inbox. The badge polls while the tab is open; browser alerts are
// optional and are never advertised as background push notifications.
export default function WorksetInbox(props){
  // Remount all account-owned UI state before painting another user's inbox.
  return <AccountInbox key={props.session?.user?.id||'signed-out'} {...props}/>
}

function AccountInbox({
  session,profile,setProfile,friends=[],notificationPeople=friends,onOpenTogether,onAcceptLive,
  initialView='notifications',initialChatId=null,initialProgramGroupId=null,openRequest=0,onNavigation
}){
  const userId=session?.user?.id
  const peopleRef=useRef(notificationPeople);peopleRef.current=notificationPeople
  const [view,setView]=useState('notifications')
  const [notifications,setNotifications]=useState([])
  const [chats,setChats]=useState([])
  const [chatsLoaded,setChatsLoaded]=useState(false)
  const [messagesLoaded,setMessagesLoaded]=useState(false)
  const [chatMembers,setChatMembers]=useState([])
  const [activeChat,setActiveChat]=useState('')
  const [memberMenu,setMemberMenu]=useState(null)
  const [messages,setMessages]=useState([])
  const [groupNames,setGroupNames]=useState({})
  const [drafts,setDrafts]=useState(()=>readMessageDrafts(userId))
  useEffect(()=>{writeMessageDrafts(userId,drafts)},[userId,drafts])
  const draft=drafts[activeChat]||''
  const setDraft=value=>setDrafts(current=>({...current,[activeChat]:value}))
  const [newChat,setNewChat]=useState('')
  const [groupTitle,setGroupTitle]=useState('')
  const [groupFriends,setGroupFriends]=useState([])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [status,setStatus]=useState('')
  const [emailEnabled,setEmailEnabled]=useState(profile?.workset_email_invites!==false)
  const initialized=useRef(false)
  const known=useRef(new Set())
  const activeChatRef=useRef('')
  const mounted=useRef(false)
  const notificationVersion=useRef(0)
  const chatsVersion=useRef(0)
  const messagesVersion=useRef(0)
  const selectionVersion=useRef(0)
  const sending=useRef(false)
  const composerRef=useRef(null)
  const messageInputRef=useRef(null)
  const panelRef=useRef(null)
  const messageListRef=useRef(null)
  const readingAnchor=useRef(null)
  const [sendStatus,setSendStatus]=useState('')
  useEffect(()=>setSendStatus(''),[activeChat])
  const viewRef=useRef(view)
  viewRef.current=view
  useLayoutEffect(()=>{
    mounted.current=true
    return ()=>{
      mounted.current=false
      ++notificationVersion.current; ++chatsVersion.current
      ++messagesVersion.current; ++selectionVersion.current
    }
  },[])
  const followLatest=useRef(true)
  const [awayFromLatest,setAwayFromLatest]=useState(false)
  const unread=notifications.filter(n=>!n.read_at).length
  const scrollLatest=useCallback(()=>{
    const container=messageListRef.current
    if(container){followLatest.current=true;container.scrollTop=container.scrollHeight;setAwayFromLatest(false)}
  },[])
  // Only the message list scrolls inside a conversation. Resizing the keyboard
  // keeps the composer in view without repeatedly moving the outer page.
  useLayoutEffect(()=>{
    if(view!=='messages'||!activeChat)return
    const panel=panelRef.current,list=messageListRef.current
    if(!panel||!list)return
    const viewport=window.visualViewport
    let frame=0
    const fit=()=>{
      const top=viewport?.offsetTop||0
      const bottom=top+(viewport?.height||window.innerHeight)
      const nav=document.querySelector('.app-level-mobile-nav')
      const navRect=nav?.getBoundingClientRect()
      const visibleBottom=navRect&&navRect.height>0&&getComputedStyle(nav).display!=='none'&&navRect.top>top?Math.min(bottom,navRect.top):bottom
      const focused=composerRef.current?.contains(document.activeElement)
      const keyboard=Boolean(focused&&viewport&&window.innerHeight-viewport.height>120)
      document.documentElement.classList.toggle('workset-chat-keyboard',keyboard)
      const usableBottom=keyboard?bottom:visibleBottom
      const available=usableBottom-Math.max(top,panel.getBoundingClientRect().top)-8
      // On a very short keyboard viewport, let the document move only when
      // necessary to make room for typing; never move it during message polling.
      const height=Math.max(220,Math.floor(available))
      panel.style.setProperty('--ws-chat-height',height+'px')
      if(focused&&composerRef.current.getBoundingClientRect().bottom>usableBottom+2){
        composerRef.current.scrollIntoView({block:'nearest',behavior:'instant'})
      }
      if(followLatest.current)scrollLatest()
    }
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(fit)}
    fit()
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(followLatest.current)scrollLatest()}):null
    observer?.observe(list)
    viewport?.addEventListener('resize',schedule)
    // Safari may shift offsetTop independently of height when focusing inputs.
    viewport?.addEventListener('scroll',schedule)
    panel.addEventListener('focusin',schedule)
    panel.addEventListener('focusout',schedule)
    window.addEventListener('resize',schedule)
    return()=>{cancelAnimationFrame(frame);observer?.disconnect();viewport?.removeEventListener('resize',schedule);viewport?.removeEventListener('scroll',schedule);panel.removeEventListener('focusin',schedule);panel.removeEventListener('focusout',schedule);window.removeEventListener('resize',schedule);panel.style.removeProperty('--ws-chat-height');document.documentElement.classList.remove('workset-chat-keyboard')}
  },[activeChat,view,scrollLatest])
  useLayoutEffect(()=>{
    const anchor=readingAnchor.current
    readingAnchor.current=null
    if(followLatest.current){scrollLatest();return}
    const list=messageListRef.current
    if(!anchor||anchor.chat!==activeChat||!list)return
    const row=Array.from(list.querySelectorAll('[data-message-id]')).find(el=>el.dataset.messageId===anchor.id)
    if(row)list.scrollTop+=row.getBoundingClientRect().top-list.getBoundingClientRect().top-anchor.offset
  },[activeChat,view,messages,scrollLatest])
  const trackMessageScroll=e=>{
    const el=e.currentTarget
    const nearBottom=el.scrollHeight-el.scrollTop-el.clientHeight<=48
    followLatest.current=nearBottom;setAwayFromLatest(!nearBottom)
  }
  useEffect(()=>setEmailEnabled(profile?.workset_email_invites!==false),[profile?.workset_email_invites])
  const ownName=socialDisplayName(profile?.display_name,'You')
  const friendName=id=>socialDisplayName(friends.find(f=>f.user_id===id)?.display_name)

  const loadNotifications=useCallback(async()=>{
    if(!userId||!mounted.current||navigator.onLine===false)return
    const version=++notificationVersion.current
    const {data,error:loadError}=await supabase.from('workset_notifications')
      .select('id,actor_user_id,kind,title,body,related_id,created_at,read_at,resolved_at')
      .eq('recipient_user_id',userId).order('created_at',{ascending:false}).limit(100)
    if(!mounted.current||version!==notificationVersion.current)return
    if(loadError){setNotifications([]);setError('Notifications: '+loadError.message);return}
    const rows=Array.isArray(data)?data.filter(row=>row&&typeof row.id==='string'):[]
    if(initialized.current && typeof Notification!=='undefined' &&
      Notification.permission==='granted' && document.visibilityState==='hidden'){
      const incoming=rows.filter(row=>!row.read_at&&!known.current.has(row.id))
      incoming.slice(0,2).forEach(row=>{try{new Notification(socialNotification(row,peopleRef.current).title,{body:socialNotification(row,peopleRef.current).body,tag:row.id})}catch{}})
    }
    known.current=new Set(rows.map(row=>row.id))
    initialized.current=true
    setNotifications(rows)
  },[userId])

  const loadChats=useCallback(async()=>{
    if(!userId||!mounted.current||navigator.onLine===false)return
    const version=++chatsVersion.current
    const {data:joined,error:joinError}=await supabase.from('workset_chat_members')
      .select('chat_id,last_read_at').eq('user_id',userId).limit(100)
    if(!mounted.current||version!==chatsVersion.current)return
    if(joinError){++messagesVersion.current;setChats([]);setChatMembers([]);setMessages([]);setGroupNames({});setChatsLoaded(false);setMessagesLoaded(false);setError('Messages: '+joinError.message);return}
    const ids=Array.isArray(joined)?joined.filter(row=>row&&typeof row.chat_id==='string').map(row=>row.chat_id):[]
    if(!ids.length){setChats([]);setChatMembers([]);setChatsLoaded(true);return}
    const [found,allMembers]=await Promise.all([
      supabase.from('workset_chats')
        .select('id,kind,title,created_by,program_group_id,updated_at').in('id',ids)
        .order('updated_at',{ascending:false}),
      supabase.from('workset_chat_members').select('chat_id,user_id,last_read_at').in('chat_id',ids)
    ])
    if(!mounted.current||version!==chatsVersion.current)return
    if(found.error||allMembers.error){++messagesVersion.current;setChats([]);setChatMembers([]);setMessages([]);setGroupNames({});setChatsLoaded(false);setMessagesLoaded(false);setError((found.error||allMembers.error).message);return}
    setChats(Array.isArray(found.data)?found.data.filter(row=>row&&typeof row.id==='string'):[])
    setChatMembers(Array.isArray(allMembers.data)?allMembers.data.filter(row=>row&&typeof row.chat_id==='string'):[])
    setChatsLoaded(true)
  },[userId])

  const loadMessages=useCallback(async(id)=>{
    if(!id||!userId||!mounted.current||navigator.onLine===false)return false
    const version=++messagesVersion.current
    const {data,error:loadError}=await supabase.from('workset_chat_messages')
      .select('id,chat_id,sender_user_id,body,created_at').eq('chat_id',id)
      .order('created_at',{ascending:false}).limit(100)
    if(!mounted.current||version!==messagesVersion.current||activeChatRef.current!==id)return false
    if(loadError){setMemberMenu(null);setMessages([]);setGroupNames({});setMessagesLoaded(false);setError('Messages: '+loadError.message);return false}
    const next=Array.isArray(data)?data.filter(row=>row&&row.chat_id===id&&typeof row.id==='string'&&typeof row.body==='string').slice().reverse():[]
    // Preserve the visible message, not merely scrollTop, when the bounded
    // latest-message window drops older rows while a conversation is open.
    const list=messageListRef.current
    readingAnchor.current=null
    if(!followLatest.current&&list){
      const top=list.getBoundingClientRect().top
      const retained=new Set(next.map(row=>row.id))
      // The first visible row can itself leave the bounded history window.
      // Anchor the first surviving row at or below the reading position instead.
      // When older rows disappear, the browser clamps an impossible offset to 0.
      const row=Array.from(list.querySelectorAll('[data-message-id]')).find(el=>retained.has(el.dataset.messageId)&&el.getBoundingClientRect().bottom>top)
      if(row)readingAnchor.current={chat:id,id:row.dataset.messageId,offset:row.getBoundingClientRect().top-top}
    }
    // Polls with identical content must not repaint or reset the reading position.
    setMessages(current=>current.length===next.length&&current.every((row,i)=>row.id===next[i].id&&row.body===next[i].body&&row.created_at===next[i].created_at&&row.sender_user_id===next[i].sender_user_id)?current:next)
    setMessagesLoaded(true)
    return true
  },[userId])

  useEffect(()=>{
    const changed=e=>{
      if(e.detail?.userId!==userId)return
      ++messagesVersion.current;++chatsVersion.current;++notificationVersion.current;++selectionVersion.current
      setMessages([]);setChats([]);setChatMembers([]);setNotifications([]);setGroupNames({})
      setMemberMenu(null);activeChatRef.current='';setActiveChat('');setMessagesLoaded(false);onNavigation?.('messages')
      void Promise.all([loadChats(),loadNotifications()])
    }
    window.addEventListener('workset:block-changed',changed)
    return()=>window.removeEventListener('workset:block-changed',changed)
  },[userId,loadChats,loadNotifications,onNavigation])

  useEffect(()=>{
    initialized.current=false; known.current=new Set()
    setNotifications([]);setChats([]);setActiveChat('');setMessages([])
    if(!userId)return
    loadNotifications()
    const interval=setInterval(()=>loadNotifications(),12000)
    const focus=()=>loadNotifications()
    window.addEventListener('focus',focus)
    return()=>{clearInterval(interval);window.removeEventListener('focus',focus)}
  },[userId,loadNotifications])

  // Do not display social data from a previous authorization snapshot after
  // disconnect/reconnect. Drafts are local and deliberately not cleared.
  useEffect(()=>{
    if(!userId)return
    const invalidate=()=>{
      ++notificationVersion.current;++chatsVersion.current;++messagesVersion.current;++selectionVersion.current
      setMemberMenu(null);setNotifications([]);setChats([]);setChatMembers([]);setMessages([]);setGroupNames({})
      setChatsLoaded(false);setMessagesLoaded(false)
    }
    const offline=()=>{invalidate();setError('Offline: reconnect to confirm social content.')}
    const online=()=>{
      invalidate()
      setError('')
      void loadNotifications()
      if(viewRef.current==='messages'){
        const id=activeChatRef.current
        void loadChats()
        if(id)void loadMessages(id)
      }
    }
    window.addEventListener('offline',offline)
    window.addEventListener('online',online)
    if(navigator.onLine===false)offline()
    return()=>{window.removeEventListener('offline',offline);window.removeEventListener('online',online)}
  },[userId,loadNotifications,loadChats,loadMessages])

  useEffect(()=>{
    if(!userId||view!=='messages')return
    // Explicit chat selection/read confirmation still run immediately. Only
    // automatic refreshes are serialized and suspended offline/in background.
    return createVisiblePoll(async()=>{
      const id=activeChatRef.current
      await Promise.all([loadChats(),id?loadMessages(id):Promise.resolve()])
    },{intervalMs:10000})
  },[userId,view,loadNotifications,loadChats,loadMessages])

  // Refresh the header only after the server confirms a read action.
  const notifyReadConfirmed=()=>window.dispatchEvent(new CustomEvent('workset:notifications-updated',{detail:{userId}}))
  const markRead=async id=>{
    const {error:saveError}=await supabase.rpc('mark_workset_notifications_read',{target_ids:id?[id]:null})
    if(!mounted.current)return
    if(saveError)setError(saveError.message)
    else {notifyReadConfirmed();await loadNotifications()}
  }

  const selectChat=async id=>{
    if(!id||!mounted.current)return
    const selection=++selectionVersion.current
    const current=()=>mounted.current&&selectionVersion.current===selection&&activeChatRef.current===id
    activeChatRef.current=id
    setMemberMenu(null)
    readingAnchor.current=null
    followLatest.current=true;setAwayFromLatest(false)
    onNavigation?.('messages',id)
    setMessagesLoaded(false)
    setActiveChat(id);setMessages([]);setGroupNames({});setNewChat('');setView('messages')
    const loaded=await loadMessages(id)
    if(!current())return
    if(loaded&&document.visibilityState!=='hidden'){
      const {error:readError}=await supabase.rpc('mark_workset_chat_read',{target_chat:id})
      if(!current())return
      if(readError)setError(readError.message)
      else {notifyReadConfirmed();await loadNotifications()}
    }
    if(!current())return
    const {data:chat}=await supabase.from('workset_chats')
      .select('program_group_id').eq('id',id).maybeSingle()
    if(!current())return
    if(chat?.program_group_id){
      const {data}=await supabase.from('program_group_members')
        .select('user_id,display_name').eq('group_id',chat.program_group_id)
      if(current())setGroupNames(Object.fromEntries((data||[]).map(row=>[row.user_id,row.display_name])))
    }
  }

  // Unread messages received while a thread is visibly open should clear
  // only after a successful load, never just because the notification arrived.
  useEffect(()=>{
    if(view!=='messages'||!activeChat||document.visibilityState==='hidden')return
    const pending=notifications.some(row=>row.kind==='message'&&row.related_id===activeChat&&!row.read_at)
    if(!pending)return
    let cancelled=false
    const id=activeChat
    const selection=selectionVersion.current
    const current=()=>!cancelled&&mounted.current&&selectionVersion.current===selection&&activeChatRef.current===id&&viewRef.current==='messages'&&document.visibilityState!=='hidden'
    ;(async()=>{
      if(!await loadMessages(id)||!current())return
      const {error:readError}=await supabase.rpc('mark_workset_chat_read',{target_chat:id})
      if(!current())return
      if(readError)setError(readError.message)
      else {notifyReadConfirmed();await loadNotifications()}
    })()
    return()=>{cancelled=true}
  },[view,activeChat,notifications,loadMessages,loadNotifications])

  const openFromNotification=async row=>{
    setError('');setStatus('')
    if(row.kind==='message'||row.kind==='chat_added'){
      setView('messages')
      await loadChats()
      await selectChat(row.related_id)
    }else{
      await markRead(row.id)
      if(!mounted.current)return
      onOpenTogether?.(row.kind==='program_invite'?'community':'live')
    }
  }

  const respond=async(row,response)=>{
    if(busy)return
    setBusy(true);setError('')
    try{
      let request
      if(row.kind==='friend_request')request=supabase.rpc('respond_workset_friend_request',
        {target_friendship:row.related_id,response})
      else if(row.kind==='live_invite')request=supabase.rpc('respond_to_together_invite',
        {target_invite:row.related_id,response})
      else request=supabase.rpc('respond_workset_program_group_invite',
        {target_invite:row.related_id,response})
      const {data,error:actionError}=await request
      if(!mounted.current)return
      if(actionError){setError(actionError.message);return}
      await markRead(row.id)
      if(!mounted.current)return
      if(response==='accepted'){
        if(row.kind==='live_invite')await onAcceptLive?.(data?.[0]?.session_id)
        else {
          onOpenTogether?.(row.kind==='program_invite'?'community':'live')
          if(row.kind==='program_invite')window.dispatchEvent(new Event('workset:groups-updated'))
        }
      }else setStatus('Invitation dismissed.')
    }catch(e){setError(e?.message||'Could not respond.')}
    finally{setBusy(false)}
  }

  const startDirect=async friend=>{
    if(busy)return
    setBusy(true);setError('')
    const {data,error:chatError}=await supabase.rpc('start_workset_direct_chat',{friend_user_id:friend.user_id})
    if(!mounted.current)return
    setBusy(false)
    if(chatError){setError(chatError.message);return}
    await loadChats()
    await selectChat(data)
  }

  const startGroup=async()=>{
    if(busy||groupFriends.length<2||!groupTitle.trim())return
    setBusy(true);setError('')
    const {data,error:chatError}=await supabase.rpc('start_workset_group_chat',{
      group_title:groupTitle.trim(),friend_ids:groupFriends
    })
    if(!mounted.current)return
    setBusy(false)
    if(chatError){setError(chatError.message);return}
    setGroupTitle('');setGroupFriends([])
    await loadChats();await selectChat(data)
  }

  const send=async event=>{
    event?.preventDefault()
    if(sending.current||busy||!activeChat||!draft.trim())return
    if(navigator.onLine===false){setSendStatus('Offline — your draft is saved. Reconnect to send.');return}
    messageInputRef.current?.focus({preventScroll:true})
    setStatus('');setSendStatus('Sending…')
    const id=activeChat
    const original=draft
    sending.current=true
    setBusy(true);setError('')
    try{
      const {error:sendError}=await supabase.rpc('send_workset_message',{
        target_chat:id,message_body:original.trim()
      })
      if(!mounted.current)return
      if(sendError){if(activeChatRef.current===id)setSendStatus(sendError.code==='22023'?'This message cannot be shared. Please revise it. Your draft is saved.':sendError.code==='42501'?'Message not sent. Check posting status or contact support. Your draft is saved.':'Message not confirmed. Your draft is saved. Check the conversation before retrying.');return}
      // Preserve edits made while the message was in flight and drafts in
      // other conversations. A delayed send must never clear another draft.
      setDrafts(current=>current[id]===original?({...current,[id]:''}):current)
      if(activeChatRef.current===id){followLatest.current=true;setAwayFromLatest(false);setSendStatus('Sent')}
      await Promise.all([activeChatRef.current===id?loadMessages(id):null,loadChats()])
    }catch(e){if(mounted.current&&activeChatRef.current===id)setSendStatus('Message not confirmed. Your draft is saved. Check the conversation before retrying.')}
    finally{sending.current=false;if(mounted.current)setBusy(false)}
  }

  const enableAlerts=async()=>{
    if(typeof Notification==='undefined'){setStatus('Browser alerts are unavailable here.');return}
    try{
      const permission=await Notification.requestPermission()
      setStatus(permission==='granted'?'Browser alerts enabled while WorkSet is open.':'Browser alerts were not enabled.')
    }catch{setStatus('Browser alerts are unavailable here. Messages remain available in WorkSet.')}
  }
  const changeEmail=async()=>{
    if(!userId)return
    const next=!emailEnabled
    const {error:saveError}=await supabase.from('profiles')
      .update({workset_email_invites:next}).eq('id',userId)
    if(!mounted.current)return
    if(saveError){setError(saveError.message);return}
    setEmailEnabled(next)
    setProfile?.(current=>({...current,workset_email_invites:next}))
    setStatus(next?'Email invitations enabled, when mail delivery is configured.':'Email invitations disabled.')
  }

  // The bell and program-group buttons navigate here; this page is the only
  // full inbox. Do not render it as a header overlay.
  useEffect(()=>{
    if(!userId)return
    let cancelled=false
    setError('')
    if(initialView!=='messages'){setView('notifications');return}
    setView('messages')
    const openRequested=async()=>{
      if(initialProgramGroupId){
        setBusy(true)
        const {data,error:rpcError}=await supabase.rpc('start_workset_program_chat',{
          target_group:initialProgramGroupId
        })
        if(cancelled)return
        setBusy(false)
        if(rpcError){setError(rpcError.message);return}
        await loadChats()
        if(!cancelled)await selectChat(data)
      }else if(initialChatId){
        await loadChats()
        if(!cancelled)await selectChat(initialChatId)
      }else await loadChats()
    }
    openRequested()
    return()=>{cancelled=true}
  // openRequest is a monotonically increasing navigation token from App.
  },[openRequest,userId])


  const current=chats.find(c=>c.id===activeChat)
  const chatLabel=chat=>{
    if(!chat)return 'Messages'
    if(chat.kind!=='direct')return chat.title
    const other=chatMembers.find(m=>m.chat_id===chat.id&&m.user_id!==userId)
    return friendName(other?.user_id)
  }
  const displaySender=id=>id===userId?ownName:(groupNames[id]||friendName(id))
  const directPeer=current?.kind==='direct'?chatMembers.find(m=>m.chat_id===activeChat&&m.user_id!==userId)?.user_id:null
  const menuPeer=memberMenu?.peerId?friends.find(f=>f.user_id===memberMenu.peerId)||{user_id:memberMenu.peerId,display_name:displaySender(memberMenu.peerId)}:null
  const formatTime=value=>{
    return formatMessageTime(value)
  }

  return <section className="ws-inbox-page" aria-label="WorkSet inbox">
    <div ref={panelRef} className={'ws-inbox-panel ws-inbox-inline'+(view==='messages'&&activeChat?' ws-inbox-conversation':'')}>
      <div className="ws-inbox-top"><strong>Inbox &amp; messages</strong></div>
      <div className="ws-inbox-tabs">
        <button type="button" className={view==='notifications'?'selected':''} onClick={()=>{setView('notifications');onNavigation?.('notifications')}}>Notifications{unread>0?' ('+unread+')':''}</button>
        <button type="button" className={view==='messages'?'selected':''} onClick={()=>{setView('messages');onNavigation?.('messages',activeChatRef.current||null);loadChats()}}>Messages</button>
      </div>
      {error&&<div className="ws-inbox-error" role="alert"><p>Could not complete the request. Your saved messages and unsent drafts are unchanged.</p><button type="button" className="ws-chat-retry" onClick={()=>{setError('');loadNotifications();if(view==='messages'){loadChats();if(activeChatRef.current)loadMessages(activeChatRef.current)}}}>Retry loading</button></div>}
      {status&&<p className="ws-inbox-status" role="status">{status}</p>}
      {view==='notifications'?<>
        <div className="ws-inbox-toolbar">
          <small>{unread?unread+' unread':'All caught up'}</small>
          {unread>0&&<button type="button" onClick={()=>markRead(null)}>Mark all read</button>}
        </div>
        <div className="ws-inbox-scroll">
          {!notifications.length&&<p className="ws-inbox-empty">No notifications yet.</p>}
          {notifications.map(row=><article className={'ws-notification '+(!row.read_at?'unread':'')} key={row.id}>
            <button type="button" className="ws-notification-content" onClick={()=>openFromNotification(row)}>
              <strong>{socialNotification(row,notificationPeople).title}</strong><span>{socialNotification(row,notificationPeople).body}</span><small>{formatTime(row.created_at)}</small>
            </button>
            {!row.resolved_at&&(row.kind==='friend_request'||row.kind==='live_invite'||row.kind==='program_invite')&&
              <div className="ws-notification-actions">
                <button type="button" disabled={busy} onClick={()=>respond(row,'accepted')}>{row.kind==='program_invite'?'Accept & share':'Accept'}</button>
                <button type="button" disabled={busy} onClick={()=>respond(row,'declined')}>Decline</button>
              </div>}
            {!row.read_at&&<button type="button" className="ws-mark-read" onClick={()=>markRead(row.id)}>Mark read</button>}
          </article>)}
        </div>
        <div className="ws-inbox-settings">
          <button type="button" onClick={enableAlerts}>Enable browser alerts</button>
          <label><input type="checkbox" checked={emailEnabled} onChange={changeEmail}/> Email invitations</label>
          <small>Browser alerts work while WorkSet is open. Emails require a configured sender.</small>
        </div>
      </>:<>
        {activeChat?<div className="ws-chat-thread">
          <div className="ws-chat-thread-head"><button type="button" onClick={()=>{++selectionVersion.current;++messagesVersion.current;activeChatRef.current='';onNavigation?.('messages');setActiveChat('');setMessages([]);setMessagesLoaded(false);setGroupNames({})}}>←</button><strong>{chatLabel(current)}</strong>{directPeer&&<button type="button" className="member-menu-trigger" aria-label="More member actions" onClick={()=>setMemberMenu({peerId:directPeer})}>⋮</button>}</div>
          <div className="ws-chat-reading-area">
          <div ref={messageListRef} className="ws-chat-messages" aria-live="polite" aria-label="Conversation messages" tabIndex={0} onScroll={trackMessageScroll}>
            {!messages.length&&<p className="ws-inbox-empty" role="status">{messagesLoaded?'Start the conversation.':error?'Messages could not load.':'Loading messages…'}</p>}
            {messages.map(m=><div className={'ws-chat-bubble '+(m.sender_user_id===userId?'mine':'theirs')} key={m.id} data-message-id={m.id}>
              <div className="ws-message-meta"><small>{displaySender(m.sender_user_id)} · {formatTime(m.created_at)}</small>{m.sender_user_id!==userId&&<button type="button" className="member-menu-trigger ws-message-menu" aria-label="Message actions" onClick={()=>setMemberMenu({peerId:m.sender_user_id,messageId:m.id})}>⋮</button>}</div>
              <div>{m.body}</div>
            </div>)}
          </div>
          {awayFromLatest&&<button type="button" className="ws-chat-latest" onClick={scrollLatest}>↓ Latest messages</button>}
          </div>
          {sendStatus&&<p className="ws-chat-send-status" role="status">{sendStatus}</p>}
          <form ref={composerRef} className="ws-chat-composer" onSubmit={send}>
            <textarea ref={messageInputRef} aria-label="Write a message" value={draft} onChange={e=>{setDraft(e.target.value);if(!sending.current)setSendStatus('')}} maxLength={2000} rows={2} placeholder="Write a message…"/>
            <button type="submit" onPointerDown={e=>{if(document.activeElement===messageInputRef.current)e.preventDefault()}} onMouseDown={e=>{if(document.activeElement===messageInputRef.current)e.preventDefault()}} disabled={busy||!draft.trim()}>Send</button>
          </form>
        </div>:<div className="ws-inbox-scroll">
          <div className="ws-inbox-toolbar"><strong>Conversations</strong><button type="button" onClick={()=>setNewChat(v=>v?'':'choose')}>+ New</button></div>
          {newChat&&<div className="ws-chat-create">
            <strong>New conversation</strong>
            <p className="helper-text">Message an accepted friend or create a group with 2–20 friends.</p>
            <div className="ws-chat-friend-list">
              {friends.map(friend=><div key={friend.user_id}>
                <button type="button" onClick={()=>startDirect(friend)} disabled={busy}>Message {friend.display_name}</button>
                <label><input type="checkbox" checked={groupFriends.includes(friend.user_id)}
                  onChange={e=>setGroupFriends(ids=>e.target.checked?[...ids,friend.user_id]:ids.filter(id=>id!==friend.user_id))}/> Group</label>
              </div>)}
            </div>
            {!friends.length&&<small>Add a friend from Together → Live first.</small>}
            <input value={groupTitle} onChange={e=>setGroupTitle(e.target.value)} maxLength={80} placeholder="Group conversation name"/>
            <button type="button" onClick={startGroup} disabled={busy||groupFriends.length<2||groupTitle.trim().length<2}>Create group chat ({groupFriends.length})</button>
          </div>}
          {!chats.length&&<p className="ws-inbox-empty" role="status">{chatsLoaded?'No conversations yet. Start with a friend or a program group.':error?'Conversations could not load.':'Loading conversations…'}</p>}
          {chats.map(chat=><button type="button" className="ws-chat-list-row" key={chat.id} onClick={()=>selectChat(chat.id)}>
            <strong>{chatLabel(chat)} {chatHasUnread(notifications,chat.id)&&<small className="ws-chat-unread">Unread</small>}</strong><span>{chat.kind==='direct'?'Private message':chat.kind==='program'?'Program group':'Group chat'}</span>
            <small>{formatTime(chat.updated_at)}</small>
          </button>)}
        </div>}
      </>}
    </div>
    {menuPeer&&activeChat&&<MemberProfileSheet key={userId+':'+menuPeer.user_id+':'+(memberMenu.messageId||'profile')} userId={userId} peer={menuPeer} isFriend={friends.some(f=>f.user_id===menuPeer.user_id)} chatId={directPeer===menuPeer.user_id?activeChat:null} messageId={memberMenu.messageId} onClose={()=>setMemberMenu(null)} onMessage={id=>{setMemberMenu(null);if(id!==activeChatRef.current)void selectChat(id)}}/>}
  </section>
}
