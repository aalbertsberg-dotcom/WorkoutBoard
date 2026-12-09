// Server-only completion delivery. No live provider credentials or scheduler.
// SQL claim/finish enforce leases, retry window and recipient retention.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function processDeletionNotice(deps){
 if(await deps.assertReady()!==true)throw Error('Deletion notice worker disabled')
 const job=await deps.claim()
 if(job===null)return {status:'idle'}
 if(!UUID.test(job?.noticeId||'')||!UUID.test(job?.leaseToken||''))throw Error('Invalid notice claim')
 const scope={noticeId:job.noticeId,leaseToken:job.leaseToken}
 let outcome='retry'
 try{
  if(typeof job.recipientEmail!=='string'||job.recipientEmail.length>320||!/^\S+@\S+\.\S+$/.test(job.recipientEmail)||/[\r\n]/.test(job.recipientEmail)){
   outcome='undelivered'
  }else{
   const accepted=await deps.send({to:job.recipientEmail,idempotencyKey:'workset-account-deleted/'+job.noticeId})
   if(accepted===true)outcome='sent'
  }
 }catch{}
 // 'sent' is provider acceptance, not a delivery/read receipt.
 try{
  if(await deps.finish({...scope,outcome})!==true)return {status:'retry'}
  return {status:outcome}
 }catch{return {status:'retry'}}
}
export function createResendDeletionSender({apiKey,from,fetchImpl=fetch}){
 if(typeof apiKey!=='string'||!apiKey||typeof from!=='string'||!from)throw Error('Notification provider not configured')
 return async({to,idempotencyKey})=>{
  const response=await fetchImpl('https://api.resend.com/emails',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
   headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},
   body:JSON.stringify({from,to:[to],subject:'Your WorkSet account has been deleted',text:'Your WorkSet account deletion has been completed. This is a transactional confirmation. Copies you previously downloaded remain under your control.'})
  })
  if(!response.ok)return false
  const value=await response.json()
  return typeof value?.id==='string'&&value.id.length>0
 }
}
