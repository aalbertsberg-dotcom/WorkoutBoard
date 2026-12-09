const {test,expect}=require('@playwright/test')

test('WorkSet entry screen renders without a fatal JavaScript error',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/')
  await expect(page.locator('#root')).not.toBeEmpty()
  await page.waitForTimeout(250)
  expect(errors).toEqual([])
})

test('Confirmation opens within viewport after scrolling far down',async({page})=>{
  await page.goto('/tests/fixtures/smoke.html')
  await page.getByRole('button',{name:'Delete workout',exact:true}).click()
  const dialog=page.getByRole('alertdialog',{name:'Delete this workout?'})
  await expect(dialog).toBeVisible()
  const rect=await dialog.boundingBox()
  const viewport=page.viewportSize()
  expect(rect.y).toBeGreaterThanOrEqual(0)
  expect(rect.y+rect.height).toBeLessThanOrEqual(viewport.height+2)
  await page.getByRole('button',{name:'Keep workout'}).click()
  await expect(dialog).toHaveCount(0)
})

test('Pocket Mode unlocks after a deliberate three-second hold',async({page})=>{
  await page.goto('/tests/fixtures/smoke.html')
  await page.getByRole('button',{name:'Open Pocket Mode'}).click()
  const pocket=page.getByRole('dialog',{name:'Pocket Mode touch lock'})
  await expect(pocket).toBeVisible()
  await expect(pocket).toContainText('12:34')
  await page.getByRole('button',{name:'Press and hold for three seconds to unlock'})
    .dispatchEvent('pointerdown',{isPrimary:true,pointerType:'touch',pointerId:1})
  await expect(pocket).toHaveCount(0,{timeout:6000})
})


