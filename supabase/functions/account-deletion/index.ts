import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
import {createRuntimeCall,hostedRequestEnabled,readBoundedBody} from '../_shared/deletionRuntime.mjs'
import {createHostedRequestDependencies,dispatchHostedRequest} from '../_shared/hostedDeletionRequest.mjs'
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-supabase-api-version','Access-Control-Allow-Methods':'POST, OPTIONS'}
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers})
// Deploy only with verify_jwt=true after separate approval.
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return reply(405,{code:'method_not_allowed'})
 const url=Deno.env.get('SUPABASE_URL')||''
 if(!hostedRequestEnabled(url,Deno.env.get('WORKSET_DELETION_RUNTIME_ENABLED')))return reply(503,{code:'unavailable'})
 const anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!anon||!service)return reply(503,{code:'unavailable'})
 try{
  let body;try{body=await readBoundedBody(req)}catch{return reply(400,{code:'invalid_request'})}
  const runtimeCall=createRuntimeCall(createClient(url,service,opts))
  const deps=createHostedRequestDependencies({runtimeCall,authVerifier:createClient(url,anon,opts),createEphemeralClient:()=>createClient(url,anon,opts)})
  const result=await dispatchHostedRequest(deps,{authorization:req.headers.get('authorization'),body})
  return reply(result.status,result.body)
 }catch{return reply(503,{code:'check_status'})}
})
