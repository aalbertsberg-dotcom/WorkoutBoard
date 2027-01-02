import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewAlternatives,suggestColumns,annotationHints,extractSelectedRegions} from './region-review.mjs'
const read=(text,confidence=.97)=>({text,confidence})
const box=(x,y,w,h)=>({quad:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]})
test('numeric and notation differences preserve both raw readings',()=>{
 const result=reviewAlternatives(read('5 x 115 @ 60%'),read('5 x 175 @ 60'))
 assert.deepEqual(result.reasons,['text-disagreement','numeric-disagreement','notation-disagreement'])
 assert.equal(result.axis.text,'5 x 115 @ 60%')
 assert.equal(result.rectified.text,'5 x 175 @ 60')
 assert.equal(result.requiresReview,true)
})
test('matching readings do not certify correctness',()=>{
 const result=reviewAlternatives(read('5X115'),read('5 x 115'))
 assert.equal(result.needsAttention,false)
 assert.equal(result.requiresReview,true)
 assert.equal(reviewAlternatives(read('10',.5),read('10')).needsAttention,true)
 assert.ok(reviewAlternatives(read(''),read('')).reasons.includes('empty-reading'))
 assert.ok(reviewAlternatives(read('111'),read('III')).reasons.includes('possible-tally'))
})
test('multiple columns are proposed without dropping a spanning heading',()=>{
 const boxes=[box(15,10,365,30),...Array.from({length:4},(_,i)=>box(20,70+i*45,85,30)),...Array.from({length:4},(_,i)=>box(230,70+i*45,90,30))]
 const result=suggestColumns(boxes,400,300)
 assert.equal(result.columns.length,2)
 assert.deepEqual(result.columns.map(c=>c.indices),[[1,2,3,4],[5,6,7,8]])
 assert.deepEqual(result.unassigned,[0])
 assert.equal(result.requiresConfirmation,true)
 assert.equal(suggestColumns(boxes.slice(0,5),400,300).columns.length,0)
})
test('annotation hints are geometric suggestions not text classification',()=>{
 assert.deepEqual(annotationHints(box(5,5,4,20).quad),['possible-vertical-mark'])
 assert.deepEqual(annotationHints(box(5,5,20,20).quad),['inspect-isolated-mark'])
 assert.deepEqual(annotationHints(box(5,5,80,20).quad),[])
})
test('explicit column crops preserve pixel identity and selection order',()=>{
 const im={width:4,height:3,rgb:Uint8Array.from({length:36},(_,i)=>i)}
 const regions=[{id:'right',x0:2,y0:0,x1:4,y1:3},{id:'left',x0:0,y0:0,x1:2,y1:3}]
 const out=extractSelectedRegions(im,regions)
 assert.deepEqual(out.map(r=>r.id),['right','left'])
 assert.deepEqual([...out[0].rgb],[6,7,8,9,10,11,18,19,20,21,22,23,30,31,32,33,34,35])
 assert.throws(()=>extractSelectedRegions(im,[regions[0],{...regions[1],x1:3}]))
 assert.throws(()=>extractSelectedRegions(im,[{...regions[0],x1:5}]))
})


test('only explicitly owned whole rasters may be transferred without a copy',()=>{
 const im={width:4,height:3,rgb:Uint8Array.from({length:36},(_,i)=>i)}
 const selection={id:'board',x0:0,y0:0,x1:4,y1:3}
 const retained=extractSelectedRegions(im,[selection])[0]
 assert.notEqual(retained.rgb.buffer,im.rgb.buffer)
 const owned=extractSelectedRegions(im,[selection],{consumeFullRegion:true})[0]
 assert.equal(owned.rgb.buffer,im.rgb.buffer)
 const expected=[...im.rgb]
 const det=structuredClone(owned,{transfer:[owned.rgb.buffer]})
 assert.equal(im.rgb.byteLength,0)
 assert.deepEqual([...det.rgb],expected)
 const rec=structuredClone(det,{transfer:[det.rgb.buffer]})
 assert.equal(det.rgb.byteLength,0)
 assert.deepEqual([...rec.rgb],expected)
 assert.deepEqual([...retained.rgb],expected)
 const partial=extractSelectedRegions({width:4,height:3,rgb:retained.rgb},[{...selection,x1:2}],{consumeFullRegion:true})[0]
 assert.notEqual(partial.rgb.buffer,retained.rgb.buffer)
})
