// One-use, staging-only provider test. Never accept a caller-supplied recipient.
import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
import {createResendDeletionSender} from './accountDeletionNotice.mjs'
const STAGE='https://wcycxkncsnfitsgkaycq.supabase.co'
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
Deno.serve(async req=>{
 if(req.method!=='POST'||Deno.env.get('SUPABASE_URL')!==STAGE)return reply(403,{code:'forbidden'})
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!key)return reply(503,{code:'unavailable'})
 const service=createClient(STAGE,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 try{
  const body=await req.json()
  if(typeof body.ticket!=='string'||body.ticket.length!==72)return reply(403,{code:'forbidden'})
  const ticket=await service.rpc('workset_stage_consume_ticket',{p_ticket:body.ticket})
  if(ticket.error||ticket.data!==true)return reply(403,{code:'forbidden'})
  const apiKey=Deno.env.get('RESEND_API_KEY')
  const from=Deno.env.get('WORKSET_EMAIL_FROM')
  if(!apiKey||!from)return reply(200,{provider:'not_configured',apiKeyPresent:Boolean(apiKey),senderPresent:Boolean(from)})
  // Resend's documented delivery simulator; no actual person receives mail.
  const send=createResendDeletionSender({apiKey,from})
  const accepted=await send({to:'delivered@resend.dev',idempotencyKey:'workset-staging-mail-probe/'+crypto.randomUUID()})
  return reply(200,{provider:accepted?'accepted_test_message':'rejected_test_message'})
 }catch{return reply(503,{provider:'unavailable'})}
})
