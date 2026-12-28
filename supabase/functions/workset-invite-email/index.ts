import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.57.4";
import {processInviteEmail} from "./delivery.mjs";

const cors={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Content-Type":"application/json",
};
const output=(body:Record<string,unknown>,status=200)=>
  new Response(JSON.stringify(body),{status,headers:cors});

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST")return output({status:"invalid_request"},405);
  const authorization=req.headers.get("authorization")||"";
  const jwt=authorization.replace(/^Bearer\s+/i,"");
  if(!jwt)return output({status:"unauthorized"},401);

  const url=Deno.env.get("SUPABASE_URL")||"";
  const anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
  if(!url||!anon||!service)return output({status:"unconfigured"});
  const publicClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:userData,error:authError}=await publicClient.auth.getUser(jwt);
  const caller=userData?.user?.id;
  if(authError||!caller)return output({status:"unauthorized"},401);
  // Check current account and session before privileged notification lookup.
  try {
    const scoped=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:`Bearer ${jwt}`}}});
    const {data:active,error:gateError}=await scoped.rpc("workset_edge_account_active");
    if(gateError||active!==true)return output({status:"account_unavailable"},403);
    const {data:verified,error:verificationError}=await scoped.rpc("workset_edge_email_verified");
    if(verificationError||verified!==true)return output({status:"email_verification_required"},403);
  } catch { return output({status:"account_unavailable"},403); }

  let payload:Record<string,unknown>;
  try{payload=await req.json()}catch{return output({status:"invalid_request"},400)}
  if(!payload||typeof payload!=="object"||Array.isArray(payload))return output({status:"invalid_request"},400);
  const kind=String(payload.kind||"");
  const relatedId=String(payload.related_id||"");
  if(!["friend_request","live_invite","program_invite"].includes(kind)||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(relatedId)){
    return output({status:"invalid_request"},400);
  }

  // Candidate is not deployed. Existing active-session/verified caller checks above remain.
  const apiKey=Deno.env.get("RESEND_API_KEY");
  const from=Deno.env.get("WORKSET_EMAIL_FROM");
  const site=Deno.env.get("WORKSET_APP_URL")||"https://aalbertsberg-dotcom.github.io/WorkoutBoard/";
  if(!apiKey||!from)return output({status:"unconfigured"});
  let page:string;
  try{
    const parsed=new URL(site);
    if(parsed.protocol!=="https:")return output({status:"unconfigured"});
    page=parsed.toString();
  }catch{return output({status:"unconfigured"})}
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const result=await processInviteEmail({
    rpc:(name:string,args:Record<string,unknown>)=>admin.rpc(name,args),
    actor:caller,kind,relatedId,from,page,
    report:(stage:string)=>console.error("workset-invite-email:",stage),
    send:async(body:Record<string,unknown>,key:string)=>{
      const response=await fetch("https://api.resend.com/emails",{
        method:"POST",
        headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":key},
        body:JSON.stringify(body),signal:AbortSignal.timeout(15000)
      });
      if(!response.ok)return false;
      const receipt=await response.json();
      return typeof receipt?.id==="string"&&receipt.id.length>0;
    }
  });
  return output({status:result.status},result.http);
});
