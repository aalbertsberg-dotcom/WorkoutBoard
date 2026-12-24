import test from 'node:test'
import assert from 'node:assert/strict'
import {orderBoardRead,boardReadCandidate,chooseBoardRead} from '../src/whiteboardReadingOrder.js'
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
