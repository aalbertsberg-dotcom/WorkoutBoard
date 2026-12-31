import test from 'node:test'
import assert from 'node:assert/strict'
import {worksetBuildBase} from '../scripts/pages-base.mjs'
import {emailRedirectUrl} from '../src/nativeAuth.js'
import {readFile} from 'node:fs/promises'
test('WorkSet web hosting supports old GitHub Pages path and custom-domain root',()=>{
 const env={GITHUB_ACTIONS:'true'}
 for(const path of [undefined,'/WorkoutBoard','/WorkoutBoard/']){
  assert.equal(worksetBuildBase({...env,WORKSET_PAGES_BASE:path}),'/WorkoutBoard/')
 }
 for(const path of ['','/']){
  const base=worksetBuildBase({...env,WORKSET_PAGES_BASE:path})
  assert.equal(base,'/')
  assert.equal(emailRedirectUrl({origin:'https://workset.aalbertsberg.us',baseUrl:base}),'https://workset.aalbertsberg.us/')
 }
 assert.equal(worksetBuildBase({...env,WORKSET_NATIVE_BUILD:'true',WORKSET_PAGES_BASE:'/'}),'./')
 assert.equal(worksetBuildBase({}),'/')
 assert.throws(()=>worksetBuildBase({...env,WORKSET_PAGES_BASE:'https://untrusted.example/'}))
})
test('nutrition CORS adds only the exact WorkSet domain while retaining the old origin',async()=>{
 const source=await readFile('supabase/functions/nutrition-search/index.ts','utf8')
 const list=source.match(/const allowedOrigins = new Set\(\[([\s\S]*?)\]\)/)?.[1]
 assert.ok(list)
 const origins=Array.from(list.matchAll(/"([^"]+)"/g),m=>m[1])
 assert.ok(origins.includes('https://workset.aalbertsberg.us'))
 assert.ok(origins.includes('https://aalbertsberg-dotcom.github.io'))
 assert.ok(!origins.includes('*'))
})
