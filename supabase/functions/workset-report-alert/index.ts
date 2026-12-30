import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.57.4";
import {verifyScheduledWorker,hasAnonGatewayRole} from "./worker-oidc.mjs";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const output=(status:string,http=200)=>new Response(JSON.stringify({status}),{status:http,headers:cors});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return output("invalid_request",405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const key=Deno.env.get("RESEND_API_KEY"),from=Deno.env.get("WORKSET_EMAIL_FROM");
 if(!url||!anon||!service||!key||!from)return output("unconfigured");
 // Gateway JWT verification stays enabled. The gateway receives only the public
 // anon JWT for scheduled calls; the signed GitHub identity authorizes the batch.
 const workerHeader=req.headers.get("x-workset-github-oidc");
 const auth=req.headers.get("authorization")||"";
 if(req.headers.has("x-workset-alert-worker"))return output("unauthorized",401);
 const worker=workerHeader!==null&&hasAnonGatewayRole(auth)&&await verifyScheduledWorker(workerHeader,{onReject:reason=>console.warn("report-worker identity denied: "+reason)});
 if(workerHeader!==null&&!worker){
  if(!hasAnonGatewayRole(auth))console.warn("report-worker identity denied: gateway_anon_role_required");
  return output("unauthorized",401);
 }
 let report:string|null=null,caller:string|null=null;
 if(!worker){
  const jwt=auth.replace(/^Bearer\s+/i,"");
  if(!jwt)return output("unauthorized",401);
  const scoped=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:auth}}});
  const {data:{user},error}=await scoped.auth.getUser(jwt);
  if(error||!user)return output("unauthorized",401);
  const [active,verified]=await Promise.all([scoped.rpc("workset_edge_account_active"),scoped.rpc("workset_edge_email_verified")]);
  if(active.error||verified.error||active.data!==true||verified.data!==true)return output("account_unavailable",403);
  let body:Record<string,unknown>;try{body=await req.json()}catch{return output("invalid_request",400)}
  if(typeof body.report_id!=="string"||!uuid.test(body.report_id))return output("invalid_request",400);
  report=body.report_id;caller=user.id;
 }
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 // One browser receipt or a bounded batch of oldest pending server-side alerts.
 // Never expose recipient, reporter, report ID, evidence, or provider response.
 try{
  for(let n=0;n<(worker?10:1);n++){
   const claim=crypto.randomUUID();
   const {data,error}=await admin.rpc("workset_report_alert_claim",{p_report:report,p_reporter:caller,p_claim:claim});
   if(error)return output("unavailable");
   if(!data)return output("no_pending_alert");
   if(typeof data.report_id!=="string"||!uuid.test(data.report_id)||typeof data.email!=="string")return output("unavailable");
   let sent=false;
   try{
    const response=await fetch("https://api.resend.com/emails",{
     method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"workset-report-"+data.report_id},
     body:JSON.stringify({from,to:[data.email],subject:"WorkSet: new moderation report",text:"A new Community report is waiting for review. Sign in to WorkSet and open Administration → Community reports. https://aalbertsberg-dotcom.github.io/WorkoutBoard/"}),
     signal:AbortSignal.timeout(15000),
    });
    sent=response.ok;
   }catch{/* pending for retry */}
   const done=await admin.rpc("workset_report_alert_finish",{p_report:data.report_id,p_claim:claim,p_sent:sent});
   if(done.error||done.data!==true||!sent)return output("unavailable");
   if(!worker)return output("sent");
  }
  return output("processed");
 }catch{return output("unavailable")}
});
