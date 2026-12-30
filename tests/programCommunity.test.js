import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {communityCompletionPost} from '../src/communityWorkoutShare.js'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('program community is reachable from a specific program preview',()=>{
  const platform=read('src/platform.jsx')
  const app=read('src/App.jsx')
  assert.match(platform,/import ProgramCommunity from '.\/ProgramCommunity.jsx'/)
  assert.match(platform,/<ProgramCommunity key=\{preview.key\} programName=\{preview.name\}/)
  assert.match(platform,/onOpenCommunity=\{onOpenCommunity\?\(\)=>\{[^\n]*setPreviewOpen\(false\);onOpenCommunity\(\)\}:null\}/)
  assert.match(platform,/const \{planPreviewKey,\.\.\.state\}=window\.history\.state/)
  assert.match(app,/onOpenCommunity=\{\(\)=>\{setTogetherView\('feed'\);navigateTo\('together'\)\}\}/)
})
test('cohort activity looks up only shared posts for this exact program',()=>{
  const source=read('src/ProgramCommunity.jsx')
  assert.match(source,/from\('community_activity'\)/)
  assert.match(source,/\.contains\('summary',\{program:programName\}\)/)
  assert.doesNotMatch(source,/from\('training_sessions'\)/)
  assert.doesNotMatch(source,/from\('user_program_tracking'\)/)
  assert.match(source,/if\(!open\|\|!programName\|\|!session\?\.user\?\.id\)return/)
})
test('new community posts carry actual finish timestamps and workout weeks',()=>{
  const runner=read('src/productFeatures.jsx')
  const app=read('src/App.jsx')
  assert.match(runner,/communityConsent:communityCompletionConsent\(communityUser,communityProfile,!skipCommunity\)/)
  assert.match(runner,/week:planned.source_week\|\|null/)
  assert.match(runner,/completed_at:now/)
  const completed='2026-12-20T15:00:00Z'
  const row={id:'session',user_id:'member',title:'Squat Day',week:4,program:'Training',completed_at:completed,session_date:'2026-12-20'}
  const plan={workout:{tracking_program_key:'plan-1'}}
  const profile={id:'member',community_opt_in:true}
  const post=communityCompletionPost(row,profile,{bodyweight:false},plan)
  assert.equal(post.summary.program_key,'plan-1')
  assert.equal(post.summary.week,4)
  assert.equal(post.summary.completed_at,completed)
  assert.equal(communityCompletionPost(row,{...profile,community_opt_in:false},{bodyweight:false},plan),null)
  assert.match(app,/if \(complete && durableSession && communityCompletionConsent\(session.user,profile,!skipClassicCommunity\)\)/)
  assert.match(app,/program_key:'classic:'\+workoutProgramId/)
  assert.match(app,/week,\s+completed_at:now/)
})
test('community respects global opt-in controls and displays only summary metrics',()=>{
  const src=read('src/ProgramCommunity.jsx')
  assert.match(src,/sharingEnabled/)
  assert.match(src,/Together → Community/)
  assert.match(src,/estimate/i)
  assert.match(src,/row\.summary\?\.sets/)
  assert.match(src,/row\?\.summary\?\.completed_at/)
  assert.doesNotMatch(src,/select\('\*'\)/)
})
