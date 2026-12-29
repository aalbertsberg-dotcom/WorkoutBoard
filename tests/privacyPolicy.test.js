import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const policy=JSON.parse(read('src/privacyPolicy.json'))
const html=read('public/privacy/index.html'),md=read('docs/privacy-policy-release-candidate.md')
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
test('public policy and bundled policy contain the same version and text',()=>{
 for(const s of [policy.title,policy.version,policy.date,policy.intro,...policy.sections.flatMap(section=>[section.heading,...section.paragraphs])]){
  assert.ok(html.includes(esc(s)),'public text differs: '+s.slice(0,80))
  assert.ok(md.includes(s),'document text differs: '+s.slice(0,80))
 }
})
test('policy is available before authentication, in settings, recovery and public support',()=>{
 for(const path of ['src/App.jsx','src/MePage.jsx','src/AccountAccessScreen.jsx'])assert.match(read(path),/<PrivacyPolicyLink\s*\/>/)
 assert.match(read('public/support/index.html'),/href="\.\.\/privacy\//)
 assert.match(html,/a\.aalbertsberg@gmail\.com/)
})

test('P3.6 policy accurately states dormant deletion and moderation scope',()=>{
 assert.equal(policy.version,'1.1')
 const all=policy.sections.flatMap(s=>s.paragraphs).join(' ')
 assert.match(all,/In-app account deletion is not currently enabled/)
 assert.match(all,/Individual FatSecret nutrition records.*originating device/)
 assert.match(all,/check posting status and appeal/)
 assert.match(all,/private workout is saved/)
 assert.match(all,/do not promise a fixed universal purge deadline/)
 assert.match(read('public/support/index.html'),/WorkSet%20moderation%20appeal/)
})
