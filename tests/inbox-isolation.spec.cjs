const {test,expect}=require('@playwright/test')
test('Inbox drops delayed account A notifications and keeps drafts in their own chat',async({page})=>{
  let releaseA,startedA
  const aGate=new Promise(resolve=>{releaseA=resolve})
  const aStarted=new Promise(resolve=>{startedA=resolve})
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
  const when='2026-11-29T12:00:00Z'
  await page.route(/\/rest\/v1\//,async route=>{
    const u=new URL(route.request().url())
    const table=u.pathname.split('/').pop()
    const fulfill=body=>route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(body)})
    if(route.request().method()==='OPTIONS')return fulfill({})
    if(table==='workset_notifications'){
      const account=u.searchParams.get('recipient_user_id')
      if(account==='eq.account-a'){startedA();await aGate;return fulfill([{id:'a',title:'Private account A',body:'Only A',kind:'friend_request',created_at:when}])}
      return fulfill([{id:'b',title:'Account B notice',body:'Only B',kind:'friend_request',created_at:when}])
    }
    if(table==='workset_chat_members')return fulfill([{chat_id:'chat-1',user_id:'account-b'},{chat_id:'chat-2',user_id:'account-b'}])
    if(table==='workset_chats'){
      if(u.searchParams.get('id')?.startsWith('eq.'))return fulfill({program_group_id:null})
      return fulfill([{id:'chat-1',kind:'group',title:'First chat',updated_at:when},{id:'chat-2',kind:'group',title:'Second chat',updated_at:when}])
    }
    if(table==='workset_chat_messages')return fulfill([])
    return fulfill(null)
  })
  await page.goto('/tests/fixtures/inbox-isolation.html')
  await aStarted
  await page.getByRole('button',{name:'Switch account'}).click()
  await expect(page.getByText('Account B notice')).toBeVisible()
  releaseA()
  await expect(page.getByText('Private account A')).toHaveCount(0)
  await page.getByRole('button',{name:'Messages',exact:true}).click()
  await page.getByRole('button',{name:/First chat/}).click()
  await page.getByPlaceholder('Write a message…').fill('First chat draft')
  await page.getByRole('button',{name:'←',exact:true}).click()
  await page.getByRole('button',{name:/Second chat/}).click()
  await expect(page.getByPlaceholder('Write a message…')).toHaveValue('')
  await page.getByPlaceholder('Write a message…').fill('Second chat draft')
  await page.getByRole('button',{name:'←',exact:true}).click()
  await page.getByRole('button',{name:/First chat/}).click()
  await expect(page.getByPlaceholder('Write a message…')).toHaveValue('First chat draft')
  await page.getByRole('button',{name:'Switch account'}).click()
  await expect(page.getByPlaceholder('Write a message…')).toHaveCount(0)
})

test('Confirmed notification reads refresh the account bell immediately and reconnect preserves drafts',async({page})=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
 const when='2026-12-11T12:00:00Z'
 let read=false,sendCalls=0,readCalls=0
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>sessionStorage.getItem('test-offline')!=='yes'}))
 await page.route(/\/rest\/v1\//,async route=>{
  const u=new URL(route.request().url()),table=u.pathname.split('/').pop()
  const fulfill=body=>route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(body)})
  if(route.request().method()==='OPTIONS')return fulfill({})
  if(table==='workset_notifications')return fulfill([{id:'notice-1',title:'Team update',body:'Invitation',kind:'friend_request',created_at:when,read_at:read?when:null}])
  if(table==='mark_workset_notifications_read'){readCalls++;read=true;return fulfill(null)}
  if(table==='mark_workset_chat_read')return fulfill(null)
  if(table==='workset_chat_members')return fulfill([{chat_id:'chat-1',user_id:'account-a'}])
  if(table==='workset_chats')return fulfill(u.searchParams.get('id')?.startsWith('eq.')?{program_group_id:null}:[{id:'chat-1',kind:'group',title:'Training group',updated_at:when}])
  if(table==='workset_chat_messages')return fulfill([])
  if(table==='send_workset_message'){sendCalls++;return fulfill(null)}
  return fulfill(null)
 })
 await page.goto('/tests/fixtures/inbox-isolation.html?bell=1')
 await expect(page.getByRole('button',{name:'1 unread WorkSet notifications'})).toBeVisible()
 await page.getByRole('button',{name:'Mark read',exact:true}).click()
 await expect(page.getByRole('button',{name:'0 unread WorkSet notifications'})).toBeVisible({timeout:4000})
 expect(readCalls).toBe(1)
 await page.getByRole('button',{name:'Messages',exact:true}).click()
 await page.getByRole('button',{name:/Training group/}).click()
 const composer=page.getByPlaceholder('Write a message…')
 await composer.fill('See you at training')
 await page.evaluate(()=>{sessionStorage.setItem('test-offline','yes');window.dispatchEvent(new Event('offline'))})
 await page.getByRole('button',{name:'Send',exact:true}).click()
 await expect(page.getByText('Offline — your draft is saved. Reconnect to send.')).toBeVisible()
 await expect(composer).toHaveValue('See you at training')
 expect(sendCalls).toBe(0)
 await page.evaluate(()=>{sessionStorage.removeItem('test-offline');window.dispatchEvent(new Event('online'))})
 await expect(composer).toHaveValue('See you at training')
 await page.getByRole('button',{name:'Send',exact:true}).click()
 await expect(composer).toHaveValue('')
 await expect(page.locator('.ws-chat-send-status')).toHaveText('Sent')
 expect(sendCalls).toBe(1)
 await expect(composer).toBeFocused()
 await composer.fill('Second consecutive message')
 await page.getByRole('button',{name:'Send',exact:true}).click()
 await expect(composer).toHaveValue('')
 await expect(composer).toBeFocused()
 expect(sendCalls).toBe(2)
 await expect(page.locator('.ws-chat-thread')).toBeVisible()
})


