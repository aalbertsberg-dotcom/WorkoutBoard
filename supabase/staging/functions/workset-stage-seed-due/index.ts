// One-use scheduler fixture. No production, caller-controlled IDs or emails.
import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
const STAGE='https://wcycxkncsnfitsgkaycq.supabase.co'
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
Deno.serve(async req=>{
 if(req.method!=='POST'||Deno.env.get('SUPABASE_URL')!==STAGE)return reply(403,{code:'forbidden'})
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!key)return reply(503,{code:'unavailable'})
 const client=createClient(STAGE,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 const rpc=async(name:string,args:Record<string,unknown>={})=>{const {data,error}=await client.rpc(name,args);if(error)throw Error('rpc_failed');return data}
 try{
  const body=await req.json()
  if(typeof body.ticket!=='string'||body.ticket.length!==72||await rpc('workset_stage_consume_ticket',{p_ticket:body.ticket})!==true)return reply(403,{code:'forbidden'})
  const result=await client.auth.admin.createUser({email:'ws-stage-'+crypto.randomUUID()+'@example.invalid',password:crypto.randomUUID()+'Aa!9'+crypto.randomUUID().slice(0,16),email_confirm:true})
  if(result.error||!result.data.user?.id)return reply(503,{code:'fixture_creation_failed'})
  const id=result.data.user.id
  await rpc('workset_deletion_request',{p_account:id,p_action:'schedule'})
  if(await rpc('workset_stage_expire_synthetic_request',{p_account:id})!==true)return reply(503,{code:'fixture_deadline_failed'})
  return reply(200,{result:'due_fixture_created'})
 }catch{return reply(503,{code:'fixture_failed'})}
})
