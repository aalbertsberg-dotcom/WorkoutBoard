// Staging-only notification acceptance: NO email provider calls.
import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
import {processDeletionNotice} from './accountDeletionNotice.mjs'
const STAGE='https://wcycxkncsnfitsgkaycq.supabase.co'
const response=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
Deno.serve(async req=>{
 if(req.method!=='POST'||Deno.env.get('SUPABASE_URL')!==STAGE)return response(403,{code:'forbidden'})
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!key)return response(503,{code:'unavailable'})
 const service=createClient(STAGE,key,{auth:{persistSession:false,autoRefreshToken:false}})
 const rpc=async(name:string,args:Record<string,unknown>={})=>{const {data,error}=await service.rpc(name,args);if(error)throw Error(name);return data}
 try{
  const body=await req.json()
  if(typeof body.ticket!=='string'||body.ticket.length!==72||await rpc('workset_stage_consume_ticket',{p_ticket:body.ticket})!==true)return response(403,{code:'forbidden'})
  let job:any=null
  const r=await processDeletionNotice({
   assertReady:async()=>true,
   claim:async()=>{job=await rpc('workset_claim_deletion_notice');return job},
   send:async({to,idempotencyKey})=>{
    if(!/^ws-stage-[a-f0-9-]+@example\.invalid$/.test(to)||idempotencyKey!=='workset-account-deleted/'+job.noticeId)return false
    return rpc('workset_stage_record_notice',{p_notice:job.noticeId,p_token:job.leaseToken})
   },
   finish:async({noticeId,leaseToken,outcome})=>rpc('workset_finish_deletion_notice',{p_notice:noticeId,p_token:leaseToken,p_outcome:outcome})
  })
  return response(r.status==='sent'?200:500,{result:r.status,syntheticSink:true})
 }catch{return response(503,{code:'unavailable'})}
})
