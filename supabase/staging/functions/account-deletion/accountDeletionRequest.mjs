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
