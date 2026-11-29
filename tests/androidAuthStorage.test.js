import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createAndroidAuthStorage} from '../src/androidAuthStorage.js'

const makeHarness=()=>{
  const protectedMap=new Map(),plaintext=new Map()
  const calls=[]
  const bridge={
    async getItem({key}){calls.push(['read',key]);return {value:protectedMap.get(key)}},
    async setItem({key,value}){calls.push(['write',key]);protectedMap.set(key,value)},
    async removeItem({key}){calls.push(['delete',key]);protectedMap.delete(key)}
  }
  const legacyStorage={
    getItem(key){return plaintext.get(key)??null},
    removeItem(key){plaintext.delete(key)}
  }
  return {protectedMap,plaintext,bridge,legacyStorage,calls}
}

test('existing Android WebView Supabase session migrates once and removes plaintext only after verified native write',async()=>{
  const h=makeHarness(),key='sb-lplybuzlgowxeszkvtqe-auth-token'
  const session=JSON.stringify({access_token:'secret-access',refresh_token:'secret-refresh',user:{id:'test'}})
  h.plaintext.set(key,session)
  const adapter=createAndroidAuthStorage(h.bridge,{legacyStorage:h.legacyStorage})
  assert.equal(await adapter.getItem(key),session)
  assert.equal(h.protectedMap.get(key),session)
  assert.equal(h.plaintext.has(key),false)
  assert.equal(await adapter.getItem(key),session)
  assert.equal(h.calls.filter(call=>call[0]==='write').length,1)
})

test('new signins and refresh tokens write only through Keystore bridge',async()=>{
  const h=makeHarness(),key='sb-project-auth-token'
  const adapter=createAndroidAuthStorage(h.bridge,{legacyStorage:h.legacyStorage})
  await adapter.setItem(key,'new-access-and-refresh')
  assert.equal(h.protectedMap.get(key),'new-access-and-refresh')
  assert.equal(h.plaintext.has(key),false)
  assert.equal(await adapter.getItem(key),'new-access-and-refresh')
})

test('signout clears both encrypted session and any legacy plaintext copy',async()=>{
  const h=makeHarness(),key='sb-project-auth-token'
  h.protectedMap.set(key,'secure')
  h.plaintext.set(key,'stale plaintext')
  const adapter=createAndroidAuthStorage(h.bridge,{legacyStorage:h.legacyStorage})
  await adapter.removeItem(key)
  assert.equal(h.protectedMap.has(key),false)
  assert.equal(h.plaintext.has(key),false)
})

test('native write failure preserves original session and does not silently downgrade to localStorage',async()=>{
  const h=makeHarness(),key='sb-project-auth-token'
  h.plaintext.set(key,'old-session')
  h.bridge.setItem=async()=>{throw Error('keystore unavailable')}
  const adapter=createAndroidAuthStorage(h.bridge,{legacyStorage:h.legacyStorage})
  await assert.rejects(adapter.getItem(key),/keystore unavailable/)
  assert.equal(h.plaintext.get(key),'old-session')
  await assert.rejects(adapter.setItem(key,'new-session'),/keystore unavailable/)
  assert.equal(h.plaintext.get(key),'old-session')
})

test('native read failure does not silently expose or use plaintext session',async()=>{
  const h=makeHarness(),key='sb-project-auth-token'
  h.plaintext.set(key,'old-session')
  h.bridge.getItem=async()=>{throw Error('keystore locked')}
  const adapter=createAndroidAuthStorage(h.bridge,{legacyStorage:h.legacyStorage})
  await assert.rejects(adapter.getItem(key),/keystore locked/)
  assert.equal(h.plaintext.get(key),'old-session')
})

test('if native verification fails, plaintext is retained rather than losing the session',async()=>{
  const h=makeHarness(),key='sb-project-auth-token'
  h.plaintext.set(key,'old-session')
  let readCount=0
  h.bridge.getItem=async()=>({value:++readCount===1?null:'other-session'})
  const adapter=createAndroidAuthStorage(h.bridge,{legacyStorage:h.legacyStorage})
  await assert.rejects(adapter.getItem(key),/verification failed/)
  assert.equal(h.plaintext.get(key),'old-session')
})

test('Android native bridge requires AES-GCM Keystore and no-backup directory',()=>{
  const native=readFileSync(new URL('../native/android/WorksetSecureSessionPlugin.java',import.meta.url),'utf8')
  const setup=readFileSync(new URL('../scripts/prepare-android-native.mjs',import.meta.url),'utf8')
  const client=readFileSync(new URL('../src/supabase.js',import.meta.url),'utf8')
  assert.match(native,/AndroidKeyStore/)
  assert.match(native,/AES\/GCM\/NoPadding/)
  assert.match(native,/getNoBackupFilesDir/)
  assert.match(native,/AtomicFile/)
  assert.match(native,/setKeySize\(256\)/)
  assert.match(setup,/registerPlugin\(WorksetSecureSessionPlugin\.class\)/)
  assert.match(setup,/WorksetSecureSessionPlugin\.java/)
  assert.match(client,/Capacitor\.isNativePlatform\(\)/)
  assert.match(client,/Capacitor\.getPlatform\(\)==='android'/)
  assert.match(client,/auth:\{storage:androidAuthStorage\}/)
})
