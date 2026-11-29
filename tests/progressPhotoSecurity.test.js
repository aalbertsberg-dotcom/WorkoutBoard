import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {prepareProgressPhoto} from '../src/progressPhotoSecurity.js'

const uid='11111111-2222-4333-8444-555555555555'
const uuid='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const file=(type,bytes,size=bytes.length)=>({
  type,size,
  name:'very-personal-name-or-location.jpg',
  slice:(_a,end)=>({arrayBuffer:async()=>Uint8Array.from(bytes.slice(0,end)).buffer})
})
const png=[137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]
const jpeg=[0xff,0xd8,0xff,0xe0,0,0,0,0,0,0,0,0,0,0,0,0]
const webp=[82,73,70,70,0,0,0,0,87,69,66,80,0,0,0,0]

test('validated progress photos receive random paths without original filename or location',async()=>{
  const opts={uuid:()=>uuid,now:()=>123456}
  for(const [type,header,suffix] of [['image/jpeg',jpeg,'.jpg'],['image/png',png,'.png'],['image/webp',webp,'.webp']]){
    const data=await prepareProgressPhoto(file(type,header),uid,opts)
    assert.equal(data.path,uid+'/123456-'+uuid+suffix)
    assert.equal(data.contentType,type)
    assert.doesNotMatch(data.path,/very-personal-name|location/)
  }
})
test('progress upload refuses unsupported MIME, fake image contents, oversized or empty files',async()=>{
  const opts={uuid:()=>uuid,now:()=>123456}
  await assert.rejects(prepareProgressPhoto(file('image/svg+xml',png),uid,opts),/JPEG, PNG or WebP/)
  await assert.rejects(prepareProgressPhoto(file('image/jpeg',png),uid,opts),/does not match/)
  await assert.rejects(prepareProgressPhoto(file('image/png',png,10485761),uid,opts),/smaller than 10 MB/)
  await assert.rejects(prepareProgressPhoto(file('image/png',png,0),uid,opts),/smaller than 10 MB/)
  await assert.rejects(prepareProgressPhoto(file('image/png',png),'unknown-user',opts),/Sign in/)
})
test('photo upload UI verifies database insertion and offers owner-scoped deletion',()=>{
  const source=readFileSync(new URL('../src/advancedFeatures.jsx',import.meta.url),'utf8')
  const i=source.indexOf('export function AdvancedProgressCenter(')
  const j=source.indexOf('export function PlannedWorkoutTools(',i)
  const panel=source.slice(i,j)
  assert.match(panel,/prepareProgressPhoto\(file,session\?\.user\?\.id\)/)
  assert.match(panel,/if\(dbError\)/)
  assert.match(panel,/await storage\.remove\(\[path\]\)/)
  assert.match(panel,/confirmWorkset\('Delete this progress photo permanently/)
  assert.match(panel,/\.eq\('user_id',session\.user\.id\)\.select\('id'\)/)
  assert.match(panel,/Photo NOT saved/)
})

test('Body & Photos is one top-level Progress destination, not a nested History gallery',()=>{
  const progress=readFileSync(new URL('../src/platform.jsx',import.meta.url),'utf8')
  const gallery=readFileSync(new URL('../src/advancedFeatures.jsx',import.meta.url),'utf8')
  assert.match(progress,/Body & Photos/)
  const body=progress.slice(progress.indexOf("{progressSection==='Weight & Measurements'"),progress.indexOf("{progressSection==='History'"))
  assert.match(body,/<AdvancedProgressCenter session=\{session\} photoOnly\/>/)
  const history=progress.slice(progress.indexOf("{progressSection==='History'"),progress.indexOf("{progressSection==='History'")+2500)
  assert.match(history,/<AdvancedProgressCenter session=\{session\}\/>/)
  assert.match(gallery,/!\s*photoOnly&&<div className="segmented advanced-tabs">/)
  assert.match(gallery,/\['History','Records','Month','Milestones','Equipment'\]/)
})
test('gallery photo is clickable for a full-size private modal with Close, and delete remains separate',()=>{
  const source=readFileSync(new URL('../src/advancedFeatures.jsx',import.meta.url),'utf8')
  const panel=source.slice(source.indexOf('export function AdvancedProgressCenter('),source.indexOf('export function PlannedWorkoutTools('))
  assert.match(panel,/className="photo-thumbnail"/)
  assert.match(panel,/onClick=\{\(\)=>setPreviewPhoto\(p\)\}/)
  assert.match(panel,/<DialogPortal label="View progress photo"/)
  assert.match(panel,/className="workset-photo-viewer"/)
  assert.match(panel,/onClick=\{\(\)=>setPreviewPhoto\(null\)\}>Close/)
  assert.match(panel,/onClick=\{\(\)=>deletePhoto\(p\)\}/)
})
