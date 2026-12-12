const {test,expect}=require('@playwright/test')
test('Inbox drops delayed account A notifications and keeps drafts in their own chat',async({page})=>{
  let releaseA,startedA
  const aGate=new Promise(resolve=>{releaseA=resolve})
  const aStarted=new Promise(resolve=>{startedA=resolve})
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
  const when='2026-11-29T12:00:00Z'
  await page.route('https://example.supabase.co/rest/v1/**',async route=>{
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
 await page.route('https://example.supabase.co/rest/v1/**',async route=>{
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
})
