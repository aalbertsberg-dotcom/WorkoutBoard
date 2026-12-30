// Server-only exact production candidate; never import in frontend.
export const PRODUCTION='https://lplybuzlgowxeszkvtqe.supabase.co'
export function createRuntimeCall(client){
 return async(operation,args={})=>{
  const {data,error}=await client.rpc('workset_deletion_runtime',{p_operation:operation,p_args:args})
  if(error)throw Error('Lifecycle service unavailable')
  return data
 }
}
export async function readRuntime(runtimeCall){
 const gate=await runtimeCall('readiness')
 if(typeof gate?.ready!=='boolean'||typeof gate.intake!=='boolean'||typeof gate.fulfillment!=='boolean'||(gate.intake&&(!gate.ready||!gate.fulfillment))||(!gate.ready&&gate.fulfillment))throw Error('Invalid runtime state')
 return gate
}
export function hostedRequestEnabled(projectUrl,flag){return projectUrl===PRODUCTION&&flag==='true'}
export async function readBoundedBody(req,limit=8192){
 const reader=req.body?.getReader()
 if(!reader)throw Error('Missing request')
 const decoder=new TextDecoder('utf-8',{fatal:true})
 let length=0,text=''
 try{
  for(;;){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit)throw Error('Request too large');text+=decoder.decode(value,{stream:true})}
  return JSON.parse(text+decoder.decode())
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
