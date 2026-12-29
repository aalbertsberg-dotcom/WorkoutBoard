const {test,expect}=require('@playwright/test')
test('P3.4–P3.6 filter refusal retains unsent message and never replays it',async({page})=>{
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
 const when='2026-12-20T12:00:00Z'
 let calls=0
 await page.route(/\/rest\/v1\//,async route=>{
  const req=route.request(),u=new URL(req.url()),table=u.pathname.split('/').pop()
  const respond=(body,status=200)=>route.fulfill({status,contentType:'application/json',headers,body:JSON.stringify(body)})
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(table==='workset_notifications')return respond([])
  if(table==='workset_chat_members')return respond([{chat_id:'chat-1',user_id:'account-a'},{chat_id:'chat-1',user_id:'account-b'}])
  if(table==='workset_chats')return respond(u.searchParams.get('id')?.startsWith('eq.')?{program_group_id:null}:[{id:'chat-1',kind:'group',title:'Synthetic training group',updated_at:when}])
  if(table==='workset_chat_messages')return respond([])
  if(table==='send_workset_message'){calls++;return respond({code:'22023',message:'This content cannot be shared. Please revise it.'},400)}
  return respond(null)
 })
 await page.goto('/tests/fixtures/inbox-isolation.html')
 await page.getByRole('button',{name:'Messages',exact:true}).click()
 await page.getByRole('button',{name:/Synthetic training group/}).click()
 const input=page.getByPlaceholder('Write a message…')
 await input.fill('Synthetic forbidden marker')
 await page.getByRole('button',{name:'Send',exact:true}).click()
 await expect(page.getByText('This message cannot be shared. Please revise it. Your draft is saved.')).toBeVisible()
 await expect(input).toHaveValue('Synthetic forbidden marker')
 expect(calls).toBe(1)
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect(input).toHaveValue('Synthetic forbidden marker')
 expect(calls).toBe(1)
})
