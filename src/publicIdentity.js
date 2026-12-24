import {validFriendUsername} from './usernameFriends.js'

// The generated registry handle remains a real, exact lookup key. It is not
// a useful public display name and must never be silently replaced in storage.
export const isGeneratedHandle=value=>/^@?member-[0-9a-f]{16}$/i.test(String(value||'').trim())
export function publicDisplayName(value){
 const name=String(value||'').trim()
 if(!name||name.length>80||/[\x00-\x1f\x7f]/.test(name)||name.includes('@')||isGeneratedHandle(name)||/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(name)||/^(member|workset member|community member|unnamed user|you)$/i.test(name))return ''
 return name
}
export const publicHandle=value=>validFriendUsername(value)&&!isGeneratedHandle(value)?'@'+value:''
export function publicIdentityLabel(name,username,{fallback='WorkSet member'}={}){
 return publicDisplayName(name)||publicHandle(username)||fallback
}
export const profilePublicName=profile=>publicDisplayName(profile?.community_display_name)||publicDisplayName(profile?.display_name)
// Keep chosen exact handles separate from display labels; never derive from emails.
export const secondaryPublicHandle=(name,username)=>{const handle=publicHandle(username);return handle&&handle!==name?handle:''}
export const socialDisplayName=(name,fallback='WorkSet member')=>publicDisplayName(name)||(String(name||'').trim().startsWith('@')?publicHandle(String(name).trim().slice(1)):'')||fallback

// Only structured social notifications are identity labels. Do not rewrite
// arbitrary messages or stored history, or infer a peer from message text.
export function socialNotification(row,people=[]){
 if(!['friend_request','friend_accepted','friend_request_accepted','live_invite','program_invite'].includes(row?.kind))return row
 const peer=people.find(p=>p.user_id===row.actor_user_id)
 const name=publicDisplayName(peer?.display_name)||(peer?.identityCurrent?publicHandle(peer.username):'')
 const unsafe=value=>/@?member-[0-9a-f]{16}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(String(value||''))
 if(!peer?.identityCurrent&&!unsafe(row.title)&&!unsafe(row.body))return row
 const actor=name||'A WorkSet member'
 const body={friend_request:actor+' sent you a friend request.',friend_accepted:actor+' accepted your friend request.',friend_request_accepted:actor+' accepted your friend request.',live_invite:actor+' invited you to train together.',program_invite:actor+' invited you to a program group.'}[row.kind]
 const titles={friend_request:'Friend request',friend_accepted:'Friend request accepted',friend_request_accepted:'Friend request accepted',live_invite:'Live workout invitation',program_invite:'Program invitation'}
 return {...row,title:peer?.identityCurrent||unsafe(row.title)?titles[row.kind]:row.title,body}
}