test('Shared destructive buttons have rounded borders, safe tap targets and respond to touch',async({page})=>{
  await page.goto('/tests/fixtures/smoke.html')
  const button=page.getByRole('button',{name:'Remove template'})
  const box=await button.boundingBox()
  expect(box.height).toBeGreaterThanOrEqual(44)
  expect(await button.evaluate(el=>getComputedStyle(el).borderTopStyle)).toBe('solid')
  expect(await button.evaluate(el=>parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(9)
  await button.click()
  await expect(page.getByRole('status')).toContainText('Template removal action reached')
})


test('iPhone regression: signup explains confirmation, supports resend and returns to sign in',async({page})=>{
 const requests=[]
 await page.route('https://api.pwnedpasswords.com/range/**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:''}))
 await page.route(/^https:\/\/example\.supabase\.co\/|^http:\/\/127\.0\.0\.1:4174\/(?:auth|rest)\/v1\//,async route=>{
  const req=route.request(),url=req.url(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info,x-supabase-api-version'}
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(url.includes('/auth/v1/signup')){requests.push({kind:'signup',data:req.postDataJSON()});return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({id:'00000000-0000-4000-8000-000000000111',email:'new@example.test',aud:'authenticated',user_metadata:{workset_welcome_tour:1}})})}
  if(url.includes('/auth/v1/resend')){requests.push({kind:'resend',data:req.postDataJSON()});return route.fulfill({status:200,headers,contentType:'application/json',body:'{}'})}
  return route.fulfill({status:200,headers,contentType:'application/json',body:'{}'})
 })
 await page.goto('/')
 await page.locator('.auth-tabs').getByRole('button',{name:'Create account'}).click()
 const form=page.getByRole('form',{name:'Create account form'})
 await form.getByLabel('Email').fill('new@example.test')
 await form.getByLabel('Password',{exact:true}).fill('A-unique-testing-password-123')
 await form.getByRole('button',{name:'Show password'}).click()
 await expect(form.getByLabel('Password',{exact:true})).toHaveAttribute('type','text')
 await form.getByRole('button',{name:'Hide password'}).click()
 await form.getByRole('button',{name:'Create account',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Check your email'})).toBeVisible()
 await expect(page.locator('.auth-confirmation')).toContainText('new@example.test')
 expect(requests.filter(x=>x.kind==='signup')).toHaveLength(1)
 expect(requests[0].data.data.workset_welcome_tour).toBe(1)
 await page.getByRole('button',{name:'Resend confirmation email'}).click()
 await expect(page.getByRole('status')).toContainText('Confirmation email requested')
 expect(requests.filter(x=>x.kind==='resend')).toHaveLength(1)
 await page.getByRole('button',{name:'Back to sign in'}).click()
 await expect(page.getByRole('form',{name:'Sign in form'}).getByLabel('Email')).toHaveValue('new@example.test')
 await expect(page.getByRole('form',{name:'Sign in form'}).getByLabel('Password',{exact:true})).toHaveValue('')
})


test('iPhone regression: existing sign-in does not call external password screening',async({page})=>{
 let screening=0,signins=0
 await page.route('https://api.pwnedpasswords.com/range/**',route=>{screening++;return route.abort()})
 await page.route(/^https:\/\/example\.supabase\.co\/|^http:\/\/127\.0\.0\.1:4174\/(?:auth|rest)\/v1\//,async route=>{
  const req=route.request(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info,x-supabase-api-version'}
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(req.url().includes('/auth/v1/token')){signins++;return route.fulfill({status:400,headers,contentType:'application/json',body:JSON.stringify({message:'Invalid login credentials',error_code:'invalid_credentials'})})}
  return route.fulfill({status:200,headers,contentType:'application/json',body:'{}'})
 })
 await page.goto('/')
 const form=page.getByRole('form',{name:'Sign in form'})
 await form.getByLabel('Email').fill('existing@example.test')
 await form.getByLabel('Password',{exact:true}).fill('existing123')
 await form.getByRole('button',{name:'Sign in',exact:true}).click()
 await expect(page.locator('.auth-message')).toContainText('Invalid login credentials')
 expect(signins).toBe(1)
 expect(screening).toBe(0)
 await expect(form.getByRole('button',{name:'Sign in',exact:true})).toBeEnabled()
})

test('iPhone regression: optional free workout builder generates and starts an editable equipment-matched session',async({page})=>{
 await page.route(/^https:\/\/example\.supabase\.co\/|^http:\/\/127\.0\.0\.1:4174\/(?:auth|rest)\/v1\//,route=>route.fulfill({status:route.request().method()==='OPTIONS'?204:200,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info,x-supabase-api-version'},contentType:'application/json',body:route.request().method()==='OPTIONS'?'':'[]'}))
 await page.goto('/tests/fixtures/smoke.html?builder=1')
 const builder=page.getByRole('region',{name:'Build something for you'})
 await builder.getByRole('button',{name:'Generate preview'}).click()
 await expect(builder.getByText('Bodyweight Squat',{exact:true}).first()).toBeVisible()
 await builder.getByLabel('Workout / program name').fill('Hotel workout')
 await builder.getByLabel('Sets',{exact:true}).first().fill('2')
 await builder.getByRole('button',{name:'Start generated workout'}).click()
 await expect(page.getByRole('status')).toContainText('Started Hotel workout')
})

test('exercise observations remain independent while alternating between exercises',async({page})=>{
 await page.goto('/tests/fixtures/smoke.html?exerciseFeedback=1')
 const cards=page.locator('.flex-exercise')
 await expect(cards.nth(0)).toHaveClass(/exercise-accent-a/)
 await expect(cards.nth(1)).toHaveClass(/exercise-accent-b/)
 await cards.nth(0).getByText('Notes & effort',{exact:true}).click()
 await cards.nth(0).getByLabel('Notes for Deadlift').fill('Last set dead-stop')
 await cards.nth(0).getByLabel('Deadlift RPE (1–10)').selectOption('9')
 await cards.nth(1).getByText('Notes & effort',{exact:true}).click()
 await cards.nth(1).getByLabel('Press RPE (1–10)').selectOption('7')
 await expect(cards.nth(0).getByLabel('Notes for Deadlift')).toHaveValue('Last set dead-stop')
 await expect(cards.nth(1).getByLabel('Notes for Press')).toHaveValue('')
 await expect(cards.nth(0).getByLabel('Deadlift RPE (1–10)')).toHaveValue('9')
})
