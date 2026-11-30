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
