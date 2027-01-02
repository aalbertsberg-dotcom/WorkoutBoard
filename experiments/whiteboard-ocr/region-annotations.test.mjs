import test from 'node:test'
import assert from 'node:assert/strict'
import {detectEnclosedMarks,annotationReading} from './region-annotations.mjs'
function raster({ring=true,gap=0,ink=true}={}){
 const width=180,height=180,rgb=new Uint8Array(width*height*3).fill(245)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const d=Math.hypot(x-90,y-90)
  if((ring&&d>=54&&d<=58&&!(y<90&&Math.abs(x-90)<gap))||(ink&&((x>=78&&x<=103&&y>=67&&y<=72)||(x>=96&&x<=101&&y>=72&&y<=108))))rgb.fill(15,(y*width+x)*3,(y*width+x)*3+3)
 }
 return {width,height,rgb}
}
test('closed and slightly broken outlines propose independent interior without editing pixels',()=>{
 for(const gap of [0,2]){
  const im=raster({gap}),before=im.rgb.slice(),result=detectEnclosedMarks(im)
  assert.equal(result.proposals.length,1)
  const p=result.proposals[0]
  assert.ok(p.x0<=78&&p.x1>103&&p.y0<=67&&p.y1>108)
  assert.ok(p.x0>p.outline.x0&&p.x1<p.outline.x1&&p.y0>p.outline.y0&&p.y1<p.outline.y1)
  assert.equal(p.requiresReview,true)
  assert.deepEqual(im.rgb,before)
 }
})
test('empty outline, unmarked glyph and wide gap do not create a proposal',()=>{
 for(const options of [{ink:false},{ring:false},{gap:14}])assert.equal(detectEnclosedMarks(raster(options)).proposals.length,0)
})
test('annotation results remain separate, including punctuation and nonnumeric readings',()=>{
 const p={requiresReview:true}
 for(const [text,numeric] of [['6!',true],['5',true],['III',false],['note',false],['',false]]){
  const r=annotationReading(p,{text,confidence:.99})
  assert.equal(r.rawText,text);assert.equal(r.possibleNumericResult,numeric);assert.equal(r.requiresReview,true);assert.equal(r.applyToWorkout,false)
 }
 assert.throws(()=>annotationReading({}, {text:'5'}))
})
