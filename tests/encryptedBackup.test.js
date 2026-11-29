import test from 'node:test'
import assert from 'node:assert/strict'
import {encryptAccountBackup,openAccountBackup,isEncryptedAccountBackup,
  ENCRYPTED_BACKUP_FORMAT,ENCRYPTED_BACKUP_ITERATIONS} from '../src/encryptedBackup.js'
import {mergeAccountBackup} from '../src/accountBackup.js'
import {readFileSync} from 'node:fs'

const doc={
  format:'WorkoutBoard Backup',version:3,
  exported_at:'2026-11-29T00:00:00.000Z',
  user_email:'sensitive@example.test',
  tables:{training_sessions:[{user_id:'original',title:'Secret Workout'}],nutrition_entries:[]}
}
const secret='Long backup passphrase with a space!'
test('AES-256-GCM encrypted backup round-trips and contains no readable workout data',async()=>{
  const encrypted=await encryptAccountBackup(doc,secret)
  assert.equal(encrypted.format,ENCRYPTED_BACKUP_FORMAT)
  assert.equal(encrypted.encryption,'AES-256-GCM')
  assert.equal(encrypted.derivation,'PBKDF2-HMAC-SHA256')
  assert.equal(encrypted.iterations,ENCRYPTED_BACKUP_ITERATIONS)
  assert.equal(isEncryptedAccountBackup(encrypted),true)
  const outer=JSON.stringify(encrypted)
  assert.doesNotMatch(outer,/Secret Workout|sensitive@example\.test|original/)
  assert.deepEqual(await openAccountBackup(encrypted,secret),doc)
})
test('encrypted exports use fresh salts and IVs on each run',async()=>{
  const [a,b]=await Promise.all([encryptAccountBackup(doc,secret),encryptAccountBackup(doc,secret)])
  assert.notEqual(a.salt,b.salt)
  assert.notEqual(a.iv,b.iv)
  assert.notEqual(a.payload,b.payload)
})
test('wrong password and ciphertext tampering fail closed',async()=>{
  const encrypted=await encryptAccountBackup(doc,secret)
  await assert.rejects(openAccountBackup(encrypted,'wrong password'),/Unable to unlock/)
  const p=encrypted.payload
  const altered={...encrypted,payload:(p[0]==='A'?'B':'A')+p.slice(1)}
  await assert.rejects(openAccountBackup(altered,secret),/Unable to unlock/)
})
test('rejects weak export passwords and unsupported encryption format',async()=>{
  await assert.rejects(encryptAccountBackup(doc,'short'),/between 12 and 1024/)
  const encrypted=await encryptAccountBackup(doc,secret)
  await assert.rejects(openAccountBackup({...encrypted,iterations:2},secret),/Unsupported encrypted backup/)
  await assert.rejects(openAccountBackup({...encrypted,iv:'!!!'},secret),/invalid/)
  await assert.rejects(openAccountBackup(encrypted,''),/Enter the backup password/)
})
test('legacy JSON v2 and v3 backups remain readable without a password',async()=>{
  assert.deepEqual(await openAccountBackup(doc),doc)
  assert.deepEqual(await openAccountBackup({...doc,version:2}),{...doc,version:2})
})
test('bad encrypted backup is rejected before any restore writes',async()=>{
  const encrypted=await encryptAccountBackup(doc,secret)
  let writes=0
  const client={from:()=>{writes++;return {upsert:async()=>({error:null})}}}
  await assert.rejects(async()=>{
    const decrypted=await openAccountBackup(encrypted,'not correct')
    await mergeAccountBackup(client,decrypted,{userId:'my-user'})
  },/Unable to unlock/)
  assert.equal(writes,0)
})
test('backup UI offers encrypted exports with no plaintext export fallback',()=>{
  const src=readFileSync(new URL('../src/advancedFeatures.jsx',import.meta.url),'utf8')
  const area=src.slice(src.indexOf('export function BackupRestorePanel('),src.indexOf('export function AdminDashboardSummary('))
  assert.match(area,/encryptAccountBackup\(data,backupPassword\)/)
  assert.match(area,/openAccountBackup\(JSON\.parse\(await file\.text\(\)\),backupPassword\)/)
  assert.match(area,/\.workset/)
  assert.doesNotMatch(area,/download\([^;\n]*\.json['"]/)
})