test('Conversation scroll stays on older messages during refresh and latest returns to bottom',async({page})=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
 const when='2026-12-11T12:00:00Z'
 let reads=0
 const messages=Array.from({length:100},(_,i)=>({id:'scroll-'+i,chat_id:'chat-1',sender_user_id:'account-b',body:'Message '+i+' — training conversation with enough text to wrap on a phone.',created_at:new Date(Date.parse(when)+i*1000).toISOString()}))
 await page.route(/\/rest\/v1\//,async route=>{
  const u=new URL(route.request().url()),table=u.pathname.split('/').pop()
  const fulfill=body=>route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(body)})
  if(route.request().method()==='OPTIONS')return fulfill({})
  if(table==='workset_notifications')return fulfill([])
  if(table==='workset_chat_members')return fulfill([{chat_id:'chat-1',user_id:'account-a'}])
  if(table==='workset_chats')return fulfill(u.searchParams.get('id')?.startsWith('eq.')?{program_group_id:null}:[{id:'chat-1',kind:'group',title:'Scrolling group',updated_at:when}])
  if(table==='workset_chat_messages'){reads++;return fulfill(messages.slice(-100).reverse())}
  return fulfill(null)
 })
 await page.goto('/tests/fixtures/inbox-isolation.html')
 await page.getByRole('button',{name:'Messages',exact:true}).click()
 await page.getByRole('button',{name:/Scrolling group/}).click()
 const list=page.locator('.ws-chat-messages')
 const metrics=()=>list.evaluate(el=>({top:el.scrollTop,max:el.scrollHeight-el.clientHeight,height:el.clientHeight,pageY:window.scrollY}))
 await expect(list.locator('.ws-chat-bubble')).toHaveCount(100)
 await expect.poll(async()=>{const m=await metrics();return m.max>0&&Math.abs(m.max-m.top)<=2}).toBe(true)
 // Select an actual retained message, independent of the safety controls' height.
 await list.evaluate(el=>{
  const row=el.querySelector('[data-message-id="scroll-2"]')
  el.scrollTop+=row.getBoundingClientRect().top-el.getBoundingClientRect().top+12
 })
 await expect(page.getByRole('button',{name:/Latest messages/})).toBeVisible()
 const anchor=()=>list.evaluate(el=>{const top=el.getBoundingClientRect().top;const row=Array.from(el.querySelectorAll('[data-message-id]')).find(x=>x.getBoundingClientRect().bottom>top);return {id:row?.dataset.messageId,offset:row?.getBoundingClientRect().top-top}})
 const before=await metrics(),beforeAnchor=await anchor(),priorReads=reads
 messages.push({id:'new-101',chat_id:'chat-1',sender_user_id:'account-b',body:'New incoming while reading',created_at:new Date(Date.parse(when)+101000).toISOString()})
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect.poll(()=>reads).toBeGreaterThan(priorReads)
 await expect(list.getByText('New incoming while reading')).toHaveCount(1)
 const after=await metrics()
 const afterAnchor=await anchor()
 expect(afterAnchor.id).toBe(beforeAnchor.id)
 expect(Math.abs(afterAnchor.offset-beforeAnchor.offset)).toBeLessThanOrEqual(3)
 expect(after.height).toBe(before.height)
 expect(after.pageY).toBe(before.pageY)
 // Separately exercise an anchor that is evicted from the 100-message window.
 // The nearest surviving message must remain at the top, not jump to latest.
 await list.evaluate(el=>{el.scrollTop=0})
 await expect.poll(async()=>(await anchor()).id).toBe('scroll-1')
 const evictionReads=reads
 messages.push({id:'new-102',chat_id:'chat-1',sender_user_id:'account-b',body:'Another incoming while reading',created_at:new Date(Date.parse(when)+102000).toISOString()})
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect.poll(()=>reads).toBeGreaterThan(evictionReads)
 await expect(list.getByText('Another incoming while reading')).toHaveCount(1)
 await expect.poll(async()=>(await anchor()).id).toBe('scroll-2')
 await expect.poll(async()=>(await metrics()).top).toBeLessThanOrEqual(2)
 expect((await metrics()).height).toBe(before.height)
 expect((await metrics()).pageY).toBe(before.pageY)
 await page.getByRole('button',{name:/Latest messages/}).click()
 await expect.poll(async()=>{const m=await metrics();return Math.abs(m.max-m.top)<=2}).toBe(true)
 await expect(page.getByRole('button',{name:/Latest messages/})).toHaveCount(0)
 const composer=page.getByPlaceholder('Write a message…')
 await expect(composer).toBeInViewport()
 await expect(page.getByRole('button',{name:'Send',exact:true})).toBeInViewport()
 const size=page.viewportSize()
 await page.setViewportSize({width:size.width,height:Math.max(450,size.height-280)})
 await composer.focus()
 await expect(composer).toHaveCSS('font-size','16px')
 await expect(composer).toBeInViewport()
 await expect(page.getByRole('button',{name:'Send',exact:true})).toBeInViewport()
 await expect.poll(async()=>{const m=await metrics();return Math.abs(m.max-m.top)<=2}).toBe(true)
})

