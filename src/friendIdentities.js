import {publicDisplayName,publicHandle,socialDisplayName} from './publicIdentity.js'

// Only request identities for the already authorized relationship rows.
// Missing RPC is expected until the separately approved DB change is applied.
export async function readFriendIdentities(client,rows){
 const ids=[...new Set(rows.filter(r=>['pending','accepted'].includes(r.status)).map(r=>r.id).filter(Boolean))]
 if(!ids.length)return null
 const identities=new Map()
 try{
  for(let start=0;start<ids.length;start+=100){
   const {data,error}=await client.rpc('workset_friend_identities',{p_friendships:ids.slice(start,start+100)})
   if(error||!Array.isArray(data))return null
   for(const row of data)if(row?.friendship_id&&row?.user_id)identities.set(row.friendship_id,row)
  }
  return identities
 }catch{return null}
}
export function friendIdentity(row,owner,identities){
 const mine=row.requester_user_id===owner
 const peer=mine?row.addressee_user_id:row.requester_user_id
 const prior=mine?row.addressee_display_name:row.requester_display_name
 if(!identities)return {display_name:socialDisplayName(prior),username:null,identityCurrent:false}
 const identity=identities.get(row.id)
 if(identity?.user_id!==peer)return {display_name:'WorkSet member',username:null,identityCurrent:true}
 const handle=publicHandle(identity.username)
 return {display_name:publicDisplayName(identity.display_name)||handle||'WorkSet member',username:handle?identity.username:null,identityCurrent:true}
}
