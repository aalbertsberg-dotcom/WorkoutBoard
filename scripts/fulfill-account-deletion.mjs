// Deliberately restricted to the existing WorkSet staging project.
 // Never import this module from the client bundle. Credentials are supplied
 // by the operator's environment, not command-line arguments or source.
import {createClient} from '@supabase/supabase-js'
import {pathToFileURL} from 'node:url'
const staging='https://wcycxkncsnfitsgkaycq.supabase.co'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const result=async(p,step)=>{const {data,error}=await p;if(error)throw Error(step+' failed');return data}
const missing=e=>e?.code==='user_not_found'
export async function fulfillDeletion(client,{target,operation,phase}){
 if(!uuid.test(target||'')||!uuid.test(operation||'')||!['prepare','finish'].includes(phase))throw Error('Exact account, operation and phase required')
 const args={p_target:target,p_operation:operation}
 const plan=action=>result(client.rpc('workset_deletion_service_plan',{...args,p_action:action}),action)
 // Claim before any privileged external operation; don't take over another worker.
 // If a hard-delete response is lost and the claim cascades away, stop for
 // operator reconciliation. Never infer success from a missing claim.
 await result(client.rpc('workset_claim_account_deletion',args),'claim')
 const check=await plan('check')
 if(check?.ready!==true)throw Error('Shared-record readiness not confirmed')
 if(phase==='prepare'){
  await result(client.auth.admin.updateUserById(target,{ban_duration:'8760h'}),'ban')
  const p=await plan('revoke')
  if(p?.ready!==false||!Number.isFinite(Date.parse(p.drain_until)))throw Error('Session drain not confirmed')
  return {status:'draining',drainUntil:p.drain_until}
 }
 const media=await plan('media')
 if(media?.ready!==true)return {status:'draining',drainUntil:media?.drain_until||null}
 if(!Array.isArray(media.objects)||media.objects.some(p=>typeof p!=='string'||!p.startsWith(target+'/')||p.includes('..')))throw Error('Invalid media inventory')
 for(let i=0;i<media.objects.length;i+=50)
  await result(client.storage.from('workoutboard-progress').remove(media.objects.slice(i,i+50)),'storage removal')
 const final=await plan('finalize')
 if(final?.ready!==true||!Number.isFinite(Date.parse(final.authorized_until))||Date.parse(final.authorized_until)<=Date.now())throw Error('Final readiness not confirmed')
 const deletion=await client.auth.admin.deleteUser(target,false)
 if(deletion.error&&!missing(deletion.error))throw Error('Auth deletion not confirmed')
 const verify=await client.auth.admin.getUserById(target)
 if(!missing(verify.error)||verify.data?.user)throw Error('Auth absence not confirmed')
 return {status:'deleted'}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [phase,target,operation]=process.argv.slice(2)
 try{
  if(process.env.WORKSET_DELETION_URL!==staging||process.env.WORKSET_DELETION_STAGING_APPROVED!=='yes'||!process.env.WORKSET_DELETION_SERVICE_KEY)
   throw Error('Staging configuration and explicit approval required')
  const client=createClient(staging,process.env.WORKSET_DELETION_SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
  console.log(JSON.stringify(await fulfillDeletion(client,{target,operation,phase})))
 }catch(e){console.error('Deletion stopped: '+e.message);process.exitCode=1}
}
