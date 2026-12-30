import test from 'node:test'
import assert from 'node:assert/strict'
import {orderBoardRead,boardReadCandidate,chooseBoardRead,needsBoardLineRead,isFragmentedBoardRead,isUnreliableBoardRead,choosePreparedBoardRead,needsExplicitBoardReview} from '../src/whiteboardReadingOrder.js'
const line=(text,x0,y0,x1,y1)=>({text,bbox:{x0,y0,x1,y1}})
const data=(text,lines,confidence=80)=>({text,confidence,blocks:[{paragraphs:[{lines}]}]})
test('OCR geometry restores top to bottom single-column order and keeps wrapped text intact',()=>{
 const result=orderBoardRead(data('REST\n30 SEC\n12 ROWS\n8 PUSH UPS\n',[
  line('REST',10,110,100,130),line('30 SEC',35,145,120,165),
  line('12 ROWS',10,10,150,30),line('8 PUSH UPS',10,60,180,80)
 ]))
 assert.equal(result.text,'12 ROWS\n8 PUSH UPS\nREST\n30 SEC')
 assert.equal(result.rawText,'REST\n30 SEC\n12 ROWS\n8 PUSH UPS\n')
 assert.equal(result.ordered,true)
})
test('adjacent same-row fragments may join but uncertain digits are never corrected',()=>{
 const result=orderBoardRead(data('7O\nDB ROWS\n8 PUSH UPS',[
  line('DB ROWS',45,10,160,30),line('7O',10,10,35,30),line('8 PUSH UPS',10,50,180,70)
 ]))
 assert.equal(result.text,'7O DB ROWS\n8 PUSH UPS')
})
test('ambiguous columns, missing tokens, and overlapping boxes retain exact raw OCR',()=>{
 const raw='7O ROWS\n8 PUSH UPS'
 for(const lines of [
  [line('8 PUSH UPS',400,10,550,30),line('7O ROWS',10,10,120,30)],
  [line('70 ROWS',10,10,120,30),line('8 PUSH UPS',10,50,180,70)],
  [line('7O ROWS',10,10,120,30),line('8 PUSH UPS',15,12,180,32)]
 ])assert.equal(orderBoardRead(data(raw,lines)).text,raw)
})
test('candidate selection never synthesizes a mixture or silently repairs conflicting numbers',()=>{
 const a=boardReadCandidate({text:'7O ROWS\n8 PUSH UPS',confidence:63},'a')
 const b=boardReadCandidate({text:'70 ROWS\n6 PUSH UPS',confidence:81},'b')
 assert.deepEqual(chooseBoardRead(a,b),{selected:b,alternate:a})
 const short=boardReadCandidate({text:'ROWS',confidence:99},'short')
 assert.equal(chooseBoardRead(a,short).selected,a)
 assert.equal(chooseBoardRead(a,null).selected,a)
 assert.equal(chooseBoardRead(boardReadCandidate({text:'',confidence:0},'empty'),b).selected,b)
})

test('enhanced disagreement triggers raw-line verification even with high aggregate confidence',()=>{
 const a=boardReadCandidate({text:'12 ROWS\n8g PUSH UPS\nREST\n30 SEC',confidence:86},'contrast-sparse')
 const b=boardReadCandidate({text:'12 ROWS\n3 FUSE URS\nREST\nzl SEE',confidence:52},'lighting-block')
 const selected=chooseBoardRead(a,b).selected
 assert.equal(selected,a)
 assert.equal(needsBoardLineRead(selected,a,b,{enhanced:true}),true)
 assert.equal(needsBoardLineRead(selected,a,b),false)
 // A third independent read is selected only by the existing generic
 // confidence and coverage rule; the competing repetition is not edited.
 const line=boardReadCandidate({text:'12 ROWS\n8 PUSH UPS\nREST\n30 SEC',confidence:95.75},'lighting-raw-lines')
 assert.deepEqual(chooseBoardRead(selected,line),{selected:line,alternate:a})
 assert.equal(a.text,'12 ROWS\n8g PUSH UPS\nREST\n30 SEC')
})
test('agreeing confident readings avoid extra work, and weak readings still qualify',()=>{
 const first=boardReadCandidate({text:'10 ROWS\n4 PRESS',confidence:94},'first')
 const same=boardReadCandidate({text:'10 ROWS\n\n4 PRESS\n',confidence:92},'second')
 assert.equal(needsBoardLineRead(first,first,same,{enhanced:true}),false)
 assert.equal(needsBoardLineRead(first,first,null,{enhanced:true}),false)
 const weak=boardReadCandidate({text:'10 ROWS\n4 PRESS',confidence:61},'weak')
 assert.equal(needsBoardLineRead(weak,weak,same),true)
 const reordered=boardReadCandidate({text:'4 PRESS\n10 ROWS',confidence:94},'reordered')
 assert.equal(needsBoardLineRead(first,first,reordered,{enhanced:true}),true)
 const empty=boardReadCandidate({text:'',confidence:0},'empty')
 assert.equal(needsBoardLineRead(first,first,empty,{enhanced:true}),true)
})

test('fragmented high-confidence garbage is flagged; numeric strength rows are not fragments',()=>{
 const broken=boardReadCandidate({text:'il\nit\nhi\ni\nif\n|',confidence:89},'broken')
 const valid=boardReadCandidate({text:'Squat\n135\n185\n225',confidence:80},'valid')
 assert.equal(isFragmentedBoardRead(broken),true)
 assert.equal(isUnreliableBoardRead(broken),true)
 assert.equal(isUnreliableBoardRead(valid),false)
 assert.equal(chooseBoardRead(broken,valid).selected,valid)
 assert.equal(chooseBoardRead(valid,broken).selected,valid)
})


test('preprocessed reads require stronger confidence and similar coverage; repetitions are not synthesized',()=>{
 const original=boardReadCandidate({text:'4 PULL UPS\n32 SWINGS',confidence:49},'original')
 const longerNoise=boardReadCandidate({text:'4 PULL UPS 32 SWINGS MANY NOISY WORDS',confidence:51},'noise')
 const improved=boardReadCandidate({text:'4 PULL UPS\n32 SWINGS',confidence:80},'binary')
 const wrong=boardReadCandidate({text:'0 PULL UPS\n31 SWINGS',confidence:85},'other')
 assert.equal(choosePreparedBoardRead(original,longerNoise),original)
 assert.equal(choosePreparedBoardRead(original,improved),improved)
 assert.equal(needsExplicitBoardReview(improved,[original,improved]),false)
 assert.equal(needsExplicitBoardReview(improved,[wrong,improved]),true)
 assert.equal(needsExplicitBoardReview(original,[original]),true)
 assert.equal(isUnreliableBoardRead({...improved,requiresReview:true}),true)
 assert.equal(original.text,'4 PULL UPS\n32 SWINGS')
})
