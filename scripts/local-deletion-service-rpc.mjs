// Disposable CI only. Never import into a deployed client or Edge function.
const base='http://127.0.0.1:54321'
const service=process.env.WORKSET_LOCAL_SERVICE_ROLE_KEY
const anon=process.env.WORKSET_LOCAL_ANON_KEY
const allowed=new Set(['workset_deletion_session_valid','workset_deletion_allow_attempt','workset_deletion_request_for_session','workset_guest_deletion_dispatch','workset_claim_deletion_notice','workset_finish_deletion_notice'])
const operations={
 workset_deletion_session_valid:['session',a=>({account:a.p_account,session:a.p_session})],
 workset_deletion_allow_attempt:['attempt',a=>({account:a.p_account,session:a.p_session})],
 workset_deletion_request_for_session:['request',a=>({account:a.p_account,session:a.p_session,action:a.p_action})],
 workset_guest_deletion_dispatch:['guest',a=>({account:a.p_account,session:a.p_session,action:a.p_action,digest:a.p_digest})],
 workset_claim_deletion_notice:['notice_claim',()=>({})],
 workset_finish_deletion_notice:['notice_finish',a=>({notice:a.p_notice,token:a.p_token,outcome:a.p_outcome})]
}
export async function localRuntime(operation,args={},token=service){
 if(process.env.WORKSET_SYNTHETIC_GUEST_TEST!=='true'||process.env.WORKSET_SYNTHETIC_ERASURE_TEST!=='true'||!service||!anon)throw Error('Explicit local service required')
 const r=await fetch(base+'/rest/v1/rpc/workset_deletion_runtime',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{apikey:token===service?service:anon,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({p_operation:operation,p_args:args})})
 return r.ok?{data:await r.json(),error:null}:{data:null,error:{status:r.status}}
}
export async function requireLocalRuntime(operation,args={}){
 const r=await localRuntime(operation,args)
 if(r.error)throw Error('Local runtime '+operation+' failed: '+r.error.status)
 return r.data
}
export async function localDeletionRPC(name,args={},token=service){
 if(process.env.WORKSET_SYNTHETIC_GUEST_TEST!=='true'||process.env.WORKSET_SYNTHETIC_ERASURE_TEST!=='true'||!service||!anon||!allowed.has(name))throw Error('Explicit local request service required')
 if(JSON.parse(Buffer.from(service.split('.')[1],'base64url').toString()).role!=='service_role')throw Error('Local service role required')
 if(token===service){const [operation,convert]=operations[name];return localRuntime(operation,convert(args),token)}
 const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{apikey:token===service?service:anon,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args)})
 if(!r.ok)return {data:null,error:{status:r.status}}
 return {data:await r.json(),error:null}
}
export async function requireLocalDeletionRPC(name,args={}){
 const r=await localDeletionRPC(name,args)
 if(r.error)throw Error('Local deletion RPC '+name+' failed: '+r.error.status)
 return r.data
}
