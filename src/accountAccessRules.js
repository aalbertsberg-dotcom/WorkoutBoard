import {erasedOnDevice} from './deviceErasure.js'
// Explicit staging-only gate. Never enable by pointing a production client at a flag.
export const STAGING_URL='https://wcycxkncsnfitsgkaycq.supabase.co'
export function accountGateEnabled(flag,url){return flag==='true'&&String(url||'').replace(/\/$/,'')===STAGING_URL}
export const PRODUCTION_URL='https://lplybuzlgowxeszkvtqe.supabase.co'
export function productionLifecycleEnabled(flag,url){return flag==='true'&&url===PRODUCTION_URL}
export function accountLifecycleEnabled(stagingFlag,productionFlag,url){return accountGateEnabled(stagingFlag,url)||productionLifecycleEnabled(productionFlag,url)}
export function accountAccessRoute({enabled,session,verified,online=true,localVerified=false}){
 if(!session?.user?.id)return 'signin'
 if(!enabled)return 'active'
 if(erasedOnDevice(session.user.id))return 'deleted'
 if(verified?.userId===session.user.id&&['scheduled','purging','deleted'].includes(verified.status))return 'recovery'
 if(!online)return localVerified?'local-only':'unavailable'
 if(!session.access_token)return verified?.userId===session.user.id&&verified?.token===null&&verified.status==='unavailable'?'unavailable':'checking'
 if(verified?.userId!==session.user.id||verified?.token!==session.access_token)return 'checking'
 if(verified.status==='active')return 'active'
 if(['scheduled','purging','deleted'].includes(verified.status))return 'recovery'
 return verified.status==='checking'?'checking':'unavailable'
}
