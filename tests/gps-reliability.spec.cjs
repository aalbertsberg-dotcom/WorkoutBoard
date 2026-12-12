const {test,expect}=require('@playwright/test')

async function openGps(page){
  await page.addInitScript(()=>{
    const gps={startCount:0,cleared:0,preflightCount:0,success:null,error:null}
    window.__gps=gps
    Object.defineProperty(navigator,'geolocation',{
      configurable:true,
      value:{
        watchPosition(success,error){
          gps.startCount++
          gps.success=success
          gps.error=error
          return gps.startCount
        },
        clearWatch(){gps.cleared++},
        getCurrentPosition(success){
          gps.preflightCount++
          success({coords:{
            latitude:30.4,longitude:-88.9,accuracy:12,
            speed:0,altitude:null,altitudeAccuracy:null
          },timestamp:Date.now()})
        }
      }
    })
    // An unresolved wake lock must never prevent starting the GPS watcher.
    Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{
      request:()=>new Promise(()=>{})
    }})
    gps.emit=(lat,accuracy=40,speed=0,time=Date.now())=>{
      gps.success?.({
        coords:{
          latitude:lat,longitude:-88.9,
          accuracy,speed,altitude:null,altitudeAccuracy:null
        },timestamp:time
      })
    }
    gps.fail=code=>gps.error?.({code})
  })
  await page.goto('/tests/fixtures/gps.html')
  await expect(page.locator('#workset-gps-panel')).toBeVisible()
}
test('Preflight Check GPS is available before timer starts',async({page})=>{
  await openGps(page)
  await expect(page.getByRole('button',{name:'Check GPS before starting'})).toBeVisible()
  await page.getByRole('button',{name:'Check GPS before starting'}).click()
  await expect(page.locator('.quick-cardio-gps-badge')).toContainText('GPS acquired · ±12 m')
  await expect(page.locator('.quick-cardio-gps-badge')).toHaveAttribute('data-gps-phase','acquired')
  await expect(page.getByText('Location verified · a route records only after Start.')).toBeVisible()
  await expect(page.getByText('Location fix confirmed. Route recording starts when you tap Start.')).toBeVisible()
  const stats=await page.evaluate(()=>({checks:window.__gps.preflightCount,starts:window.__gps.startCount}))
  expect(stats.checks).toBe(1)
  expect(stats.starts).toBe(0)
})
test('GPS watch starts even when screen wake-lock never resolves',async({page})=>{
  await openGps(page)
  await page.getByRole('button',{name:'Start mock walk'}).click()
  await expect.poll(async()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
  await expect(page.locator('.quick-cardio-gps-badge')).toContainText('Waiting for GPS')
  await expect(page.locator('.quick-cardio-gps-badge')).toHaveAttribute('data-gps-phase','waiting')
  await expect(page.getByRole('button',{name:'Retry GPS'})).toBeVisible()
})
test('Poor 90m GPS signal does not invent distance but clearly reports weakness',async({page})=>{
  await openGps(page)
  await page.getByRole('button',{name:'Start mock walk'}).click()
  await expect.poll(async()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
  await page.evaluate(()=>window.__gps.emit(30.4,90,0,Date.now()))
  await expect(page.locator('.outdoor-gps-status b')).toHaveText('GPS weak · ±90 m')
  await expect(page.locator('#gps-distance')).toContainText('0')
  const snapshot=await page.locator('#gps-health').textContent()
  expect(JSON.parse(snapshot).received).toBeGreaterThanOrEqual(1)
})
test('Coherent walking positions are recorded despite browser-reported speed zero',async({page})=>{
  await openGps(page)
  await page.getByRole('button',{name:'Start mock walk'}).click()
  await expect.poll(async()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
  await page.evaluate(()=>{
    const start=Date.now()-135000
    for(let i=0;i<=12;i++)
      window.__gps.emit(30.4+i*0.0001,40,0,start+i*10000)
  })
  await expect.poll(async()=>{
    const s=await page.locator('#gps-distance').textContent()
    return Number(s)
  }).toBeGreaterThan(45)
  const telemetry=JSON.parse(await page.locator('#gps-health').textContent())
  expect(telemetry.received).toBeGreaterThanOrEqual(9)
  await expect(page.getByText(/13 location updates received/)).toBeVisible()
})
test('GPS error displays permission guidance and Retry restarts one watch',async({page})=>{
  await openGps(page)
  await page.getByRole('button',{name:'Start mock walk'}).click()
  await expect.poll(async()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
  await page.evaluate(()=>window.__gps.fail(1))
  await expect(page.locator('.outdoor-gps-status b')).toHaveText('Location blocked')
  await page.getByRole('button',{name:'Retry GPS'}).click()
  await expect.poll(async()=>page.evaluate(()=>window.__gps.startCount)).toBe(2)
  expect(await page.evaluate(()=>window.__gps.cleared)).toBeGreaterThanOrEqual(1)
})

test('Timer GPS badge distinguishes location reception from route recording',async({page})=>{
  await openGps(page)
  const badge=page.locator('.quick-cardio-gps-badge')
  await expect(badge).toHaveAttribute('data-gps-phase','unchecked')
  await page.getByRole('button',{name:'Check GPS before starting'}).click()
  await expect(badge).toHaveAttribute('data-gps-phase','acquired')
  await expect(page.locator('#gps-distance')).toHaveText('0')
  // Simulate the exact screen tap after scrolling, not Playwright's
  // sometimes overly aggressive auto-scroll click algorithm.
  await badge.scrollIntoViewIfNeeded()
  const target=await badge.evaluate(node=>{
    const rect=node.getBoundingClientRect()
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2
    const found=document.elementFromPoint(x,y)
    return {x,y,width:rect.width,height:rect.height,
      tappable:node===found||node.contains(found),
      hit:found?.className||found?.nodeName}
  })
  expect(target.width).toBeGreaterThan(40)
  expect(target.height).toBeGreaterThanOrEqual(35)
  expect(target.tappable).toBe(true)
  if(page.viewportSize().width<700)await page.touchscreen.tap(target.x,target.y)
  else await page.mouse.click(target.x,target.y)
  await expect(page.locator('#workset-gps-panel')).toBeInViewport()
  await page.getByRole('button',{name:'Start mock walk'}).click()
  await expect.poll(async()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
  await expect(badge).toHaveAttribute('data-gps-phase','waiting')
  await page.evaluate(()=>{
    const t=Date.now()-30000
    for(let i=0;i<5;i++)
      window.__gps.emit(30.4+i*0.00025,12,2.4,t+i*6000)
  })
  await expect.poll(async()=>Number(await page.locator('#gps-distance').innerText())).toBeGreaterThan(15)
  await expect(badge).toHaveAttribute('data-gps-phase','recording')
  await expect(badge).toContainText('Recording route')
})
test('Weak live GPS fix is flagged without inventing distance',async({page})=>{
  await openGps(page)
  // The first true preflight is strong. A weak reported live fix must downgrade status.
  await page.getByRole('button',{name:'Start mock walk'}).click()
  await expect.poll(async()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
  await page.evaluate(()=>window.__gps.emit(30.4,65,0,Date.now()))
  await expect(page.locator('.quick-cardio-gps-badge')).toHaveAttribute('data-gps-phase','weak')
  await expect(page.locator('#gps-distance')).toHaveText('0')
})

test('Android zero-speed fixes begin recording a short real walk without a 45 m gate',async({page})=>{
  await openGps(page)
  await page.getByRole('button',{name:'Check GPS before starting'}).click()
  await page.getByRole('button',{name:'Start mock walk'}).click()
  await expect.poll(async()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
  await expect(page.getByText('Location verified · a route records only after Start.')).toHaveCount(0)
  await page.evaluate(()=>{
    const t=Date.now()-4000
    window.__gps.emit(30.4,5,0,t)
    window.__gps.emit(30.40009,5,0,t+1200)
    window.__gps.emit(30.40013,5,0,t+2600)
  })
  await expect.poll(async()=>Number(await page.locator('#gps-distance').innerText())).toBeGreaterThan(10)
  await expect(page.locator('.outdoor-gps-status b')).toContainText('Recording route')
  await page.evaluate(()=>window.__gps.emit(30.400135,5,0,Date.now()))
  await expect(page.locator('.outdoor-gps-status')).not.toContainText('GPS acquired · waiting for consistent movement')
})

test('Route map permits page scrolling until Explore map is explicitly selected',async({page})=>{
 await openGps(page)
 await page.getByRole('button',{name:'Start mock walk'}).click()
 await expect.poll(()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
 await page.evaluate(()=>window.__gps.emit(30.4,10,0))
 const map=page.locator('.outdoor-route-map')
 await expect(map).toHaveClass(/map-scroll-safe/)
 await expect(map).toHaveCSS('touch-action','pan-y')
 const explore=page.getByRole('button',{name:'Explore map',exact:true})
 await explore.scrollIntoViewIfNeeded()
 await expect.poll(async()=>explore.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=document.documentElement.clientWidth+1})).toBe(true)
 await explore.click()
 await expect(map).toHaveClass(/map-interactive/)
 await expect(page.getByRole('button',{name:'Done exploring'})).toHaveAttribute('aria-pressed','true')
 await page.getByRole('button',{name:'Done exploring'}).click()
 await expect(map).toHaveCSS('touch-action','pan-y')
})


test('Live map follows frequent walking fixes before confirmed distance starts',async({page})=>{
 await openGps(page)
 await page.getByRole('button',{name:'Start mock walk'}).click()
 await expect.poll(()=>page.evaluate(()=>window.__gps.startCount)).toBe(1)
 const t=Date.now()-25000
 await page.evaluate(t=>{window.__gps.emit(30.4,12,0,t);window.__gps.emit(30.40002,12,0,t+1000)},t)
 const map=page.locator('.outdoor-route-map')
 await expect(map).toHaveAttribute('data-live-lat','30.40002')
 await expect(page.locator('#gps-distance')).toHaveText('0')
 await page.evaluate(t=>{for(let i=3;i<=24;i++)window.__gps.emit(30.4+i*0.0000108,12,0,t+i*1000)},t)
 await expect.poll(async()=>Number(await page.locator('#gps-distance').innerText())).toBeGreaterThan(20)
 await expect(page.locator('.outdoor-gps-status b')).toContainText('Recording route')
})