test('Reporting and blocking a member clears the visible conversation and notifications',async({page})=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
 const when='2026-12-17T12:00:00Z'
 let blocked=false,reports=0,blocks=0
 await page.route(/\/rest\/v1\//,async route=>{
  const req=route.request(),u=new URL(req.url()),table=u.pathname.split('/').pop()
  const fulfill=body=>route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(body)})
  if(req.method()==='OPTIONS')return fulfill({})
  if(table==='workset_notifications')return fulfill(blocked?[]:[{id:'peer-notice',actor_user_id:'account-b',title:'Peer notification',body:'New message',kind:'message',created_at:when}])
  if(table==='workset_chat_members')return fulfill(blocked?[]:[{chat_id:'chat-1',user_id:'account-a'},{chat_id:'chat-1',user_id:'account-b'}])
  if(table==='workset_chats')return fulfill(u.searchParams.get('id')?.startsWith('eq.')?{program_group_id:null}:blocked?[]:[{id:'chat-1',kind:'direct',title:'Peer conversation',updated_at:when}])
  if(table==='workset_chat_messages')return fulfill(blocked?[]:[{id:'peer-message',chat_id:'chat-1',sender_user_id:'account-b',body:'Synthetic reported message',created_at:when}])
  if(table==='workset_report_content'){
   reports++;expect(req.postDataJSON()).toEqual({p_kind:'message',p_target:'peer-message',p_reason:'spam',p_expected_user:'account-a'})
   return fulfill('synthetic-report-receipt')
  }
  if(table==='workset_set_user_block'){
   blocks++;expect(req.postDataJSON()).toMatchObject({p_peer:'account-b',p_block:true,p_expected_user:'account-a'})
   blocked=true;return fulfill(true)
  }
  return fulfill(null)
 })
 await page.goto('/tests/fixtures/inbox-isolation.html?bell=1')
 await expect(page.getByRole('button',{name:'1 unread WorkSet notifications'})).toBeVisible()
 await expect(page.getByText('Peer notification',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Messages',exact:true}).click()
 await page.getByRole('button',{name:/^WorkSet member\b/}).click()
 await expect(page.getByText('Synthetic reported message',{exact:true})).toBeVisible()
 await expect(page.locator('.ws-chat-bubble').getByRole('button',{name:'Report message'})).toHaveCount(0)
 await page.getByRole('button',{name:'Message actions'}).click()
 const sheet=page.getByRole('dialog',{name:'Member profile'})
 await sheet.getByRole('button',{name:'Report message'}).click()
 const reason=sheet.getByLabel('Reason')
 const form=sheet.locator('.workset-report-form')
 const formBox=await form.boundingBox(),reasonBox=await reason.boundingBox()
 expect(reasonBox.width).toBeGreaterThanOrEqual(formBox.width-2)
 expect(reasonBox.height).toBeGreaterThanOrEqual(44)
 const cancel=sheet.getByRole('button',{name:'Cancel',exact:true}),submit=sheet.getByRole('button',{name:'Submit report'})
 const a=await cancel.boundingBox(),b=await submit.boundingBox()
 expect(Math.abs(a.y-b.y)).toBeLessThanOrEqual(1)
 expect(Math.abs(a.width-b.width)).toBeLessThanOrEqual(1)
 expect(Math.abs(a.height-b.height)).toBeLessThanOrEqual(1)
 expect(a.height).toBeGreaterThanOrEqual(44)
 await expect(submit).toBeDisabled()
 await reason.selectOption('spam')
 await submit.click()
 await expect(sheet.getByText('Report received for review.')).toBeVisible()
 expect(reports).toBe(1)
 await sheet.getByRole('button',{name:'Block member',exact:true}).click()
 await sheet.getByRole('button',{name:'Confirm block'}).click()
 await expect(page.getByText('Synthetic reported message',{exact:true})).toHaveCount(0)
 await expect(page.getByRole('button',{name:/^WorkSet member\b/})).toHaveCount(0)
 expect(blocks).toBe(1)
 await expect(page.getByRole('button',{name:'0 unread WorkSet notifications'})).toBeVisible({timeout:4000})
 await page.getByRole('button',{name:'Notifications',exact:true}).click()
 await expect(page.getByText('No notifications yet.')).toBeVisible()
 await expect(page.getByText('Peer notification',{exact:true})).toHaveCount(0)
})
