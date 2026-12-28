// Disposable CI only. Never import into a deployed client or Edge function.
const base='http://127.0.0.1:54321'
const service=process.env.WORKSET_LOCAL_SERVICE_ROLE_KEY
const anon=process.env.WORKSET_LOCAL_ANON_KEY
const allowed=new Set(['workset_deletion_session_valid','workset_deletion_allow_attempt','workset_deletion_request_for_session','workset_guest_deletion_dispatch','workset_claim_deletion_notice','workset_finish_deletion_notice'])
export async function localDeletionRPC(name,args={},token=service){
 if(process.env.WORKSET_SYNTHETIC_GUEST_TEST!=='true'||process.env.WORKSET_SYNTHETIC_ERASURE_TEST!=='true'||!service||!anon||!allowed.has(name))throw Error('Explicit local request service required')
 if(JSON.parse(Buffer.from(service.split('.')[1],'base64url').toString()).role!=='service_role')throw Error('Local service role required')
 const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{apikey:token===service?service:anon,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args)})
 if(!r.ok)return {data:null,error:{status:r.status}}
 return {data:await r.json(),error:null}
}
export async function requireLocalDeletionRPC(name,args={}){
 const r=await localDeletionRPC(name,args)
 if(r.error)throw Error('Local deletion RPC '+name+' failed: '+r.error.status)
 return r.data
}
