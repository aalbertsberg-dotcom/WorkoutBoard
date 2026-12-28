# Local controlled provider -> actual SMTP delivery to disposable Mailpit.
# No credentials, external DNS destinations, or real email; fixed .invalid addresses.
import json, smtplib, os, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from email.message import EmailMessage
lock=threading.Lock()
records={}
calls=[]
mode="ok"
smtp_host=os.environ["MAIL_SINK_SMTP_HOST"]
assert smtp_host.startswith("supabase_")
class H(BaseHTTPRequestHandler):
 def log_message(self,*args): pass
 def reply(self,status,obj):
  raw=json.dumps(obj).encode()
  self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
 def do_GET(self):
  if self.path!="/state":return self.reply(404,{})
  with lock:return self.reply(200,{"records":list(records.values()),"calls":calls})
 def do_POST(self):
  global mode
  try:
   payload=json.loads(self.rfile.read(int(self.headers.get("Content-Length","0"))))
  except Exception:return self.reply(400,{})
  with lock:
   if self.path=="/mode":
    if payload.get("mode") not in ("ok","reject","ambiguous"):return self.reply(400,{})
    mode=payload["mode"];return self.reply(200,{"ok":True})
   if self.path!="/emails":return self.reply(404,{})
   key=self.headers.get("Idempotency-Key","")
   if self.headers.get("Authorization")!="Bearer synthetic-only" or not key.startswith("workset-invite/"):return self.reply(403,{})
   if payload.get("from")!="workset@example.invalid" or payload.get("to")!=["recipient@example.invalid"]:return self.reply(400,{})
   calls.append(key)
   if key in records:
    if records[key]["payload"]!=payload:return self.reply(409,{})
    return self.reply(200,{"id":records[key]["id"]})
   if mode=="reject":return self.reply(503,{})
   msg=EmailMessage();msg["From"]=payload["from"];msg["To"]=payload["to"][0];msg["Subject"]=payload["subject"];msg["X-WorkSet-Test-Key"]=key
   msg.set_content("Synthetic WorkSet invitation");msg.add_alternative(payload["html"],subtype="html")
   try:
    with smtplib.SMTP(smtp_host,1025,timeout=10) as smtp:
     smtp.send_message(msg)
   except Exception:return self.reply(502,{})
   record={"id":"synthetic-"+str(len(records)+1),"key":key,"payload":payload}
   records[key]=record
   if mode=="ambiguous":return self.reply(503,{})
   return self.reply(200,{"id":record["id"]})
ThreadingHTTPServer(("0.0.0.0",8787),H).serve_forever()
