import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
for(const [name,firstSideEffect] of [
 ['nutrition-search','if (!takeSlot(data.user.id))'],
 ['workset-invite-email','const admin=createClient(url,service,']
]){
 test(name+' verifies a current account before provider or privileged operations',()=>{
  const source=read('supabase/functions/'+name+'/index.ts')
  const handler=source.slice(source.indexOf('Deno.serve('))
  const verify=handler.indexOf('.auth.getUser(jwt)')
  const gate=handler.indexOf('.rpc("workset_edge_account_active")')
  const sideEffect=handler.indexOf(firstSideEffect)
  assert.ok(verify>=0&&gate>verify&&sideEffect>gate)
  assert.match(handler.slice(verify,gate),/Authorization:\s*`Bearer \$\{jwt\}`/)
  assert.match(handler.slice(gate,sideEffect),/gateError\s*\|\|\s*active\s*!==\s*true/)
 })
}
test('Edge account status is invoker-only and requires a signed-in caller',()=>{
 const sql=read('supabase/staging/edge-account-access.sql')
 assert.match(sql,/security invoker set search_path=''/i)
 assert.match(sql,/auth\.uid\(\) is not null and workset_deletion_gate\.current_account_active\(\)/)
 assert.match(sql,/revoke all on function public\.workset_edge_account_active\(\) from public,anon,authenticated,service_role;/)
 assert.match(sql,/grant execute on function public\.workset_edge_account_active\(\) to authenticated;/)
})


test('invite delivery requires server-verified email before privileged operations',()=>{
 const source=read('supabase/functions/workset-invite-email/index.ts')
 const gate=source.indexOf('.rpc("workset_edge_email_verified")')
 const privileged=source.indexOf('const admin=createClient(url,service,')
 assert.ok(gate>=0&&privileged>gate)
 assert.match(source.slice(gate,privileged),/verificationError\|\|verified!==true/)
})
