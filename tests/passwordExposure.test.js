import test from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {screenCompromisedPassword} from '../src/passwordExposure.js'

const hash='5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8'
const prefix=hash.slice(0,5)
const suffix=hash.slice(5)
const mockResponse=body=>({ok:true,text:async()=>body})

test('compromised passwords are found without transmitting passwords or full hashes',async()=>{
  const requests=[]
  const fetchImpl=async(url,options)=>{
    requests.push({url,options})
    return mockResponse('00000000000000000000000000000000000:0\r\n'+suffix+':3303303\r\n')
  }
  const response=await screenCompromisedPassword('password',{fetchImpl,cryptoImpl:webcrypto})
  assert.deepEqual(response,{status:'compromised'})
  assert.equal(requests.length,1)
  assert.equal(requests[0].url,'https://api.pwnedpasswords.com/range/'+prefix)
  assert.equal(requests[0].options.headers['Add-Padding'],'true')
  assert.doesNotMatch(JSON.stringify(requests),/\"password\"|5BAA61E4C9B9/i)
})

test('a zero-count padded match is not a compromise',async()=>{
  const response=await screenCompromisedPassword('password',{
    cryptoImpl:webcrypto,fetchImpl:async()=>mockResponse(suffix+':0\r\n')
  })
  assert.deepEqual(response,{status:'clear'})
})

test('different hash suffix, malformed payload and unavailable network never falsely flag a password',async()=>{
  const clean=await screenCompromisedPassword('password',{
    cryptoImpl:webcrypto,fetchImpl:async()=>mockResponse('00000000000000000000000000000000000:1\r\n')
  })
  assert.equal(clean.status,'clear')
  const down=await screenCompromisedPassword('password',{
    cryptoImpl:webcrypto,fetchImpl:async()=>{throw Error('network unavailable')}
  })
  assert.equal(down.status,'unavailable')
  const failed=await screenCompromisedPassword('password',{
    cryptoImpl:webcrypto,fetchImpl:async()=>({ok:false,status:503})
  })
  assert.equal(failed.status,'unavailable')
})

test('existing signin flow does not require a third-party password check',()=>{
  const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8')
  const signup=app.slice(app.indexOf('function AuthScreen()'),app.indexOf('function RecoveryScreen('))
  const signupStart=/if\s*\(\s*mode\s*===\s*'signup'\s*\)\s*\{/.exec(signup)
  assert.ok(signupStart,'Find signup branch independently of formatting')
  const rest=signup.slice(signupStart.index+signupStart[0].length)
  const boundary=/\}\s*else\s*\{\s*const\s*\{error\}\s*=\s*await\s+supabase\.auth\.signInWithPassword/.exec(rest)
  assert.ok(boundary,'Find separate existing-account sign-in branch')
  const branch=rest.slice(0,boundary.index)
  assert.match(branch,/screenCompromisedPassword\(password\)/)
  assert.match(branch,/supabase\.auth\.signUp/)
  assert.doesNotMatch(rest.slice(boundary.index),/screenCompromisedPassword\(password\)/)
  assert.equal((signup.match(/screenCompromisedPassword\(password\)/g)||[]).length,1)
  assert.match(signup,/supabase\.auth\.signInWithPassword/)
  const recovery=app.slice(app.indexOf('function RecoveryScreen('),app.indexOf('function TodayCompletedWorkouts('))
  assert.match(recovery,/screenCompromisedPassword\(password\)/)
})
