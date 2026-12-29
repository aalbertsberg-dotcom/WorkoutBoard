import {publicDisplayName,publicHandle,secondaryPublicHandle} from './publicIdentity.js'
export const communityMemberLabel=(item,member)=>{
 // New server response is authoritative, including an explicit null. Old
 // server responses can only use the already-consented post snapshot.
 const name=Object.hasOwn(member||{},'display_name')?publicDisplayName(member.display_name):publicDisplayName(item?.display_name)
 return name||publicHandle(member?.username)||'Username not set'
}
export const communityMemberHandle=(item,member)=>secondaryPublicHandle(communityMemberLabel(item,member),member?.username)
export const communityRelationshipActions=status=>({
 none:{primary:['send'],menu:['report','reportUser','block']},
 outgoing:{primary:['pending','cancel'],menu:['report','reportUser','block']},
 incoming:{primary:['accept','decline'],menu:['reportUser','block']},
 accepted:{primary:['friends'],menu:['remove','report','reportUser','block']},
 declined:{primary:[],menu:['report','reportUser','block']},
 unavailable:{primary:[],menu:['report','reportUser','block']},
 self:{primary:[],menu:[]}
}[status]||{primary:[],menu:[]})
export function joinCommunityMembers(posts,members){
 const byPost=new Map((Array.isArray(members)?members:[]).filter(x=>x?.post_id&&x?.user_id).map(x=>[x.post_id,x]))
 return (posts||[]).flatMap(post=>{
  const member=byPost.get(post.id)
  // Visibility can change between the two reads. Do not keep a post whose
  // author identity was not confirmed by the second RLS-protected request.
  return member?.user_id===post.user_id?[{...post,member}]:[]
 })
}
export const communityActionMessage=(action,result,label)=>{
 if(result?.status==='rate_limited')return 'Too many requests. Try again in a minute.'
 if(result?.status==='unavailable'||!result?.status)return 'Member unavailable. Refresh Community and try again.'
 if(action==='send'&&result.status==='outgoing')return 'Request sent to '+label+'.'
 if(action==='cancel'&&result.status==='none')return 'Request canceled.'
 if(action==='accept'&&result.status==='accepted')return 'Friend request accepted.'
 if(action==='decline'&&result.status==='declined')return 'Friend request declined.'
 if(action==='remove'&&result.status==='none')return 'Friend removed.'
 return 'Relationship refreshed.'
}
