import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import sharp from 'sharp'

test('App Store capture validator rejects incomplete, wrong-size and transparent captures',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'workset-asset-test-'))
 const group=path.join(root,'iphone-medium')
 const stems=['01-today','02-active-workout','03-plan','04-progress','05-food-water','06-together']
 const check=(...extra)=>spawnSync(process.execPath,['scripts/verify-app-store-assets.mjs',root,...extra],{encoding:'utf8'})
 try{
  await mkdir(group)
  assert.notEqual(check().status,0)
  // Solid-color synthetic images are validation fixtures ONLY, never listing screenshots.
  const sample=await sharp({create:{width:1179,height:2556,channels:3,background:'#111111'}}).png().toBuffer()
  for(const stem of stems)await writeFile(path.join(group,stem+'.png'),sample)
  const valid=check()
  assert.equal(valid.status,0,valid.stderr)
  assert.notEqual(check('--ipad').status,0)
  const target=path.join(group,stems[0]+'.png')
  await writeFile(target,await sharp({create:{width:390,height:844,channels:3,background:'#111111'}}).png().toBuffer())
  assert.notEqual(check().status,0)
  await writeFile(target,await sharp({create:{width:1179,height:2556,channels:4,background:{r:0,g:0,b:0,alpha:0.5}}}).png().toBuffer())
  assert.notEqual(check().status,0)
 }finally{await rm(root,{recursive:true,force:true})}
})
