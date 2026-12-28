// Pure transport orchestration shared by the Edge handler and synthetic tests.
// No fallback table reads, no client-selected actor or email address.
const esc=str=>String(str).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const allowed=new Set(['not_found','opted_out','already_sent','expired','already_processing','unavailable'])
const result=(status,http=200)=>({status,http})
export async function processInviteEmail({rpc,send,actor,kind,relatedId,from,page,report=()=>{}}){
 if(!uuid.test(actor)||!uuid.test(relatedId)||!['friend_request','live_invite','program_invite'].includes(kind))return result('invalid_request',400)
 let claim
 try{
  const {data,error}=await rpc('workset_invite_email_claim',{p_actor:actor,p_kind:kind,p_related:relatedId})
  if(error)throw Error('claim')
  claim=data
 }catch{report('claim_failed');return result('unavailable',503)}
 if(claim?.status!=='claimed'){
  if(!allowed.has(claim?.status)){report('claim_invalid');return result('unavailable',503)}
  return result(claim.status,claim.status==='not_found'?404:claim.status==='expired'?400:claim.status==='unavailable'?503:200)
 }
 if(!uuid.test(claim.id)||typeof claim.claimToken!=='string'||!claim.claimToken||
    typeof claim.email!=='string'||!claim.email||typeof claim.title!=='string'||typeof claim.body!=='string'){
  report('claim_invalid');return result('unavailable',503)
 }
 // Keep the lease on any ambiguous transport failure. The same notification
 // ID remains the provider key even on renewed claims or a reissued invite.
 // Resend deduplicates within 24h; DB eligibility limits sends to 15 minutes.
 // Changed payloads under the same provider key fail closed.
 const payload={from,to:[claim.email],subject:'WorkSet: '+claim.title,html:
  '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;"><h2>WorkSet</h2><p>'+esc(claim.body)+'</p>'+
  '<p><a style="display:inline-block;background:#135c4b;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none" href="'+esc(page)+'">Open WorkSet</a></p>'+
  '<p style="color:#667;font-size:12px">Invitation alerts can be disabled in your WorkSet inbox.</p></div>'}
 try{
  if(await send(payload,'workset-invite/'+claim.id)!==true)throw Error('provider')
 }catch{report('provider_unconfirmed');return result('unavailable',503)}
 try{
  const {data,error}=await rpc('workset_invite_email_finish',{p_actor:actor,p_id:claim.id,p_claim:claim.claimToken})
  if(error||data!==true)throw Error('finish')
 }catch{
  // Provider acceptance is not proof of recorded delivery status. Never
  // release the lease or report sent after an ambiguous finalization.
  report('delivery_status_unconfirmed');return result('delivery_unconfirmed',503)
 }
 return result('sent')
}
