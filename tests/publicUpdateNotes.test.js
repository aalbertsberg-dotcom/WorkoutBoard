import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {WORKSET_UPDATE_NOTES} from '../src/worksetUpdateNotes.js'
test('public journal contains curated user updates only',()=>{
 const all=WORKSET_UPDATE_NOTES.flatMap(n=>[n.title,...n.items.map(i=>i[1])]).join(' ')
 assert.doesNotMatch(all,/\b(?:admin(?:istration|istrator)?|commit|GitHub|regression|automated test|migration|schema|build identifier)\b/i)
 assert.equal(new Set(WORKSET_UPDATE_NOTES.map(n=>n.id)).size,WORKSET_UPDATE_NOTES.length)
 const page=readFileSync(new URL('../src/WhatsNewPage.jsx',import.meta.url),'utf8')
 assert.doesNotMatch(page,/__WORKSET_CHANGE_HISTORY__|__WORKSET_BUILD_ID__|github\.com/)
 assert.match(page,/See earlier updates/)
})

test('current public journal omits photo-scanning announcements',()=>{
 const all=WORKSET_UPDATE_NOTES.flatMap(n=>[n.title,...n.items.map(i=>i[1])]).join(' ')
 assert.doesNotMatch(all,/\bOCR\b|scan a whiteboard photo|scan and review whiteboard workouts/i)
 assert.equal(WORKSET_UPDATE_NOTES[0].version,JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version)
})
