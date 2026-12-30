import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
import {verifyScheduledWorker,hasAnonGatewayRole} from './worker-oidc.mjs'
import {createRuntimeCall,hostedRequestEnabled,readBoundedBody,readRuntime} from '../_shared/deletionRuntime.mjs'
import {createHostedErasureDependencies} from '../_shared/restrictedErasureAdapter.mjs'
import {processAccountErasure} from '../_shared/accountErasureWorker.mjs'
import {processDeletionNotice,createResendDeletionSender} from '../_shared/accountDeletionNotice.mjs'
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
Deno.serve(async req=>{
 if(req.method!=='POST')return reply(405,{code:'method_not_allowed'})
 const url=Deno.env.get('SUPABASE_URL')||''
 if(!hostedRequestEnabled(url,Deno.env.get('WORKSET_DELETION_RUNTIME_ENABLED'))||Deno.env.get('WORKSET_DELETION_WORKER_ENABLED')!=='true')return reply(503,{code:'unavailable'})
 if(!hasAnonGatewayRole(req.headers.get('authorization'))||!await verifyScheduledWorker(req.headers.get('x-workset-github-oidc')))return reply(401,{code:'forbidden'})
 const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),key=Deno.env.get('RESEND_API_KEY'),from=Deno.env.get('WORKSET_EMAIL_FROM')
 if(!service||!key||!from)return reply(503,{code:'unavailable'})
 try{
  const body=await readBoundedBody(req,32)
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==0)return reply(400,{code:'invalid_request'})
  const client=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  const runtimeCall=createRuntimeCall(client)
  const ready=async()=>{const gate=await readRuntime(runtimeCall);return gate.ready&&gate.fulfillment}
  if(!await ready())return reply(503,{code:'paused'})
  const deps=createHostedErasureDependencies({client,projectUrl:url,enabled:true,runtimeCall})
  const erasure=await processAccountErasure(deps)
  const notice=await processDeletionNotice({assertReady:ready,claim:()=>runtimeCall('notice_claim'),send:createResendDeletionSender({apiKey:key,from}),finish:({noticeId,leaseToken,outcome})=>runtimeCall('notice_finish',{notice:noticeId,token:leaseToken,outcome})})
  return reply(200,{erasure:erasure.status,notice:notice.status})
 }catch{return reply(503,{code:'unavailable'})}
})
