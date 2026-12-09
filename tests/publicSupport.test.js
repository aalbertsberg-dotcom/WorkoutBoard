import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('Public support page is independent of authentication and links from app and sign-in',()=>{
 const html=read('public/support/index.html')
 assert.match(html,/mailto:a\.aalbertsberg@gmail\.com/)
 assert.match(html,/\.\.\/android\//)
 assert.match(html,/\.\.\/icon\.svg/)
 assert.doesNotMatch(html,/<script|service_role|access_token/i)
 for(const p of ['src/App.jsx','src/MePage.jsx'])assert.match(read(p),/https:\/\/aalbertsberg-dotcom\.github\.io\/WorkoutBoard\/support\//)
})
