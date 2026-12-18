import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8')
const nutrition=readFileSync(new URL('../src/NutritionPage.jsx',import.meta.url),'utf8')

test('an explicit SIGNED_OUT never restores a locally cached session while offline',()=>{
  const segment=app.slice(app.indexOf("supabase.auth.onAuthStateChange("),app.indexOf("return () => {\n      mounted=false",app.indexOf("supabase.auth.onAuthStateChange(")))
  assert.match(segment,/if\(event==='SIGNED_OUT'\)\{[\s\S]*?clearOfflineSession\(\)[\s\S]*?setSession\(null\)[\s\S]*?return/)
  assert.doesNotMatch(segment,/if\(event==='SIGNED_OUT'&&navigator\.onLine\)/)
})
test('auth startup cannot overwrite a new account or completed sign-out with a stale session',()=>{
  const segment=app.slice(app.indexOf("supabase.auth.getSession()"),app.indexOf("return () => {\n      mounted=false",app.indexOf("supabase.auth.getSession()")))
  assert.match(app,/let authRevision=0/)
  assert.match(segment,/if\(!mounted\|\|authRevision!==0\)return/g)
  assert.match(segment,/authRevision\+\+/)
  assert.match(segment,/navigator\.onLine===false\|\|isOfflineError\(error\)/)
})
test('WorkSet sign out is scoped to this device and displays a failure if it cannot finish',()=>{
  assert.match(app,/onSignOut=\{async\(\)=>\{[\s\S]*?signOut\(\{scope:'local'\}\)/)
  assert.match(app,/noticeWorkset\('Sign out could not finish\./)
})
test('food and water refreshes cannot replace newer locally saved results',()=>{
  const start=nutrition.indexOf('  const save=async(bucket,row,observedRow=null)=>')
  const end=nutrition.indexOf('  useEffect(()=>{',start)
  const save=nutrition.slice(start,end)
  assert.ok(start>0&&end>start)
  assert.match(save,/\+\+newest\.current;[\s\S]*?upsertOfflineFirst\(/)
  assert.match(save,/diaryBaseRevision\(observedRow\)/)
  assert.match(save,/upsertOfflineFirst\(supabase,\{userId,table,payload,onConflict:id,baseRevision,/)
  assert.match(save,/if\(activeUser\.current!==userId\)return false;[\s\S]*?\+\+newest\.current;[\s\S]*?writeOfflineState\(/)
  assert.match(nutrition,/sequence!==newest\.current\|\|activeUser\.current!==userId/)
})

test('visible online sync errors provide an accessible manual Retry without removing pending edits',()=>{
  const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8')
  assert.match(app,/window\.addEventListener\('workset:retry-offline-sync',onManualRetry\)/)
  assert.match(app,/window\.removeEventListener\('workset:retry-offline-sync',onManualRetry\)/)
  assert.match(app,/offlineStatus\.online&&!offlineStatus\.syncing&&\(offlineStatus\.pending>0\|\|offlineStatus\.error\)/)
  assert.match(app,/aria-label="Retry syncing saved WorkSet changes"/)
  assert.match(css,/\.offline-status-toast \.offline-retry-button/)
})
