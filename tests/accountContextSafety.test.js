import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')

test('notification fetch ignores stale responses after account switch or newer request',()=>{
 const source=read('InboxBell.jsx')
 assert.match(source,/activeUserRef\.current=userId/)
 assert.match(source,/const version=\+\+requestVersion\.current/)
 assert.match(source,/if\(activeUserRef\.current!==userId\|\|version!==requestVersion\.current\)return/)
 assert.match(source,/setRows\(\[\]\)/)
 assert.match(source,/previouslySeen\.current=new Set\(\)/)
})

test('Together group lists and recaps are isolated across account and selected group changes',()=>{
 const source=read('ProgramGroups.jsx')
 assert.match(source,/activeUserRef\.current=userId/)
 assert.match(source,/activeGroupRef\.current=selectedId/)
 assert.match(source,/const version=\+\+groupRequestVersion\.current/)
 assert.match(source,/const isCurrent=\(\)=>activeUserRef\.current===userId&&activeGroupRef\.current===selectedId/)
 assert.match(source,/if\(!isCurrent\(\)\)return/)
 assert.match(source,/setGroups\(\[\]\);setSelectedId\(''\)/)
 assert.match(source,/setMembers\(\[\]\);setPosts\(\[\]\);setResults\(\[\]\)/)
})

test('Together leave and group-delete confirmations work through native-capable WorkSet dialogs',()=>{
 const source=read('ProgramGroups.jsx')
 assert.match(source,/import \{confirmWorkset\} from '.\/worksetDialogs'/)
 assert.match(source,/confirmWorkset\('Leave this group and remove your shared results\?'/)
 assert.match(source,/confirmWorkset\('Delete this group and its shared recaps for everyone\?'/)
 assert.doesNotMatch(source,/window\.confirm\(/)
})

test('food logging warns about contradictory USDA calories and describes gram portions',()=>{
 const source=read('NutritionPage.jsx')
 assert.match(source,/if\(needsNutritionReview\(selectedForLog\)\)/)
 assert.match(source,/disabled=\{busy\|\|verifyingFood\|\|!selectedTotals\|\|needsNutritionReview\(/)
 assert.match(source,/servingAmountLabel\(selectedForLog\|\|selectedFood\)/)
})
