// A narrowly scoped trust policy for one GitHub-hosted production job.
// No shared worker secret or service-role key is accepted from the scheduler.
export const ISSUER='https://token.actions.githubusercontent.com'
export const AUDIENCE='https://lplybuzlgowxeszkvtqe.supabase.co/functions/v1/workset-report-alert'
export const REPOSITORY='aalbertsberg-dotcom/WorkoutBoard'
export const REPOSITORY_ID='1440372716'
export const OWNER_ID='258863319'
export const WORKFLOW_REF=REPOSITORY+'/.github/workflows/report-alert-retry.yml@refs/heads/main'
const SUBJECTS=new Set([
 'repo:'+REPOSITORY+':ref:refs/heads/main',
 'repo:aalbertsberg-dotcom@'+OWNER_ID+'/WorkoutBoard@'+REPOSITORY_ID+':ref:refs/heads/main'
])
const decoder=new TextDecoder('utf-8',{fatal:true})
function decode(part){
 if(!/^[A-Za-z0-9_-]+$/.test(part)||part.length%4===1)throw Error('Invalid JWT encoding')
 return Uint8Array.from(atob(part.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-part.length%4)%4)),c=>c.charCodeAt(0))
}
function object(part){
 const value=JSON.parse(decoder.decode(decode(part)))
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid JWT object')
 return value
}
// The platform authenticates Authorization with verify_jwt=true. This is a
// least-privilege role filter only, NOT a JWT signature validator or a grant of
// worker access. The independently signed GitHub OIDC token is mandatory.
export function hasAnonGatewayRole(auth){
 try{
  const token=/^Bearer ([^\s]+)$/i.exec(auth)?.[1]
  if(!token||token.length>16384)return false
  const parts=token.split('.')
  if(parts.length!==3||!parts[2])return false
  const h=object(parts[0]),claims=object(parts[1])
  return typeof h.alg==='string'&&h.alg!=='none'&&claims.role==='anon'
 }catch{return false}
}
function trustedClaims(c,now){
 return c.iss===ISSUER&&c.aud===AUDIENCE&&SUBJECTS.has(c.sub)
  &&c.repository===REPOSITORY&&c.repository_id===REPOSITORY_ID&&c.repository_owner_id===OWNER_ID
  &&c.workflow_ref===WORKFLOW_REF&&c.ref==='refs/heads/main'&&c.ref_type==='branch'
  &&c.runner_environment==='github-hosted'&&['schedule','workflow_dispatch','push'].includes(c.event_name)
  &&!c.environment&&!c.head_ref&&!c.base_ref
  &&(!c.job_workflow_ref||c.job_workflow_ref===WORKFLOW_REF)
  &&typeof c.jti==='string'&&c.jti.length>0
  &&[c.exp,c.iat,c.nbf].every(Number.isSafeInteger)
  &&c.exp>now&&c.nbf<=now+30&&c.iat<=now+30
  &&c.exp>c.iat&&c.exp>c.nbf&&c.exp-c.iat<=900&&now-c.iat<=900
}
// Fixed issuer and JWKS URL, RS256 only; never follow token-supplied key URLs.
// Any malformed token, unknown key, HTTP failure or signature failure denies access.
export async function verifyScheduledWorker(token,{fetchImpl=fetch,now=Math.floor(Date.now()/1000),onReject=()=>{}}={}){
 const deny=reason=>{try{onReject(reason)}catch{};return false}
 try{
  if(typeof token!=='string'||token.length>16384)return deny('token_shape')
  const parts=token.split('.')
  if(parts.length!==3)return deny('token_segments')
  const [encodedHeader,encodedClaims,encodedSignature]=parts
  const h=object(encodedHeader),c=object(encodedClaims)
  if(h.alg!=='RS256'||typeof h.kid!=='string'||!h.kid||h.kid.length>256||h.crit||h.jku||h.x5u||h.jwk)return deny('header')
  if(!trustedClaims(c,now)){
   const check={issuer:c.iss===ISSUER,audience:c.aud===AUDIENCE,subject:SUBJECTS.has(c.sub),repository:c.repository===REPOSITORY,repository_id:c.repository_id===REPOSITORY_ID,owner_id:c.repository_owner_id===OWNER_ID,workflow:c.workflow_ref===WORKFLOW_REF,ref:c.ref==='refs/heads/main',ref_type:c.ref_type==='branch',runner:c.runner_environment==='github-hosted',event:['schedule','workflow_dispatch','push'].includes(c.event_name),environment:!c.environment,head_ref:!c.head_ref,base_ref:!c.base_ref,job_workflow:!c.job_workflow_ref||c.job_workflow_ref===WORKFLOW_REF,jti:typeof c.jti==='string'&&c.jti.length>0,dates:[c.exp,c.iat,c.nbf].every(Number.isSafeInteger)&&c.exp>now&&c.nbf<=now+30&&c.iat<=now+30&&c.exp>c.iat&&c.exp>c.nbf&&c.exp-c.iat<=900&&now-c.iat<=900}
   return deny('claims_'+Object.keys(check).filter(k=>!check[k]).join('_'))
  }
  const response=await fetchImpl(ISSUER+'/.well-known/jwks',{redirect:'error',signal:AbortSignal.timeout(5000),headers:{accept:'application/json'}})
  if(!response.ok)return deny('jwks_http')
  const jwks=await response.json()
  if(!Array.isArray(jwks.keys))return deny('jwks_shape')
  const keys=jwks.keys.filter(k=>k.kid===h.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig')&&(!k.key_ops||k.key_ops.includes('verify')))
  if(keys.length!==1||decode(keys[0].n).length<256)return deny('jwks_key')
  const key=await crypto.subtle.importKey('jwk',keys[0],{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
  return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(encodedSignature),new TextEncoder().encode(encodedHeader+'.'+encodedClaims))||deny('signature')
 }catch{return deny('verification_exception')}
}
