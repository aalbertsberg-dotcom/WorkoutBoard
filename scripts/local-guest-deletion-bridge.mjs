// Test-only loopback bridge. NEVER deploy this script or point it at a hosted DB.
// No service-role key, external URL, grants, worker or Auth admin API is used.
// Only local database owner (ephemeral runner) executes the private candidate.
import {createServer} from 'node:http'
import {execFileSync} from 'node:child_process'
import {handleGuestDeletionRequest} from '../supabase/staging/functions/account-deletion/guestDeletionRequest.mjs'
const AUTH='http://127.0.0.1:54321'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const key=process.env.WORKSET_LOCAL_ANON_KEY
if(process.env.WORKSET_SYNTHETIC_GUEST_TEST!=='true'||!key)throw Error('Explicit local test environment required')
const psql=sql=>execFileSync('psql',['-X','-h','127.0.0.1','-p','54322','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At','-c',sql],{env:{...process.env,PGPASSWORD:'postgres'},encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']}).trim()
export const verifyUser=async token=>{
 try{
  const res=await fetch(AUTH+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)})
  if(!res.ok)return null
  const u=await res.json()
  // Claims parsed ONLY after Auth accepted the exact token; SQL verifies ownership.
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString())
  if(claims.sub!==u.id||!uuid.test(u.id||'')||!uuid.test(claims.session_id||'')||u.is_anonymous!==true)return null
  if(psql("select public.workset_deletion_session_valid('"+u.id+"','"+claims.session_id+"');")!=='t')return null
  return {id:u.id,sessionId:claims.session_id,isAnonymous:u.is_anonymous,email:u.email,email_confirmed_at:u.email_confirmed_at}
 }catch{return null}
}
export const deps={assertReady:async()=>true,verifyUser,guestTransition:async({accountId,sessionId,action,digest})=>{
 if(!uuid.test(accountId)||!uuid.test(sessionId)||!['challenge','confirm'].includes(action)||!/^[0-9a-f]{64}$/.test(digest))throw Error('Invalid local input')
 return JSON.parse(psql("select workset_deletion_private.guest_request('"+accountId+"','"+sessionId+"','"+action+"','"+digest+"');"))
}}
export async function startGuestBridge(){
 const server=createServer(async(req,res)=>{
  // Local browser only. Never expose bearer or challenge in errors/logs.
  const origin=req.headers.origin
  if(origin&&!/^http:\/\/127\.0\.0\.1:(4173|4174|5173)$/.test(origin)){res.writeHead(403);res.end();return}
  if(origin)res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Headers','authorization,content-type')
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
  res.setHeader('Cache-Control','no-store')
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
  res.setHeader('Content-Type','application/json')
  const reply=(code,body)=>{res.writeHead(code);res.end(JSON.stringify(body))}
  if(req.method!=='POST'||req.url!=='/guest-deletion'){reply(404,{code:'unavailable'});return}
  try{
   let raw=''
   for await(const chunk of req){raw+=chunk;if(raw.length>8192){reply(413,{code:'invalid_request'});return}}
   const body=JSON.parse(raw)
   if(body?.action==='status'&&Object.keys(body).length===1){
    const bearer=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization||'')
    const u=bearer&&await verifyUser(bearer[1])
    if(!u||u.email||u.email_confirmed_at){reply(403,{code:'guest_session_required'});return}
    const value=JSON.parse(psql("select public.workset_deletion_request_for_session('"+u.id+"','"+u.sessionId+"','status');"))
    reply(200,{status:value.status});return
   }
   const result=await handleGuestDeletionRequest(deps,{authorization:req.headers.authorization,body})
   reply(result.status,result.body)
  }catch{reply(503,{code:'check_status'})}
 })
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(54329,'127.0.0.1',resolve)})
 return server
}
if(process.argv[1]?.endsWith('/local-guest-deletion-bridge.mjs')||process.argv[1]?.endsWith('\\local-guest-deletion-bridge.mjs'))await startGuestBridge()
