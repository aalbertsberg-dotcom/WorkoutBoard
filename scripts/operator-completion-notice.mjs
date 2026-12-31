// Local operator-only synthetic notice; no database, no deletion, no scheduler.
import {pathToFileURL} from 'node:url'
import {createResendDeletionSender,processDeletionNotice} from '../supabase/functions/_shared/accountDeletionNotice.mjs'

const recipient='workset@aalbertsberg.us'
const sender='WorkSet <workset@aalbertsberg.us>'
const noticeId='19700000-0000-4000-8000-202612300001'
const leaseToken='19700000-0000-4000-8000-202612300002'
const prefix='[WORKSET TEST - NO ACCOUNT DELETED] '
export async function runOperatorCompletionNotice({apiKey,fetchImpl=fetch}={}){
 if(!apiKey)throw Error('Set RESEND_API_KEY in the local process only.')
 let claimed=false,finished=false,providerId=null,httpStatus=null
 const send=createResendDeletionSender({apiKey,from:sender,fetchImpl:async(url,options)=>{
  // Exercise the real adapter while guaranteeing that this mail is clearly synthetic.
  const body=JSON.parse(options.body)
  if(url!=='https://api.resend.com/emails'||options.method!=='POST'||options.redirect!=='error'||body.from!==sender||body.to?.length!==1||body.to[0]!==recipient||options.headers['Idempotency-Key']!=='workset-account-deleted/'+noticeId)throw Error('Unexpected synthetic notice target')
  const response=await fetchImpl(url,{...options,body:JSON.stringify({...body,subject:prefix+body.subject,text:'Synthetic WorkSet release acceptance test. No account was deleted. This is not a deletion confirmation.\n\nSample notification wording:\n'+body.text})})
  httpStatus=response.status
  if(response.ok){
   const value=await response.clone().json()
   providerId=typeof value?.id==='string'?value.id:null
  }
  return response
 }})
 const result=await processDeletionNotice({
  assertReady:async()=>true,
  claim:async()=>{if(claimed)return null;claimed=true;return {noticeId,leaseToken,recipientEmail:recipient}},
  send,
  finish:async value=>{finished=value.noticeId===noticeId&&value.leaseToken===leaseToken&&value.outcome==='sent';return finished}
 })
 return {status:result.status,providerAccepted:finished&&Boolean(providerId),httpStatus,providerId}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.length!==3||process.argv[2]!=='--send'){console.error('Usage: node scripts/operator-completion-notice.mjs --send');process.exitCode=2}
 else{
  try{
   const result=await runOperatorCompletionNotice({apiKey:process.env.RESEND_API_KEY})
   console.log(JSON.stringify(result,null,2))
   if(!result.providerAccepted)process.exitCode=1
  }catch{console.error('Synthetic notice could not be verified. Check local Resend configuration.');process.exitCode=1}
 }
}
