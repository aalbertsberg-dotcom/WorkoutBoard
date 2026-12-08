import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { prepareIosIcon } from '../scripts/prepare-ios-icon.mjs'

test('iOS icon replaces default assets with deterministic opaque official branding',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'workset-ios-icon-'))
  try {
    await writeFile(join(dir,'placeholder.png'),'default')
    await prepareIosIcon('public/icon.svg',dir)
    assert.deepEqual((await readdir(dir)).sort(),['Contents.json','WorkSet-AppIcon-1024.png'])
    const catalog=JSON.parse(await readFile(join(dir,'Contents.json'),'utf8'))
    assert.deepEqual(catalog.images,[{filename:'WorkSet-AppIcon-1024.png',idiom:'universal',platform:'ios',size:'1024x1024'}])
    const image=await readFile(join(dir,catalog.images[0].filename))
    const meta=await sharp(image).metadata()
    assert.equal(meta.width,1024);assert.equal(meta.height,1024)
    assert.equal(meta.hasAlpha,false);assert.equal(meta.channels,3)
    const {data,info}=await sharp(image).raw().toBuffer({resolveWithObject:true})
    let lime=0
    for(let i=0;i<data.length;i+=info.channels)if(data[i+1]>150&&data[i]<190&&data[i+2]<100)lime++
    assert.ok(lime>5000,'Existing green WorkSet logo mark must be visible')
    await prepareIosIcon('public/icon.svg',dir)
    assert.deepEqual(await readFile(join(dir,catalog.images[0].filename)),image)
  } finally {await rm(dir,{recursive:true,force:true})}
})
