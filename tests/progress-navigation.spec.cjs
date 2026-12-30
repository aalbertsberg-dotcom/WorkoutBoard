const {test,expect}=require('@playwright/test')

const flexId='00000000-0000-4000-8000-000000000002'
const legacyId='00000000-0000-4000-8000-000000000003'
async function openProgress(page,delayMs=0,historyRows=[]){
 const session={id:flexId,user_id:'00000000-0000-4000-8000-000000000001',
   title:'Walk',program:'Standalone workout',
   session_date:'2026-11-17',completed_at:'2026-11-17T11:30:00Z',
   workout:{quick_cardio_kind:'walk',outdoor:{distance_m:600,points:[]},quick_timer_elapsed_seconds:1000}}
 await page.route('https://example.supabase.co/**',async route=>{
   const request=route.request()
   if(request.method()==='OPTIONS'){
     await route.fulfill({status:204,headers:{
       'Access-Control-Allow-Origin':'*',
       'Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS',
       'Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'
     }})
     return
   }
   const url=request.url()
   const isSession=url.includes('/rest/v1/training_sessions')
   if(isSession&&delayMs)await new Promise(done=>setTimeout(done,delayMs))
   await route.fulfill({status:200,contentType:'application/json',
     headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(isSession?[session]:url.includes('/rest/v1/one_rep_max_history')?historyRows:[])})
 })
 await page.goto('/tests/fixtures/progress.html')
 await expect(page.getByRole('heading',{name:'Completed workouts'})).toBeVisible()
}
test('Progress rows for recent workouts open the matching session and return',async({page})=>{
 await openProgress(page)
 const workout=page.getByRole('button',{name:'View Walk workout details'})
 await expect(workout).toBeVisible()
 await workout.click()
 await expect(page.getByRole('heading',{name:'Workout details'})).toBeVisible()
 await expect(page.getByRole('heading',{name:'Walk'})).toBeVisible()
 await expect(page.locator('#progress-test-links')).toContainText(flexId)
 const back=page.getByRole('button',{name:'← Back',exact:true})
 await expect(back).toHaveAttribute('title','Back to Progress')
 await back.click()
 await expect(page.getByRole('heading',{name:'Completed workouts'})).toBeVisible()
})
test('Legacy program workout opens read-only details with recorded weights',async({page})=>{
 await openProgress(page)
 await page.getByRole('button',{name:'View Bench Day workout details'}).click()
 await expect(page.getByRole('heading',{name:'Workout details'})).toBeVisible()
 await expect(page.getByText('Older program workout · read-only history')).toBeVisible()
 await page.locator('.completion-exercise summary').first().click()
  await expect(page.getByText('185 lb × 3 reps')).toBeVisible()
 await expect(page.getByRole('button',{name:'Delete',exact:true})).toHaveCount(0)
 await expect(page.locator('#progress-test-links')).toContainText('legacy-'+legacyId)
 const back=page.getByRole('button',{name:'← Back',exact:true})
 await expect(back).toHaveAttribute('title','Back to Progress')
 await back.click()
 await expect(page.getByRole('heading',{name:'Completed workouts'})).toBeVisible()
})
test('History shows loading rather than a false empty state during fetch',async({page})=>{
 await openProgress(page,300)
 await expect(page.getByRole('button',{name:'View Walk workout details'})).toBeVisible()
 await expect(page.getByText('No completed workouts yet.')).toHaveCount(0)
})
test('Five Progress tabs remain accessible in a single swipeable mobile row',async({page})=>{
 await openProgress(page)
 const tabs=page.locator('.progress-section-tabs')
 await expect(tabs.locator('button')).toHaveCount(5)
 const styles=await tabs.evaluate(node=>{
   const style=getComputedStyle(node)
   return {display:style.display,overflow:style.overflowX,cols:style.gridTemplateColumns}
 })
 if(page.viewportSize().width<700){
   expect(styles.display).toBe('flex')
   expect(styles.overflow).toBe('auto')
 }
 await tabs.getByRole('button',{name:'Cardio'}).click()
 await expect(tabs.getByRole('button',{name:'Cardio'})).toHaveAttribute('aria-current','page')
})

test('Saved max changes exclude baseline snapshots and fit the chart on the phone',async({page})=>{
 const rows=[
  {id:'change',lift:'Press',old_value:null,new_value:112,recorded_at:'2026-11-28T12:00:00Z',change_source:'user'},
  {id:'baseline',lift:'Bench',old_value:null,new_value:200,recorded_at:'2026-11-27T12:00:00Z',change_source:'baseline'}
 ]
 await openProgress(page,0,rows)
 await page.locator('.progress-section-tabs').getByRole('button',{name:'Strength'}).click()
 const card=page.locator('.progress-saved-maxes')
 await expect(card).toBeVisible()
 const disclosure=card.locator('summary')
 await expect(disclosure).toContainText('1')
 await disclosure.click()
 await expect(card.getByText('Press · 112.00 lb')).toBeVisible()
 await expect(card.getByText('Starting snapshot')).toHaveCount(0)
 await expect(card.getByText('Bench · 200.00 lb')).toHaveCount(0)
 const layout=await card.evaluate(node=>{
   const grid=node.querySelector('.progress-saved-max-grid').getBoundingClientRect()
   const button=node.querySelector('.wide-button').getBoundingClientRect()
   const summary=node.querySelector('summary').getBoundingClientRect()
   const chart=document.querySelector('.analytics-line-chart:not(.analytics-chart-point-labels)')
   const svg=chart?.querySelector('svg')
   return {gap:button.top-grid.bottom,historyGap:summary.top-button.bottom,target:summary.height,
     chartFits:!svg||svg.getBoundingClientRect().width<=chart.clientWidth+1}
 })
 expect(layout.gap).toBeGreaterThanOrEqual(8)
 expect(layout.historyGap).toBeGreaterThanOrEqual(8)
 expect(layout.target).toBeGreaterThanOrEqual(44)
 expect(layout.chartFits).toBe(true)
})
test('Baseline-only history displays an honest empty state',async({page})=>{
 await openProgress(page,0,[{id:'baseline',lift:'Bench',new_value:200,recorded_at:'2026-11-27T12:00:00Z',change_source:'baseline'}])
 await page.locator('.progress-section-tabs').getByRole('button',{name:'Strength'}).click()
 const card=page.locator('.progress-saved-maxes')
 await expect(card.locator('summary')).toContainText('0')
 await card.locator('summary').click()
 await expect(card.getByText('No saved 1RM changes recorded yet.')).toBeVisible()
})
