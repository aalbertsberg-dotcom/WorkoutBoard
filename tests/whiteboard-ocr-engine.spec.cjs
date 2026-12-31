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

test('Private local OCR input uses the actual engine without external requests or saving',async({page})=>{
 test.setTimeout(120000)
 const external=[]
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.protocol==='http:'&&url.hostname==='127.0.0.1')return route.continue()
  if(['blob:','data:'].includes(url.protocol))return route.continue()
  external.push(url.origin);await route.abort()
 })
 await page.goto('/tests/fixtures/private-board-ocr.html')
 const fixture=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=850
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1200,850);ctx.fillStyle='#111';ctx.font='bold 64px Arial'
  ;['AMRAP','2 DEVIL PRESS','4 PULL UPS','8 DIPS','16 WALL BALL SQUATS','32 KETTLEBELL SWINGS'].forEach((line,i)=>ctx.fillText(line,45,100+i*125))
  return canvas.toDataURL('image/png').split(',')[1]
 })
 await page.locator('#photo').setInputFiles({name:'synthetic-amrap.png',mimeType:'image/png',buffer:Buffer.from(fixture,'base64')})
 await page.locator('#normal').click()
 await expect(page.locator('#status')).toContainText('Scan complete',{timeout:100000})
 const result=(await page.locator('#result').inputValue()).toUpperCase().replace(/\s+/g,' ')
 expect(result).toMatch(/2\s+DEVIL\s+PRESS.*4\s+PULL\s+UPS.*8\s+DIPS.*16\s+WALL\s+BALL\s+SQUATS.*32\s+KETTLEBELL\s+SWINGS/)
 await expect(page.locator('#raw')).not.toBeEmpty()
 await page.locator('#result').fill('Reviewed local transcription')
 await expect(page.locator('#result')).toHaveValue('Reviewed local transcription')
 expect(external).toEqual([])
})


test('Actual OCR keeps ordered handwritten rows on a tilted shadowed synthetic board',async({page})=>{
 test.setTimeout(120000)
 await page.goto('/ocr-engine-probe.html')
 await page.waitForFunction(()=>typeof window.runBoardOcrProbe==='function')
 const result=await page.evaluate(()=>window.runBoardOcrProbe({native:false,enhanced:true,handwritten:true,skewed:true}))
 expect(result.error,JSON.stringify(result)).toBeUndefined()
 expect(result.text.toUpperCase().replace(/\s+/g,' ')).toMatch(/12\s+ROWS.*8\s+PUSH\s+UPS.*REST.*30/)
 expect(result.preprocessedRead).toBe(true)
 expect(result.rawText).toBeTruthy()
 expect(result.progress.at(-1)).toBe(100)
})
