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


test('Account deletion requires deliberate confirmation and supports explicit recovery',async({page})=>{
 await page.goto('/tests/fixtures/smoke.html?deletion=1')
 const panel=page.getByRole('region',{name:'Account deletion and recovery'})
 await panel.getByRole('button',{name:'Delete with 30-day recovery',exact:true}).click()
 const form=panel.locator('form')
 const submit=form.getByRole('button',{name:'Delete with 30-day recovery',exact:true})
 await expect(submit).toBeDisabled()
 await form.getByLabel('Confirm your current password').fill('fixture-password')
 await expect(submit).toBeDisabled()
 await form.getByRole('checkbox').check()
 await submit.click()
 await expect(panel).toContainText('Account scheduled for deletion')
 await expect(panel).toContainText('Recovery deadline:')
 await expect(panel).toContainText('Sign-in alone does not restore your account.')
 await panel.getByRole('button',{name:'Restore my account',exact:true}).click()
 await form.getByLabel('Confirm your current password').fill('fixture-password')
 await form.getByRole('checkbox').check()
 await form.getByRole('button',{name:'Restore my account',exact:true}).click()
 await expect(panel.getByRole('button',{name:'Delete with 30-day recovery',exact:true})).toBeVisible()
 await expect(panel).not.toContainText('Account scheduled for deletion')
})
test('Permanent deletion cannot be undone; failed request requires status refresh',async({page})=>{
 await page.goto('/tests/fixtures/smoke.html?deletion=1')
 const panel=page.getByRole('region',{name:'Account deletion and recovery'})
 await panel.getByRole('button',{name:'Permanently delete now',exact:true}).click()
 const form=panel.locator('form')
 await form.getByLabel('Confirm your current password').fill('wrong-password')
 await form.getByRole('checkbox').check()
 await form.getByRole('button',{name:'Permanently delete now',exact:true}).click()
 await expect(panel.getByRole('alert')).toContainText('Check your account status')
 await expect(panel.getByRole('button',{name:'Permanently delete now',exact:true})).toHaveCount(0)
 await panel.getByRole('button',{name:'Check account status'}).click()
 await panel.getByRole('button',{name:'Permanently delete now',exact:true}).click()
 await form.getByLabel('Confirm your current password').fill('fixture-password')
 await form.getByRole('checkbox').check()
 await form.getByRole('button',{name:'Permanently delete now',exact:true}).click()
 await expect(panel).toContainText('Permanent deletion in progress')
 await expect(panel.getByRole('button',{name:'Restore my account',exact:true})).toHaveCount(0)
 await expect(panel.getByRole('button',{name:'Permanently delete now',exact:true})).toHaveCount(0)
})
