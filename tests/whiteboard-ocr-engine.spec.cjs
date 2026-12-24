const {test,expect}=require('@playwright/test')

for(const native of [false,true]){
 test('Actual OCR engine '+(native?'packaged Android asset transport in browser':'web asset transport')+' normal and enhanced',async({page})=>{
  test.setTimeout(210000)
  await page.goto('/ocr-engine-probe.html')
  await page.waitForFunction(()=>typeof window.runBoardOcrProbe==='function')
  for(const enhanced of [false,true]){
   const result=await page.evaluate(options=>window.runBoardOcrProbe(options),{native,enhanced})
   expect(result.error,JSON.stringify(result)).toBeUndefined()
   expect(result.text).toMatch(/12\s+SQUATS/i)
   expect(result.text).toMatch(/8\s+PUSH\s+UPS/i)
   expect(result.phases).toContain('Reading photo text')
   if(native)expect(result.phases).toContain('Loading packaged Android OCR assets')
  }
 })
}
test('Actual OCR worker cancellation during initialization permits retry',async({page})=>{
 test.setTimeout(120000)
 await page.goto('/ocr-engine-probe.html')
 await page.waitForFunction(()=>typeof window.runBoardOcrProbe==='function')
 const cancelled=await page.evaluate(()=>window.runBoardOcrProbe({native:false,cancel:true}))
 expect(cancelled.error).toBe('Scan cancelled.')
 const result=await page.evaluate(()=>window.runBoardOcrProbe({native:false}))
 expect(result.error,JSON.stringify(result)).toBeUndefined()
 expect(result.text).toMatch(/12\s+SQUATS/i)
})

test('Actual OCR engine reads synthetic handwritten rows in order on normal and enhanced scans',async({page})=>{
 test.setTimeout(210000)
 await page.goto('/ocr-engine-probe.html')
 await page.waitForFunction(()=>typeof window.runBoardOcrProbe==='function')
 for(const enhanced of [false,true]){
  const result=await page.evaluate(options=>window.runBoardOcrProbe(options),{native:false,enhanced,handwritten:true})
  expect(result.error,JSON.stringify(result)).toBeUndefined()
  const normalized=result.text.toUpperCase().replace(/\s+/g,' ').trim()
  expect(normalized).toMatch(/12\s+ROWS.*8\s+PUSH\s+UPS.*REST.*30/)
  expect(result.rawText).toBeTruthy()
  expect(result.progress).toEqual([...result.progress].sort((a,b)=>a-b))
  expect(result.progress.at(-1)).toBe(100)
  if(enhanced)expect(result.passes).toBe(2)
 }
})
