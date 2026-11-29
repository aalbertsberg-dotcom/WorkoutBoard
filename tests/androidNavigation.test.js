import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {androidBackAction} from '../src/androidNavigation.js'

test('Android Back protects an active workout instead of exiting',()=>{
  assert.equal(androidBackAction({activeWorkout:true,depth:4}), 'confirm-workout-exit')
  assert.equal(androidBackAction({activeWorkout:true,tab:'today'}), 'confirm-workout-exit')
})
test('Android Back closes dialogs and drilldowns before navigating',()=>{
  assert.equal(androidBackAction({deleteDialog:true,depth:3}), 'close-delete-dialog')
  assert.equal(androidBackAction({historyDetail:true,depth:1}), 'close-history-detail')
  assert.equal(androidBackAction({completion:true}), 'close-completion')
  assert.equal(androidBackAction({overlay:true}), 'close-overlay')
  assert.equal(androidBackAction({preview:true}), 'close-preview')
})
test('Android Back navigates toward Today and requires confirmation before exiting',()=>{
  assert.equal(androidBackAction({depth:2,tab:'history'}), 'history-back')
  assert.equal(androidBackAction({tab:'together'}), 'go-today')
  assert.equal(androidBackAction({tab:'today'}), 'confirm-app-exit')
  assert.equal(androidBackAction({tab:'me'}), 'go-today')
  assert.equal(androidBackAction({tab:'today',depth:2}), 'history-back')
})

test('Exit confirmation is shown only for Android root Back, and leaving is explicit',()=>{
  const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8')
  const backHandler=app.slice(app.indexOf('androidBackHandlerRef.current=()=>'),app.indexOf('  useEffect(()=>{',app.indexOf('androidBackHandlerRef.current=()=>')))
  assert.match(backHandler,/case 'confirm-app-exit':/)
  assert.match(backHandler,/androidExitPromptOpenRef\.current=true/)
  assert.match(backHandler,/title:'Exit WorkSet\?'/)
  assert.match(backHandler,/cancelLabel:'Stay'/)
  assert.match(backHandler,/confirmLabel:'Exit WorkSet'/)
  assert.match(backHandler,/if\(confirmed\)return NativeApp\.exitApp\(\)/)
  assert.doesNotMatch(backHandler,/NativeApp\.minimizeApp\(/)
  // DialogPortal already uses a cancelable Android Back event; root must
  // return before triggering the exit prompt when another modal consumes Back.
  assert.match(backHandler,/if\(!window\.dispatchEvent\(nestedBack\)\)return/)
  // Active workouts and other drill-ins retain their existing navigation actions.
  for(const action of ['confirm-workout-exit','history-back','close-preview','close-overlay','go-today'])
    assert.match(backHandler,new RegExp("case '"+action+"':"))
})

test('Capacitor Android app Back plugin must be enabled in the packaged config',()=>{
  const config=JSON.parse(readFileSync(new URL('../capacitor.config.json',import.meta.url),'utf8'))
  assert.equal(config.plugins?.App?.disableBackButtonHandler,false,
    'Native App backButton listener must be enabled; otherwise Android exits before the React confirmation')
  const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8')
  assert.match(app,/NativeApp\.addListener\('backButton'/)
  assert.match(app,/case 'confirm-app-exit':/)
  assert.match(app,/if\(confirmed\)return NativeApp\.exitApp\(\)/)
})
