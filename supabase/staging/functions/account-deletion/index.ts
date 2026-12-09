// Staging-only: explicit project guard and synthetic account scope.
import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
import {handleDeletionRequest} from './accountDeletionRequest.mjs'
import {createDeletionRequestDependencies} from './accountDeletionServiceAdapter.mjs'
const STAGE='https://wcycxkncsnfitsgkaycq.supabase.co'
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-supabase-api-version','Access-Control-Allow-Methods':'POST, OPTIONS'}
const respond=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers})
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return respond(405,{code:'method_not_allowed'})
 if(Deno.env.get('SUPABASE_URL')!==STAGE)return respond(503,{code:'unavailable'})
 try{
  const raw=await req.text()
  if(raw.length>8192)return respond(413,{code:'invalid_request'})
  let body;try{body=JSON.parse(raw)}catch{return respond(400,{code:'invalid_request'})}
  const anon=Deno.env.get('SUPABASE_ANON_KEY')||''
  const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||''
  if(!anon||!service)return respond(503,{code:'unavailable'})
  const deps=createDeletionRequestDependencies({assertReady:async()=>true,authVerifier:createClient(STAGE,anon,opts),serviceClient:createClient(STAGE,service,opts),createEphemeralClient:()=>createClient(STAGE,anon,opts)})
  const verify=deps.verifyUser
  deps.verifyUser=async jwt=>{const u=await verify(jwt);return /^ws-stage-[a-f0-9-]+@example\.invalid$/.test(u?.email||'')?u:null}
  const r=await handleDeletionRequest(deps,{authorization:req.headers.get('Authorization'),body})
  return respond(r.status,r.body)
 }catch{return respond(503,{code:'check_status'})}
})
