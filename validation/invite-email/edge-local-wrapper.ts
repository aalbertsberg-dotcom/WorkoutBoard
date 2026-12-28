// TEST ONLY. Do not deploy this wrapper or the synthetic environment.
const originalFetch=globalThis.fetch.bind(globalThis);
if(Deno.env.get("WORKSET_LOCAL_INVITE_TEST")!=="true" || Deno.env.get("RESEND_API_KEY")!=="synthetic-only" || Deno.env.get("WORKSET_EMAIL_FROM")!=="workset@example.invalid") throw Error("Local mail safety gate");
const localOrigin=new URL(Deno.env.get("SUPABASE_URL")||"").origin;
if(!/^http:\/\/(kong|supabase_kong_workset-invite-integration|127\.0\.0\.1|localhost)(:\d+)?$/.test(localOrigin))throw Error("Nonlocal Supabase refused");
globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
 const url=new URL(input instanceof Request?input.url:String(input));
 if(url.href==="https://api.resend.com/emails"){
   if(!init||init.method!=="POST")throw Error("Unexpected provider method");
   return originalFetch("http://workset-invite-sink:8787/emails",{...init,redirect:"error"});
 }
 if(url.origin!==localOrigin)throw Error("Nonlocal runtime network request refused");
 return originalFetch(input,init);
}) as typeof fetch;
await import("./candidate.ts");
