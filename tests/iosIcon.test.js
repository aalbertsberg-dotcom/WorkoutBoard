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
    let lime=0,blue=0,white=0
    for(let i=0;i<data.length;i+=info.channels){
      const [r,g,b]=[data[i],data[i+1],data[i+2]]
      if(g>200&&r>110&&r<190&&b<60)lime++
      if(b>230&&g>65&&g<160&&r<50)blue++
      if(r>235&&g>235&&b>235)white++
    }
    assert.ok(lime>5000,'Owner-selected lime final W stroke must be visible')
    assert.ok(blue>5000,'Owner-selected electric-blue accent must be visible')
    assert.ok(white>5000,'White custom W must be visible')
    // Verify the selected mark, not just the palette: white left, blue inner
    // accent, lime final rising stroke, and clean navy above the mark.
    const pixel=(x,y)=>Array.from(data.subarray((y*1024+x)*3,(y*1024+x)*3+3))
    assert.deepEqual(pixel(220,410),[248,250,252])
    assert.deepEqual(pixel(635,410),[15,108,255])
    assert.deepEqual(pixel(780,390),[163,255,18])
    assert.deepEqual(pixel(512,180),[11,18,32])
    await prepareIosIcon('public/icon.svg',dir)
    assert.deepEqual(await readFile(join(dir,catalog.images[0].filename)),image)
  } finally {await rm(dir,{recursive:true,force:true})}
})
