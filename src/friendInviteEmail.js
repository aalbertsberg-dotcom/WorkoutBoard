import {readFriendIdentities} from './friendIdentities.js'
import {validFriendUsername} from './usernameFriends.js'

const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
const unconfirmed='Invitation email could not be confirmed.'

// The existing RPCs return relationship state, not the friendship UUID.
// Resolve only the authenticated sender's pending row using existing RLS.
// Never send based on a display label alone or read recipient email addresses.
export async function sendPendingFriendEmail({client,owner,result,username,peer,action,isCurrent,deliver}){
 if(action!=='send'||result?.status!=='outgoing'||!uuid(owner)||!isCurrent())return null
 const byUsername=typeof username==='string'&&peer===undefined
 if(byUsername?(!validFriendUsername(username)||result.username!==username):(!uuid(peer)||peer===owner||result.user_id!==peer))return unconfirmed
 try{
  let query=client.from('workset_friendships').select('id,requester_user_id,addressee_user_id,status,addressee_display_name').eq('requester_user_id',owner).eq('status','pending')
  query=byUsername?query.eq('addressee_display_name','@'+username):query.eq('addressee_user_id',peer)
  const {data,error}=await query.limit(2)
  if(!isCurrent())return null
  if(error||!Array.isArray(data)||data.length!==1)return unconfirmed
  const row=data[0]
  if(!uuid(row.id)||row.requester_user_id!==owner||row.status!=='pending'||!uuid(row.addressee_user_id)||row.addressee_user_id===owner)return unconfirmed
  if(byUsername){
   if(row.addressee_display_name!=='@'+username)return unconfirmed
   const identities=await readFriendIdentities(client,[row])
   if(!isCurrent())return null
   const identity=identities?.get(row.id)
   if(identity?.username!==username||identity.user_id!==row.addressee_user_id)return unconfirmed
  }else if(row.addressee_user_id!==peer)return unconfirmed
  if(!isCurrent())return null
  return await deliver('friend_request',row.id)
 }catch{return isCurrent()?unconfirmed:null}
}
