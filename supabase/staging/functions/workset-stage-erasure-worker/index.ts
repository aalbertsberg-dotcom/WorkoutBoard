// Staging-only scheduled worker. Single-use database ticket, no real email.
import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
import {processAccountErasure} from './accountErasureWorker.mjs'
import {createCanonicalErasureDependencies} from './canonicalErasureAdapter.mjs'
import {processDeletionNotice} from './accountDeletionNotice.mjs'
const STAGE='https://wcycxkncsnfitsgkaycq.supabase.co'
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
Deno.serve(async req=>{
 if(req.method!=='POST'||Deno.env.get('SUPABASE_URL')!==STAGE)return reply(403,{code:'forbidden'})
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!key)return reply(503,{code:'unavailable'})
 const service=createClient(STAGE,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 const rpc=async(name:string,args:Record<string,unknown>={})=>{const {data,error}=await service.rpc(name,args);if(error)throw Error('rpc_failed');return data}
 try{
  const body=await req.json()
  if(typeof body.ticket!=='string'||body.ticket.length!==72||await rpc('workset_stage_consume_worker_ticket',{p_ticket:body.ticket})!==true)return reply(403,{code:'forbidden'})
  const deps=createCanonicalErasureDependencies({client:service,projectUrl:STAGE,enabled:true})
  // Fixed stage labels only; no account identifiers, ticket, email, or errors.
  const erasure=await processAccountErasure({...deps,reportDiagnostic:diagnostic=>console.warn('workset_erasure_diagnostic',JSON.stringify(diagnostic))})
  let job:any=null
  const notice=await processDeletionNotice({
   assertReady:async()=>true,
   claim:async()=>{job=await rpc('workset_claim_deletion_notice');return job},
   send:async({to,idempotencyKey})=>{
    if(!/^ws-stage-[a-f0-9-]+@example\.invalid$/.test(to)||idempotencyKey!=='workset-account-deleted/'+job.noticeId)return false
    return rpc('workset_stage_record_notice',{p_notice:job.noticeId,p_token:job.leaseToken})
   },
   finish:async({noticeId,leaseToken,outcome})=>rpc('workset_finish_deletion_notice',{p_notice:noticeId,p_token:leaseToken,p_outcome:outcome})
  })
  return reply(200,{erasure:erasure.status,notice:notice.status,syntheticSink:true})
 }catch{return reply(503,{code:'unavailable'})}
})
