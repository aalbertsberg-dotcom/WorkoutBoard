# Exact deployed staging account-deletion function v3

Bundle SHA-256 from deployment: 8ad35456060f6ac4decbb0bca9eb08a2df2bd4250e0dac3fa3a62f90f7102ea1. JWT verification configuration: false. Historical source only, not approved for deployment. Preserve existing project guards. Do not use as a production activation instruction.

## index.ts

```ts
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

```

## accountDeletionRequest.mjs

```js
// Server-only request core. Not an HTTP endpoint; activation remains disabled
// until the full access gate and production-compatible staging tests pass.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const actions=new Set(['status','schedule','delete_now','restore'])
const expected={schedule:['scheduled'],delete_now:['purging','deleted'],restore:['active'],status:['active','scheduled','purging','deleted']}
const result=(status,code,data)=>({status,body:data||{code}})
export async function handleDeletionRequest(deps,{authorization,body}={}){
 try{
  if(await deps.assertReady()!==true)return result(503,'unavailable')
  const bearer=typeof authorization==='string'&&authorization.length<=8192&&/^Bearer ([A-Za-z0-9_.-]+)$/.exec(authorization)
  if(!bearer)return result(401,'sign_in_required')
  if(!body||typeof body!=='object'||Array.isArray(body)||!actions.has(body.action)||
     Object.keys(body).some(key=>!['action','password','confirm'].includes(key)))return result(400,'invalid_request')
  const action=body.action
  if(action==='status'){
   if(Object.keys(body).length!==1)return result(400,'invalid_request')
  }else if(body.confirm!==action||typeof body.password!=='string'||body.password.length<1||body.password.length>1024){
   return result(400,'confirmation_required')
  }
  // Identity is resolved by Auth server, not JWT payload or caller body.
  const user=await deps.verifyUser(bearer[1])
  if(!UUID.test(user?.id||'')||!UUID.test(user?.sessionId||''))return result(401,'sign_in_required')
  if(action!=='status'){
   // Persistent per-account throttling must be supplied by server adapter.
   if(await deps.allowAttempt(user.id,user.sessionId)!==true)return result(429,'try_again_later')
   if(typeof user.email!=='string'||!user.email||!user.email_confirmed_at)return result(403,'reauthentication_required')
   if(await deps.reauthenticate({userId:user.id,email:user.email,password:body.password})!==true)
    return result(403,'reauthentication_required')
   // Revalidate the original session and current email after the password
   // check, so an intervening account/session change fails closed.
   const current=await deps.verifyUser(bearer[1])
   if(current?.id!==user.id||current?.sessionId!==user.sessionId||current?.email!==user.email)return result(401,'sign_in_required')
  }
  const value=await deps.transition({accountId:user.id,sessionId:user.sessionId,action})
  if(!expected[action].includes(value?.status))throw Error('Invalid lifecycle result')
  // No returned account identifier, email, session, internal job or lease.
  const clean={status:value.status}
  for(const key of ['requestedAt','purgeAt','completedAt']){
   if(value[key]==null)continue
   if(typeof value[key]!=='string'||!Number.isFinite(Date.parse(value[key])))throw Error('Invalid lifecycle timestamp')
   clean[key]=value[key]
  }
  if(['scheduled','purging'].includes(clean.status)&&!clean.purgeAt)throw Error('Missing deadline')
  return result(200,null,clean)
 }catch{
  // Never include password, authorization, provider errors or account UUID.
  // A failed response is ambiguous: UI must re-read server status, not
  // assume a request failed or automatically resubmit a destructive action.
  return result(503,'check_status')
 }
}

// Factory accepts a NEW isolated Supabase publishable-key client each time.
// Never use the shared service-role client for password sign-in.
export function createPasswordReauthentication(createEphemeralClient){
 return async({userId,email,password})=>{
  const client=createEphemeralClient()
  let issued=false,matched=false
  try{
   const {data,error}=await client.auth.signInWithPassword({email,password})
   issued=Boolean(data?.session?.access_token)
   matched=!error&&issued&&data?.user?.id===userId&&data?.session?.user?.id===userId
  }catch{return false}
  finally{
   if(issued){
    // Revoke only the throwaway session, not the original caller's session.
    try{const {error}=await client.auth.signOut({scope:'local'});if(error)matched=false}catch{matched=false}
   }
  }
  return matched
 }
}

```

## accountDeletionServiceAdapter.mjs

```js
// Staging service adapter. authVerifier uses a publishable key with
// persistSession:false/autoRefreshToken:false/detectSessionInUrl:false.
// serviceClient is separate, server-only and never signs in as a user.
import {createPasswordReauthentication} from './accountDeletionRequest.mjs'
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const parseVerifiedSession=(jwt,id)=>{
 try{
  const parts=jwt.split('.')
  if(parts.length!==3)return null
  const payload=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')))
  return payload.sub===id&&UUID.test(payload.session_id||'')?payload.session_id:null
 }catch{return null}
}
export function createDeletionRequestDependencies({assertReady,authVerifier,serviceClient,createEphemeralClient}){
 const rpc=async(name,args)=>{
  const {data,error}=await serviceClient.rpc(name,args)
  if(error)throw Error('Deletion service unavailable')
  return data
 }
 return {
  assertReady,
  verifyUser:async jwt=>{
   const {data,error}=await authVerifier.auth.getUser(jwt)
   const user=data?.user
   if(error||!UUID.test(user?.id||''))return null
   // Decode only AFTER getUser has verified the exact token. The database
   // independently checks the signed session ID belongs to that user.
   const sessionId=parseVerifiedSession(jwt,user.id)
   if(!sessionId||await rpc('workset_deletion_session_valid',{p_account:user.id,p_session:sessionId})!==true)return null
   return {id:user.id,email:user.email,email_confirmed_at:user.email_confirmed_at,sessionId}
  },
  allowAttempt:async(accountId,sessionId)=>rpc('workset_deletion_allow_attempt',{p_account:accountId,p_session:sessionId}),
  reauthenticate:createPasswordReauthentication(createEphemeralClient),
  transition:async({accountId,sessionId,action})=>rpc('workset_deletion_request_for_session',{p_account:accountId,p_session:sessionId,p_action:action})
 }
}

```
