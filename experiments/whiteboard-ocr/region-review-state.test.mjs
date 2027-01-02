import test from 'node:test'
import assert from 'node:assert/strict'
import {startReview,editReview,confirmRegion,reviewedPreview} from './region-review-state.mjs'
const report={requiresReview:true,regions:[
 {id:'left',kind:'workout',text:'5 ROWS',alternate:'6 ROWS',requiresReview:true},
 {id:'result',kind:'annotation',text:'7!',alternate:'7',requiresReview:true}]}
test('every region must be explicitly checked and annotations remain separate',()=>{
 let s=startReview(report)
 assert.equal(reviewedPreview(s),null)
 s=confirmRegion(s,'left',true);assert.equal(reviewedPreview(s),null)
 s=confirmRegion(s,'result',true)
 assert.deepEqual(reviewedPreview(s),{workoutText:'5 ROWS',annotations:[{id:'result',text:'7!'}],localPreviewOnly:true})
 s=editReview(s,'left','6 ROWS')
 assert.equal(reviewedPreview(s),null);assert.equal(s.regions[0].raw,'5 ROWS')
 s=confirmRegion(s,'left',true)
 assert.equal(reviewedPreview(s).workoutText,'6 ROWS')
})
test('no empty workout or annotation-only preview',()=>{
 let s=startReview(report);s=editReview(s,'left',' ')
 s=confirmRegion(confirmRegion(s,'left',true),'result',true)
 assert.equal(reviewedPreview(s),null)
 assert.throws(()=>startReview({...report,requiresReview:false}))
 assert.throws(()=>startReview({...report,regions:[report.regions[0],report.regions[0]]}))
})
