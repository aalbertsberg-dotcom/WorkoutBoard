const {test,expect}=require('@playwright/test')

test('P3.3 corrective: remote block with failed reconnect hides stale inbox and retains draft',async({page})=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
 const when='2026-12-20T12:00:00Z'
 let state='visible',failedMessageReads=0,failedNoticeReads=0,successfulHiddenReads=0,sendCalls=0
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>sessionStorage.getItem('p33-offline')!=='yes'}))
 await page.route(/\/rest\/v1\//,async route=>{
  const req=route.request(),u=new URL(req.url()),table=u.pathname.split('/').pop()
  const respond=(body,status=200)=>route.fulfill({status,contentType:'application/json',headers,body:JSON.stringify(body)})
  if(req.method()==='OPTIONS')return respond({})
  if(table==='workset_notifications'){
   if(state==='failure'){failedNoticeReads++;return respond({message:'Synthetic connection failure'},503)}
   return respond(state==='hidden'?[]:[{id:'peer-notice',actor_user_id:'account-b',kind:'message',title:'Synthetic peer notice',body:'Prior preview',related_id:'chat-1',created_at:when,read_at:when}])
  }
  if(table==='workset_chat_members')return respond(state==='hidden'?[]:[{chat_id:'chat-1',user_id:'account-a'},{chat_id:'chat-1',user_id:'account-b'}])
  if(table==='workset_chats')return respond(u.searchParams.get('id')?.startsWith('eq.')?{program_group_id:null}:state==='hidden'?[]:[{id:'chat-1',kind:'direct',title:'',updated_at:when}])
  if(table==='workset_chat_messages'){
   if(state==='failure'){failedMessageReads++;return respond({message:'Synthetic connection failure'},503)}
   if(state==='hidden'){successfulHiddenReads++;return respond([])}
   return respond([{id:'message-1',chat_id:'chat-1',sender_user_id:'account-b',body:'Synthetic prior peer message',created_at:when}])
  }
  if(table==='send_workset_message'){sendCalls++;return respond({message:'Member unavailable'},403)}
  return respond(null)
 })
 await page.goto('/tests/fixtures/inbox-isolation.html')
 await expect(page.getByText('Synthetic peer notice',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Messages',exact:true}).click()
 await page.locator('.ws-chat-list-row').filter({hasText:'Private message'}).click()
 await expect(page.getByText('Synthetic prior peer message',{exact:true})).toBeVisible()
 await page.getByPlaceholder('Write a message…').fill('Synthetic unsent draft')
 await page.evaluate(()=>{sessionStorage.setItem('p33-offline','yes');window.dispatchEvent(new Event('offline'))})
 // No server confirmation is available while disconnected.
 await expect(page.getByText('Synthetic prior peer message',{exact:true})).toHaveCount(0)
 await expect(page.getByPlaceholder('Write a message…')).toHaveValue('Synthetic unsent draft')
 state='failure'
 await page.evaluate(()=>{sessionStorage.removeItem('p33-offline');window.dispatchEvent(new Event('online'))})
 await expect.poll(()=>failedMessageReads).toBeGreaterThan(0)
 await expect.poll(()=>failedNoticeReads).toBeGreaterThan(0)
 await expect(page.getByText('Synthetic prior peer message',{exact:true})).toHaveCount(0)
 await expect(page.getByPlaceholder('Write a message…')).toHaveValue('Synthetic unsent draft')
 expect(sendCalls).toBe(0)
 state='hidden'
 // Force a confirmed refresh with focus; do not depend on a transient error button.
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect.poll(()=>successfulHiddenReads).toBeGreaterThan(0)
 await expect(page.getByText('Synthetic prior peer message',{exact:true})).toHaveCount(0)
 await expect(page.getByPlaceholder('Write a message…')).toHaveValue('Synthetic unsent draft')
 await page.getByRole('button',{name:/Notifications/}).click()
 await expect(page.getByText('Synthetic peer notice',{exact:true})).toHaveCount(0)
 expect(sendCalls).toBe(0)
})
