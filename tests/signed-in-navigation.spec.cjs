const {test,expect}=require('@playwright/test')

const userId='00000000-0000-4000-8000-000000000001'
async function expandTodayCompleted(page){
 const sheet=page.getByRole('dialog',{name:"Today's completed workouts"})
 const pill=page.locator('.today-completion-pill')
 await expect(pill).toBeVisible()
 if(!await sheet.isVisible())await pill.click()
 await expect(sheet).toBeVisible()
}
async function signedIn(page,{withStartedWalk=false,withStartedStrength=false,withTwoMinuteRest=false,withUnstartedStrength=false,withAlternatingStrength=false,withStrengthSession=false,withOvernightWalk=false,withNotification=false,withChat=false,withSchedule=false,withTrackedPreview=false,withQuickWater=false,withRecoveredSession=false,withAdmin=false,withBatchH=false,newSignup=false,tourCompleted=false,withMissingMaxes=false,withCommunity=false,withGuest=false,seedAuthOnce=false,communityDelay=0,communityGeneratedIdentity=false,withUsernameInvite=false,initialCommunityOptIn=false}={}){
  await page.addInitScript(({user,newSignup,tourCompleted,withGuest,seedAuthOnce})=>{
    // The 4174 WebKit server deliberately uses same-origin mock API calls.
    // A real service worker would bypass Playwright's page routes once it
    // claims the page and send those fake requests to Vite's HTML fallback.
    // Keep this UI regression fixture network-mocked, not an offline SW test.
    if(location.port==='4174'&&'serviceWorker' in navigator){
      Object.defineProperty(navigator.serviceWorker,'register',{
        configurable:true,value:async()=>{throw new Error('Service worker disabled in mocked UI regression')}
      })
    }
    if(seedAuthOnce&&sessionStorage.getItem('workset-e2e-auth-seeded'))return
    if(seedAuthOnce)sessionStorage.setItem('workset-e2e-auth-seeded','1')
    const expires=Math.floor(Date.now()/1000)+86400*365
    localStorage.setItem(['4174','4175'].includes(location.port)?'sb-127-auth-token':'sb-example-auth-token',JSON.stringify({
      access_token:'e2e.mock.access.token',
      refresh_token:'e2e-mock-refresh',
      expires_at:expires,
      expires_in:86400*365,
      token_type:'bearer',
      user:{id:user,aud:'authenticated',role:'authenticated',
        email:withGuest?null:'tester@example.test',email_confirmed_at:withGuest?null:'2026-01-01T00:00:00Z',is_anonymous:withGuest,
        created_at:'2026-01-01T00:00:00Z',user_metadata:newSignup?{workset_welcome_tour:1,...(tourCompleted?{workset_welcome_completed:1}:{})}:{},app_metadata:{}}
    }))
  },{user:userId,newSignup,tourCompleted,withGuest,seedAuthOnce})
  const scheduleDay=new Date();scheduleDay.setDate(scheduleDay.getDate()+7)
  const localDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
  let scheduleRow={id:'00000000-0000-4000-8000-000000000456',user_id:userId,scheduled_date:localDay(scheduleDay),title:'Calendar test workout',status:'planned',workout:{scheduled_explicitly:true,exercises:[]}}
  let quickWater=[]
  let storedMaxes={squat:null,bench:197.33,deadlift:261.33,press:160}
  let storedAliases=[]
  let correctedSession=null
  const initialCorrectionRevision='2026-12-15T10:00:00.000001+00:00'
  let finishedTestSession=null
  let storedRunnerPlan=null
  const runnerRevision='2026-12-15T10:00:00.000001+00:00'
  const workoutWrites=[]
  const cancelWrites=[]
  const maxWrites=[]
  const trackingWrites=[]
  const versionWrites=[]
  let chatRead=false
  const chatId='00000000-0000-4000-8000-000000000301'
  const peerId='00000000-0000-4000-8000-000000000302'
  let communityOptIn=initialCommunityOptIn,communityBlocked=false,communityBodyweight=false,communityRelationship='none'
  const communityActions=[]
  const reportCalls=[]
  const communityWrites=[]
  const inviteEmails=[]
  const inviteFriendship='00000000-0000-4000-8000-000000000303'
  const chatMessages=[{id:'message-1',chat_id:chatId,sender_user_id:peerId,body:'Hello from your teammate',created_at:new Date().toISOString()}]
  // The WebKit test server uses a same-origin mock API, avoiding external DNS and CORS preflight differences. Chromium retains its existing mock endpoint.
  await page.route(/^https:\/\/example\.supabase\.co\/|^http:\/\/127\.0\.0\.1:417[45]\/(?:auth|rest|storage|functions)\/v1\//,async route=>{
    const req=route.request(),url=req.url(),method=req.method()
    const headers={
      'Access-Control-Allow-Origin':'*',
      'Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info',
      'Access-Control-Expose-Headers':'Content-Range'
    }
    if(method==='OPTIONS'){await route.fulfill({status:204,headers});return}
    if(url.includes('/auth/v1/user')){
      const metadata=newSignup?{workset_welcome_tour:1,...(tourCompleted||method==='PUT'?{workset_welcome_completed:1}:{})}:{};
      await route.fulfill({status:200,contentType:'application/json',headers,
        body:JSON.stringify({id:userId,aud:'authenticated',role:'authenticated',email:withGuest?null:'tester@example.test',email_confirmed_at:withGuest?null:'2026-01-01T00:00:00Z',is_anonymous:withGuest,user_metadata:metadata,app_metadata:{}})})
      return
    }
    if(url.includes('/rest/v1/exercise_name_aliases')){
      if(method==='POST'){
        const row=Array.isArray(req.postDataJSON())?req.postDataJSON()[0]:req.postDataJSON()
        storedAliases=[row,...storedAliases.filter(item=>item.alias_key!==row.alias_key)]
        await route.fulfill({status:201,contentType:'application/json',headers,body:'[]'})
      }else if(method==='DELETE'){
        const alias=new URL(url).searchParams.get('alias_key')?.replace(/^eq\./,'')
        storedAliases=storedAliases.filter(item=>item.alias_key!==alias)
        await route.fulfill({status:204,headers})
      }else await route.fulfill({status:200,contentType:'application/json',headers,
        body:JSON.stringify(storedAliases)})
      return
    }
    if(withTrackedPreview&&method==='GET'&&url.includes('/rest/v1/user_program_tracking')){
      const tracks=[{id:'00000000-0000-4000-8000-000000000621',user_id:userId,program_key:'classic:andy-hybrid-12',program_name:'Hybrid training',status:'tracking',started_at:'2026-01-01T00:00:00Z',run_number:1},{id:'00000000-0000-4000-8000-000000000622',user_id:userId,program_key:'classic:andy-531-original-6',program_name:'Original 531',status:'tracking',started_at:'2026-01-01T00:00:00Z',run_number:1}]
      await route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(tracks)})
      return
    }
    if(withQuickWater&&url.includes('/rest/v1/hydration_entries')){
      if(method==='POST'){const payload=req.postDataJSON();for(const row of (Array.isArray(payload)?payload:[payload])){expect(row.user_id).toBe(userId);quickWater=[row,...quickWater.filter(x=>x.id!==row.id)]}}
      await route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(quickWater)})
      return
    }
    if(withSchedule&&url.includes('/rest/v1/planned_workouts')){
      const params=new URL(url).searchParams
      const dateValues=params.getAll('scheduled_date')
      const owns=params.get('user_id')==='eq.'+userId
      const dateMatches=dateValues.every(value=>value.startsWith('eq.')?scheduleRow.scheduled_date===value.slice(3):value.startsWith('gte.')?scheduleRow.scheduled_date>=value.slice(4):value.startsWith('lte.')?scheduleRow.scheduled_date<=value.slice(4):true)
      const status=params.get('status')
      const matches=owns&&dateMatches&&(!status||status==='eq.planned'||status.includes('planned'))
      if(method==='PATCH'){
        expect(owns).toBe(true);expect(status).toBe('eq.planned');expect(params.get('id')).toBe('eq.'+scheduleRow.id);expect(dateMatches).toBe(true)
        scheduleRow={...scheduleRow,...req.postDataJSON()}
        await route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({id:scheduleRow.id})})
      }else await route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(matches?[scheduleRow]:[])})
      return
    }
    if(method==='POST'&&url.includes('/rpc/workset_complete_workout')){
      const {p_plan,p_plan_base,p_session,p_shared}=req.postDataJSON()
      expect(p_plan.user_id).toBe(userId);expect(p_session.user_id).toBe(userId)
      expect(p_plan.id).toBe(p_session.planned_workout_id)
      if(storedRunnerPlan&&p_plan_base.kind==='update'&&storedRunnerPlan.updated_at!==p_plan_base.updatedAt){
        await route.fulfill({status:409,contentType:'application/json',headers,body:JSON.stringify({code:'40001',message:'Plan changed'})});return
      }
      if(!finishedTestSession){finishedTestSession=p_session;workoutWrites.push(p_session)}
      storedRunnerPlan=p_plan
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify({committed:true,session_id:p_session.id})});return
    }
    if(withStartedStrength&&method==='POST'&&url.includes('/rest/v1/training_sessions')){
      const payload=req.postDataJSON()
      finishedTestSession=Array.isArray(payload)?payload[0]:payload
      workoutWrites.push(finishedTestSession)
      const singular=(req.headers()['accept']||'').includes('application/vnd.pgrst.object+json')
      await route.fulfill({status:201,contentType:'application/json',headers,body:JSON.stringify(singular?finishedTestSession:[finishedTestSession])})
      return
    }
    if(withStartedStrength&&method==='GET'&&url.includes('/rest/v1/training_sessions')&&url.includes('planned_workout_id=eq.')){
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(finishedTestSession?[{id:finishedTestSession.id}]:[])})
      return
    }
    if((withStartedStrength||withStartedWalk||withOvernightWalk)&&method==='PATCH'&&url.includes('/rest/v1/planned_workouts')){
      const params=new URL(url).searchParams;
      const patch=req.postDataJSON();
      if(!storedRunnerPlan||params.get('id')!=='eq.'+storedRunnerPlan.id||params.get('user_id')!=='eq.'+userId||params.get('updated_at')!=='eq.'+storedRunnerPlan.updated_at){
        await route.fulfill({status:200,contentType:'application/json',headers,body:'[]'});return
      }
      storedRunnerPlan={...storedRunnerPlan,...patch};
      if(patch.status==='skipped')cancelWrites.push(storedRunnerPlan)
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify([storedRunnerPlan])});return
    }
    if(withStartedStrength && method==='GET' && url.includes('/rest/v1/planned_workouts')){
      if(finishedTestSession&&!new URL(url).searchParams.has('id')){await route.fulfill({status:200,contentType:'application/json',headers,body:'[]'});return}
      const now=new Date().toISOString()
      const row={
        id:'00000000-0000-4000-8000-000000000099',user_id:userId,
        title:'Strength set test',scheduled_date:now.slice(0,10),status:'started',
        created_at:runnerRevision,updated_at:runnerRevision,source_program_name:'Test Workout',
        workout:{version:2,type:'flexible',standalone:true,started_explicitly:true,
          exercises:[{id:'test-press',name:'Strict press',prescription:'4x4',...(withTwoMinuteRest?{rest_seconds:120}:{}),
            done:false,setProgress:[
              {set:1,reps:4,done:!withUnstartedStrength,weight:withUnstartedStrength?'':'90'},
              {set:2,reps:4,done:!withUnstartedStrength,weight:withUnstartedStrength?'':'105'},
              {set:3,reps:4,done:false,weight:''},
              {set:4,reps:4,done:false,weight:''}
            ]}],
          metcon:{activity:'',duration:'',distance:''}}
      }
      if(withAlternatingStrength)row.workout.exercises.push({id:'test-row',name:'Dumbbell Row',prescription:'3x10',done:false,setProgress:[1,2,3].map(set=>({set,reps:10,done:false,weight:'45'}))})
      storedRunnerPlan??=row;
      const requestedId=new URL(url).searchParams.get('id');
      await route.fulfill({status:200,contentType:'application/json',headers,
        body:JSON.stringify((requestedId?requestedId==='eq.'+storedRunnerPlan.id:storedRunnerPlan.status!=='skipped')?[storedRunnerPlan]:[])})
      return
    }
    if(withOvernightWalk && method==='GET' && url.includes('/rest/v1/planned_workouts')){
      const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1)
      const y=[yesterday.getFullYear(),String(yesterday.getMonth()+1).padStart(2,'0'),
        String(yesterday.getDate()).padStart(2,'0')].join('-')
      const now=new Date().toISOString()
      const row={id:'00000000-0000-4000-8000-000000000007',user_id:userId,
        title:'Walk',scheduled_date:y,status:'started',
        created_at:new Date(Date.now()-30*60*1000).toISOString(),updated_at:runnerRevision,
        workout:{version:2,type:'flexible',standalone:true,started_explicitly:true,
          quick_cardio:true,quick_cardio_kind:'walk',exercises:[],
          quick_timer_started_at:new Date(Date.now()-60*1000).toISOString(),
          quick_timer_elapsed_seconds:40,
          metcon:{activity:'Walk',intensity:'Light',duration:'',distance:''}}
      }
      storedRunnerPlan??=row;
      const isPreviousDateRequest=url.includes('scheduled_date=eq.'+y)||url.includes('id=eq.'+row.id)
      await route.fulfill({status:200,contentType:'application/json',headers,
        body:JSON.stringify(isPreviousDateRequest?[storedRunnerPlan]:[])})
      return
    }
    if(withStartedWalk && method==='GET' && url.includes('/rest/v1/planned_workouts')){
      const now=new Date().toISOString()
      const row={
        id:'00000000-0000-4000-8000-000000000002',user_id:userId,
        title:'Walk',scheduled_date:now.slice(0,10),status:'started',
        created_at:runnerRevision,updated_at:runnerRevision,
        workout:{
          version:2,type:'flexible',standalone:true,started_explicitly:true,
          quick_cardio:true,quick_cardio_kind:'walk',
          exercises:[],quick_timer_started_at:null,quick_timer_elapsed_seconds:0,
          metcon:{activity:'Walk',intensity:'Light',duration:'',distance:''}
        }
      }
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify([row])})
      return
    }
    if(withStartedStrength && method==='GET' && url.includes('/rest/v1/training_sessions')){
      const now=new Date().toISOString()
      const names=['Hammer ISO lateral','ISO lateral raises','Cable Lateral Raises','Bench Press']
      const rows=names.map((name,i)=>({
        id:'00000000-0000-4000-8000-'+String(100+i).padStart(12,'0'),
        user_id:userId,title:name,program:'Recent gym activity',
        completed_at:now,session_date:now.slice(0,10),
        workout:{exercises:[{id:'hist-'+i,name,setProgress:[
          {set:1,done:true,weight:40+i*5,actual_reps:10}
        ]}]}
      }))
      const id=new URL(url).searchParams.get('id');
      const list=finishedTestSession?[finishedTestSession,...rows]:rows;
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(id?list.filter(row=>'eq.'+row.id===id):list)})
      return
    }
    if(withStrengthSession && method==='POST' && url.includes('/rpc/workset_correct_training_session')){
      const d=req.postDataJSON()
      if(d.expected_revision!==(correctedSession?.updated_at||initialCorrectionRevision)){
        await route.fulfill({status:409,contentType:'application/json',headers,body:JSON.stringify({code:'40001',message:'Workout changed on another device'})});return
      }
      correctedSession={title:d.new_title,workout:d.new_workout,total_volume:d.new_total_volume,estimated_1rm:d.new_estimated_1rm,bodyweight:d.new_bodyweight,updated_at:new Date().toISOString()}
      await route.fulfill({status:200,contentType:'application/json',headers,body:'null'})
      return
    }
    if(withRecoveredSession && method==='GET' && url.includes('/rest/v1/training_sessions')){
      const now=new Date().toISOString()
      const ex=[['Abductors',2700,90,10],['Other leg one',2360,80,10],['Hamstring curl one legged',1240,50,8],['Leg extensions',2700,90,10],['Leg press',9720,360,12]]
      const row={id:'00000000-0000-4000-8000-000000000004',user_id:userId,title:'Recovered free workout',program:'Custom workout',session_date:now.slice(0,10),completed_at:now,total_volume:18720,workout:{exercises:ex.map(([name,volume,weight,reps])=>({name,done:true,result:'3 completed sets; '+volume+' lb total; heaviest '+weight+' lb for '+reps+' reps'})),recovered_summary:{exact_set_details_available:false,completion_time_known:false,exercises:ex.map(([name,volume,weight,reps])=>({name,volume,completed_sets:3,heaviest:{weight,reps}}))}}}
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify([row])});return
    }
    if(withChat){
      let response
      if(url.includes('/rest/v1/workset_notifications'))response=[{id:'notice-1',kind:'message',title:'New message',body:'Hello from your teammate',related_id:chatId,created_at:new Date().toISOString(),read_at:chatRead?new Date().toISOString():null}]
      else if(url.includes('/rest/v1/workset_chat_members'))response=[{chat_id:chatId,user_id:userId},{chat_id:chatId,user_id:peerId}]
      else if(url.includes('/rest/v1/workset_chats'))response=new URL(url).searchParams.has('id')&&new URL(url).searchParams.get('id').startsWith('eq.')?{program_group_id:null}:[{id:chatId,kind:'direct',title:'Direct message',updated_at:new Date().toISOString()}]
      else if(url.includes('/rest/v1/workset_chat_messages'))response=chatMessages.slice().reverse()
      else if(url.includes('/rpc/mark_workset_chat_read')){chatRead=true;response=null}
      else if(url.includes('/rpc/send_workset_message')){chatMessages.push({id:'message-'+(chatMessages.length+1),chat_id:chatId,sender_user_id:userId,body:req.postDataJSON().message_body,created_at:new Date().toISOString()});response=null}
      if(response!==undefined){await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(response)});return}
    }
    if(withStrengthSession && method==='GET' && url.includes('/rest/v1/training_sessions')){
      const now=new Date().toISOString()
      const row={
        id:'00000000-0000-4000-8000-000000000004',user_id:userId,
        title:'Bench workout',primary_lift:'Bench',program:'Test strength',
        session_date:now.slice(0,10),completed_at:now,legacy_log_id:null,updated_at:initialCorrectionRevision,
        total_volume:990,estimated_1rm:0,
        workout:{version:2,type:'flexible',exercises:[
          {id:'bench',name:'Bench Press',result:'',setProgress:[
            {weight:135,reps:5,done:true},
            {weight:165,reps:5,done:true}
          ]}
        ]}
      }
      if(correctedSession)Object.assign(row,correctedSession)
      const projection=new URL(url).searchParams.get('select')
      const selectedRow=projection&&projection!=='*'?Object.fromEntries(projection.split(',').filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]])):row
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify([selectedRow])})
      return
    }
    if(url.includes('/rpc/workset_admin_user_overview_h')){
      if(!withAdmin){await route.fulfill({status:403,contentType:'application/json',headers,body:JSON.stringify({code:'42501',message:'Admin access required'})});return}
      if(!withBatchH){
        // Production-compatible legacy fixture: staging RPC is not installed.
        await route.fulfill({status:404,contentType:'application/json',headers,body:JSON.stringify({code:'PGRST202',message:'Function not found'})});return
      }
      const rows=[
        {user_id:userId,display_name:'Test Athlete',email:'tester@example.test',is_anonymous:false,workout_count:2,total_volume:1200},
        {user_id:'abcd1234-0000-4000-8000-000000000001',display_name:null,email:null,is_anonymous:true,workout_count:0},
        {user_id:'abcd5678-0000-4000-8000-000000000002',display_name:null,email:null,is_anonymous:true,workout_count:1},
        {user_id:'abcd9012-0000-4000-8000-000000000003',display_name:'New Member',email:'new@example.test',is_anonymous:false,workout_count:0}
      ]
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(rows)})
      return
    }
    if(withAdmin && url.includes('/rpc/admin_user_overview_v2')){
      await route.fulfill({status:200,contentType:'application/json',headers,
        body:JSON.stringify([{user_id:userId,display_name:'Test Athlete',email:'tester@example.test',
          workout_count:2,total_volume:1200,last_workout:null,active_program:'andy-hybrid-12',current_week:1}])})
      return
    }
    if(withAdmin && url.includes('/rpc/admin_set_one_rep_maxes')){
      const data=req.postDataJSON()
      if(Number(data.new_press)===9999){
        await route.fulfill({status:400,contentType:'application/json',headers,
          body:JSON.stringify({message:'Test database refused the 1RM update',code:'P0001'})})
        return
      }
      storedMaxes={
        squat:data.new_squat,bench:data.new_bench,
        deadlift:data.new_deadlift,press:data.new_press
      }
      await route.fulfill({status:200,contentType:'application/json',headers,body:'null'})
      return
    }
    if(method==='POST'&&url.includes('/rpc/workset_save_strength_maxes')){
      const {p_one,p_training,p_one_base,p_training_base}=req.postDataJSON()
      expect(p_one.user_id).toBe(userId);expect(p_training.user_id).toBe(userId)
      expect(['insert','update']).toContain(p_one_base.kind)
      expect(['insert','update']).toContain(p_training_base.kind)
      maxWrites.push(p_one);storedMaxes={...storedMaxes,...p_one}
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify({committed:true,user_id:userId})});return
    }
    if(withMissingMaxes && url.includes('/rest/v1/one_rep_maxes')){
      if(method==='POST'){const payload=req.postDataJSON();const row=Array.isArray(payload)?payload[0]:payload;maxWrites.push(row);storedMaxes={...storedMaxes,...row};await route.fulfill({status:201,contentType:'application/json',headers,body:'[]'});return}
      const singular=(req.headers()['accept']||'').includes('application/vnd.pgrst.object+json')
      const row={user_id:userId,updated_at:'2026-12-15T10:00:00Z',...storedMaxes}
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(singular?row:[row])});return
    }
    if(withMissingMaxes && url.includes('/rest/v1/program_versions')&&method==='POST'){
      versionWrites.push(req.postDataJSON())
      await route.fulfill({status:201,contentType:'application/json',headers,body:JSON.stringify({id:'00000000-0000-4000-8000-000000000777'})});return
    }
    if(withMissingMaxes && url.includes('/rpc/start_program_tracking')){
      trackingWrites.push(req.postDataJSON())
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify({id:'00000000-0000-4000-8000-000000000778'})});return
    }
    if(withAdmin && url.includes('/rest/v1/one_rep_maxes')){
      const singular=(req.headers()['accept']||'').includes('application/vnd.pgrst.object+json')
      const row={user_id:userId,updated_at:'2026-12-15T10:00:00Z',...storedMaxes}
      await route.fulfill({status:200,contentType:'application/json',headers,
        body:JSON.stringify(singular?row:[row])})
      return
    }
    if(url.includes('/rpc/is_workout_admin')){
      await route.fulfill({status:200,contentType:'application/json',headers,body:withAdmin?'true':'false'})
      return
    }
    if(withNotification && url.includes('/rest/v1/workset_notifications') && method==='GET'){
      await route.fulfill({status:200,contentType:'application/json',headers,
        body:JSON.stringify([{
          id:'00000000-0000-4000-8000-000000000099',
          kind:'friend_request',title:'Friend request',
          body:'A friend wants to connect.',related_id:'00000000-0000-4000-8000-000000000098',
          read_at:null,created_at:new Date().toISOString(),resolved_at:null
        }])})
      return
    }
    if(withCommunity&&url.includes('/rpc/workset_community_members')){
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify([{post_id:'community-test-post',user_id:peerId,username:communityGeneratedIdentity?'member-1ae4d9f1186844d5':'community-teammate',status:communityRelationship}])});return
    }
    if(withCommunity&&url.includes('/rpc/workset_community_friend')){
      const {p_post,p_peer,p_action}=req.postDataJSON()
      expect(p_post).toBe('community-test-post');expect(p_peer).toBe(peerId)
      communityActions.push(p_action)
      if(p_action==='send'&&communityRelationship==='none')communityRelationship='outgoing'
      if(p_action==='cancel'&&communityRelationship==='outgoing')communityRelationship='none'
      if(p_action==='accept'&&communityRelationship==='incoming')communityRelationship='accepted'
      if(p_action==='decline'&&communityRelationship==='incoming')communityRelationship='declined'
      if(p_action==='remove'&&communityRelationship==='accepted')communityRelationship='none'
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify({post_id:p_post,user_id:p_peer,username:communityGeneratedIdentity?'member-1ae4d9f1186844d5':'community-teammate',status:communityRelationship})});return
    }
    if(withCommunity&&url.includes('/rest/v1/community_activity')){
      if(method==='DELETE'){communityWrites.push('delete');await route.fulfill({status:204,headers});return}
      if(communityDelay)await new Promise(resolve=>setTimeout(resolve,communityDelay))
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(communityBlocked?[]:[{id:'community-test-post',user_id:peerId,display_name:communityGeneratedIdentity?'Andy':'Member',title:'Bench day',created_at:new Date().toISOString(),summary:{volume:100}}])});return
    }
    if((withCommunity||withChat)&&url.includes('/rpc/workset_report_content')){
      const body=req.postDataJSON();expect(body.p_target).toBe(body.p_kind==='user'?peerId:body.p_kind==='message'?'message-1':'community-test-post');expect(body.p_expected_user).toBe(userId);reportCalls.push(body)
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify('report-receipt')});return
    }
    if(withCommunity&&url.includes('/rpc/workset_set_user_block')){
      const body=req.postDataJSON();expect(body.p_peer).toBe(peerId);expect(body.p_expected_user).toBe(userId)
      communityBlocked=true;await route.fulfill({status:200,contentType:'application/json',headers,body:'true'});return
    }
    if(url.includes('/rest/v1/profiles')){
      if(withCommunity&&method==='PATCH'&&typeof req.postDataJSON()?.community_opt_in==='boolean'){
        expect(new URL(url).searchParams.get('id')).toBe('eq.'+userId)
        communityOptIn=req.postDataJSON().community_opt_in;communityWrites.push(communityOptIn)
      }
      if(withCommunity&&method==='PATCH'&&typeof req.postDataJSON()?.community_share_bodyweight==='boolean'){
        expect(new URL(url).searchParams.get('id')).toBe('eq.'+userId)
        communityBodyweight=req.postDataJSON().community_share_bodyweight
      }
      const row={id:userId,display_name:'Test Athlete',active_program:'andy-hybrid-12',current_week:1,community_opt_in:communityOptIn,community_share_bodyweight:communityBodyweight}
      const singular=(req.headers()['accept']||'').includes('application/vnd.pgrst.object+json')
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(singular?row:[row])})
      return
    }
    if((withCommunity||withUsernameInvite)&&url.includes('/rest/v1/workset_friendships')&&method==='GET'){
      const params=new URL(url).searchParams
      if(params.get('requester_user_id')==='eq.'+userId&&params.get('status')==='eq.pending'&&(params.get('addressee_user_id')==='eq.'+peerId||params.get('addressee_display_name')==='eq.@training-partner')){
        await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify([{id:inviteFriendship,requester_user_id:userId,addressee_user_id:peerId,status:'pending',addressee_display_name:'@training-partner'}])});return
      }
    }
    if(withUsernameInvite&&url.includes('/rpc/workset_friend_identities')&&req.postDataJSON()?.p_friendships?.includes(inviteFriendship)){
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify([{friendship_id:inviteFriendship,user_id:peerId,username:'training-partner'}])});return
    }
    if((withCommunity||withUsernameInvite)&&url.includes('/functions/v1/workset-invite-email')){
      const payload=req.postDataJSON();expect(payload).toEqual({kind:'friend_request',related_id:inviteFriendship});inviteEmails.push(payload)
      await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify({status:communityGeneratedIdentity?'opted_out':'sent'})});return
    }
    if(url.includes('/rpc/workset_friend_identities')){
      await route.fulfill({status:404,contentType:'application/json',headers,body:JSON.stringify({code:'PGRST202',message:'Function not found'})});return
    }
    if(url.includes('/rpc/')){
      await route.fulfill({status:200,contentType:'application/json',headers,body:'[]'})
      return
    }
    await route.fulfill({status:200,contentType:'application/json',headers,body:'[]'})
  })
  await page.goto('/')
  if(new URL(page.url()).port==='4174'){
    // Fail immediately if a worker ever takes control of this fixture.
    expect(await page.evaluate(()=>Boolean(navigator.serviceWorker?.controller))).toBe(false)
  }
  return {workoutWrites,maxWrites,trackingWrites,versionWrites,communityWrites,cancelWrites,inviteEmails,reportCalls,setRemoteBodyweight:value=>{communityBodyweight=value},communityActions,setCommunityRelationship:value=>{communityRelationship=value}}
}
test('Real signed-in WorkSet navigates Today, Together, Plan, Board and Me without errors',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page)
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
  const nav=page.viewportSize().width<700
    ?page.getByRole('navigation',{name:'Workset mobile navigation'})
    :page.locator('.primary-nav')
  await expect(nav).toBeVisible()
  for(const [label,title] of [['Together','Together'],['Plan','Plan'],['Board','Whiteboard'],['Today','Today']]){
    await nav.getByRole('button',{name:label}).click()
    await expect(page.locator('.app-header h1')).toHaveText(title)
  }
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  await expect(page.getByRole('button',{name:/Workout History/})).toBeVisible()
  await expect(page.getByRole('button',{name:/Progress & Analytics/})).toBeVisible()
  expect(errors).toEqual([])
})
test('Real signed-in History and Progress shortcuts keep navigation working',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  await page.getByRole('button',{name:/Workout History/}).click()
  await expect(page.locator('.app-header h1')).toHaveText('History')
  await page.getByRole('button',{name:'← Back'}).first().click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  await page.getByRole('button',{name:/Progress & Analytics/}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Progress')
  expect(errors).toEqual([])
})

test('Resuming an active Walk renders GPS status without crashing',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page,{withStartedWalk:true})
  await expect(page.locator('.quick-cardio-runner')).toBeVisible({timeout:15000})
  await expect(page.locator('.quick-cardio-gps-badge')).toBeVisible()
  await expect(page.locator('.workset-crash-screen')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Active Walk has compact details and opens manual distance on demand',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page,{withStartedWalk:true})
  await expect(page.locator('.quick-cardio-runner')).toBeVisible({timeout:15000})
  const show=page.getByRole('button',{name:'Add details / manual distance'})
  await expect(show).toBeVisible()
  await expect(page.locator('.quick-cardio-field input')).toHaveCount(0)
  await show.click()
  await expect(page.getByRole('button',{name:'Hide details'})).toHaveAttribute('aria-expanded','true')
  await expect(page.getByPlaceholder('e.g. 2.5 mi')).toBeVisible()
  await page.getByRole('button',{name:'Hide details'}).click()
  await expect(page.getByPlaceholder('e.g. 2.5 mi')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Today timer offers an optional BPM mode without affecting the rest timer',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page)
  const timer=page.locator('.training-timer-panel')
  await timer.locator('summary').click()
  await timer.getByRole('button',{name:'Beats'}).click()
  await expect(timer.getByRole('spinbutton',{name:'Beats per minute'})).toHaveValue('120')
  await timer.getByRole('checkbox',{name:'Sound'}).uncheck()
  // Dispatch a rest event during the same click, before a passive effect
  // could propagate the metronome's active flag to the header.
  await page.evaluate(()=>{
    const start=Array.from(document.querySelectorAll('.training-timer-panel button')).find(b=>b.textContent==='Start beats')
    window.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('workoutboard:rest-timer',{detail:{seconds:60}})),{once:true})
    start.click()
  })
  // Starting minimizes the header, and automatic Rest cannot interrupt Beats.
  await expect(timer).not.toHaveAttribute('open','')
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('workoutboard:rest-timer',{detail:{seconds:60}})))
  await expect(page.locator('.header-timer-live')).toContainText('120 BPM')
  await timer.locator('summary').click()
  await expect(timer.getByRole('button',{name:'Stop beats'})).toBeVisible()
  await timer.getByRole('button',{name:'Stop beats'}).click()
  await timer.getByRole('button',{name:'Rest'}).click()
  await expect(timer.getByRole('button',{name:'Start'})).toBeVisible()
  expect(errors).toEqual([])
})

test('Walk includes an independent optional beat timer with adjustable tempo',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page,{withStartedWalk:true})
  const beats=page.locator('.beats-timer.beats-compact')
  await expect(beats).toBeVisible()
  await beats.locator('summary').click()
  const input=beats.getByRole('spinbutton',{name:'Beats per minute'})
  await input.fill('135')
  await input.blur()
  await beats.getByRole('checkbox',{name:'Sound'}).uncheck()
  await beats.getByRole('button',{name:'Start beats'}).click()
  await expect(beats.locator('summary')).toContainText('135 BPM · Playing')
  await beats.getByRole('button',{name:'Stop beats'}).click()
  await expect(beats.locator('summary')).toContainText('Optional cadence')
  expect(errors).toEqual([])
})

test('Completed strength records do not automatically become new PR announcements',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page,{withStrengthSession:true})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Progress & Analytics/}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Progress')
  const overview=page.locator('.recent-pr-home')
  await expect(overview).toContainText('No PRs yet',{timeout:15000})
  await page.locator('.progress-section-tabs').getByRole('button',{name:'History'}).click()
  await page.locator('.advanced-tabs').getByRole('button',{name:'Records'}).click()
  await expect(page.locator('.rep-pr-card')).toContainText('Bench Press')
  await expect(page.locator('.rep-pr-card')).toContainText('165 lb')
  expect(errors).toEqual([])
})

test('Progress tabs stay in one browser Back step and data entry is in Me',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page,{withStrengthSession:true})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Progress & Analytics/}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Progress')
  const depth=await page.evaluate(()=>window.history.state?.worksetDepth)
  expect(depth).toBe(1)
  const tabs=page.locator('.progress-section-tabs')
  for(const section of ['Strength','Cardio','Body & Photos','Overview','Strength']){
    await tabs.getByRole('button',{name:section,exact:true}).click()
    await expect(tabs.getByRole('button',{name:section,exact:true})).toHaveAttribute('aria-current','page')
    expect(await page.evaluate(()=>window.history.state?.worksetDepth)).toBe(depth)
  }
  await expect(page.locator('.progress-saved-maxes')).toBeVisible()
  await expect(page.locator('.progress-saved-maxes input')).toHaveCount(0)
  await page.getByRole('button',{name:'← Back'}).first().click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  expect(errors).toEqual([])
})

test('Track & Update opens saved 1RM editor; charts remain read-only',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page,{withStrengthSession:true})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Progress & Analytics/}).click()
  await page.locator('.progress-section-tabs').getByRole('button',{name:'Strength'}).click()
  await expect(page.locator('.progress-saved-maxes')).toBeVisible()
  await page.locator('.progress-saved-maxes').getByRole('button',{name:/Track.*update saved 1RMs/}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  const track=page.locator('[data-me-section="strength"]')
  await expect(track.locator(':scope > .me-section-title > .me-section-toggle')).toHaveAttribute('aria-expanded','true')
  await expect(track.getByRole('spinbutton',{name:'Bench'})).toBeVisible()
  expect(errors).toEqual([])
})

test('Weight & Measurements charts are view-only; Track contains a bodyweight input',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Progress & Analytics/}).click()
  await page.locator('.progress-section-tabs').getByRole('button',{name:'Body & Photos'}).click()
  await expect(page.locator('.quick-weight-form')).toHaveCount(0)
  await expect(page.locator('.measurement-edit-card')).toHaveCount(0)
  await page.locator('.progress-weight-readonly').getByRole('button',{name:/Track weight/}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  const track=page.locator('[data-me-section="measurements"]')
  await expect(track.locator('.me-section-toggle')).toHaveAttribute('aria-expanded','true')
  await expect(track.getByRole('button',{name:/Bodyweight/})).toBeVisible()
  expect(errors).toEqual([])
})

test('Primary destinations do not accumulate browser history',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page)
  const bottom=page.getByRole('navigation',{name:'Workset mobile navigation'})
  for(const name of ['Together','Plan','Board','Today','Together']){
    const visibleNav=bottom.or(page.locator('.primary-nav')).filter({visible:true})
    const button=visibleNav.getByRole('button',{name,exact:true})
    await expect(button).toBeVisible()
    await button.click()
    expect(await page.evaluate(()=>window.history.state?.worksetDepth)).toBe(0)
  }
  expect(errors).toEqual([])
})

test('Board draft survives switching tabs and Move drags a saved stroke',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page)
  const nav=page.viewportSize().width<700
    ?page.getByRole('navigation',{name:'Workset mobile navigation'})
    :page.locator('.primary-nav')
  await nav.getByRole('button',{name:'Board'}).click()
  const board=page.locator('.draw-board-section')
  await expect(board).toBeVisible({timeout:15000})
  await board.getByRole('button',{name:'Line'}).click()
  const canvas=board.locator('canvas')
  await canvas.scrollIntoViewIfNeeded()
  const r=await canvas.boundingBox()
  const p=(x,y)=>({x:r.x+x*r.width,y:r.y+y*r.height})
  await page.mouse.move(p(.2,.25).x,p(.2,.25).y);await page.mouse.down()
  await page.mouse.move(p(.65,.65).x,p(.65,.65).y,{steps:6});await page.mouse.up()
  const key='workset-board-draft-v1:00000000-0000-4000-8000-000000000001:unsaved'
  await expect.poll(async()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.items?.length,key)).toBe(1)
  await nav.getByRole('button',{name:'Today'}).click()
  await nav.getByRole('button',{name:'Board'}).click()
  await expect(board).toBeVisible({timeout:15000})
  // The returned page appears before its async Board load finishes.
  await expect(canvas).toHaveAttribute('data-loaded','true',{timeout:15000})
  await expect.poll(async()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.items?.length,key)).toBe(1)
  await board.getByRole('button',{name:'Move',exact:true}).click()
  const savedShape=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).items[0],key)
  const before=savedShape.start.x
  await canvas.scrollIntoViewIfNeeded()
  const restored=await canvas.boundingBox()
  const q=(x,y)=>({x:restored.x+x*restored.width,y:restored.y+y*restored.height})
  // Grab the actual center of the restored line, not an approximate pixel.
  const grab={x:(savedShape.start.x+savedShape.end.x)/2,y:(savedShape.start.y+savedShape.end.y)/2}
  const hitPoint=q(grab.x,grab.y)
  expect(hitPoint.y).toBeGreaterThanOrEqual(0)
  expect(hitPoint.y).toBeLessThan(page.viewportSize().height)
  await page.mouse.move(hitPoint.x,hitPoint.y)
  await page.mouse.down()
  await page.mouse.move(q(grab.x+.1,grab.y+.04).x,q(grab.x+.1,grab.y+.04).y,{steps:12})
  await page.mouse.up()
  await expect.poll(async()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).items[0].start.x,key)).toBeGreaterThan(before)
  expect(errors).toEqual([])
})

test('AMRAP minimizes, remains active across Board and cannot be silently replaced',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page)
  const timer=page.locator('.training-timer-panel')
  await timer.locator('summary').click()
  await timer.getByRole('button',{name:'AMRAP'}).click()
  await timer.getByRole('button',{name:'Start',exact:true}).click()
  await expect(timer).not.toHaveAttribute('open','')
  await expect(timer.locator('.header-timer-live')).toContainText('AMRAP')
  await timer.locator('summary').click()
  await expect(timer.getByRole('button',{name:'Pause'})).toBeVisible()
  await page.evaluate(()=>window.dispatchEvent(new Event('workoutboard:stop-rest-timer')))
  await expect(timer.getByRole('button',{name:'Pause'})).toBeVisible()
  await timer.getByRole('button',{name:'EMOM'}).click()
  await expect(timer).toContainText('Pause and reset')
  const nav=page.viewportSize().width<700
    ?page.getByRole('navigation',{name:'Workset mobile navigation'})
    :page.locator('.primary-nav')
  const board=nav.getByRole('button',{name:'Board'})
  // The dropdown must not intercept navigation even while the timer is open.
  await expect(timer).toHaveAttribute('open','')
  expect(await board.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})).toBe(true)
  await board.click()
  await expect(page.locator('.header-timer-live')).toContainText('AMRAP')
  await timer.locator('summary').click()
  await expect(page.locator('.app-header h1')).toHaveText('Whiteboard')
  await expect(timer.getByRole('button',{name:'Pause'})).toBeVisible()
  await timer.getByRole('button',{name:'Pause'}).click()
  await timer.getByRole('button',{name:'Reset'}).click()
  await timer.getByRole('button',{name:'EMOM'}).click()
  await timer.getByRole('button',{name:'Start',exact:true}).click()
  await expect(timer).not.toHaveAttribute('open','')
  await timer.locator('summary').click()
  await expect(timer).toContainText('Minute 1 /')
  expect(errors).toEqual([])
})

test('Beats remains mounted and can be stopped after visiting Board',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page)
  const timer=page.locator('.training-timer-panel')
  await timer.locator('summary').click()
  await timer.getByRole('button',{name:'Beats'}).click()
  await timer.getByRole('checkbox',{name:'Sound'}).uncheck()
  await timer.getByRole('button',{name:'Start beats'}).click()
  await expect(timer).not.toHaveAttribute('open','')
  await expect(timer.locator('.header-timer-live')).toContainText('120 BPM')
  const nav=page.viewportSize().width<700
    ?page.getByRole('navigation',{name:'Workset mobile navigation'})
    :page.locator('.primary-nav')
  await nav.getByRole('button',{name:'Board'}).click()
  await expect(page.locator('.header-timer-live')).toContainText('120 BPM')
  await nav.getByRole('button',{name:'Today'}).click()
  await timer.locator('summary').click()
  await expect(timer.getByRole('button',{name:'Stop beats'})).toBeVisible()
  await timer.getByRole('button',{name:'Stop beats'}).click()
  await expect(page.locator('.header-timer-live')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Main Board can be cleared after confirmation without deleting a saved board',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page)
  const nav=page.viewportSize().width<700
    ?page.getByRole('navigation',{name:'Workset mobile navigation'})
    :page.locator('.primary-nav')
  await nav.getByRole('button',{name:'Board'}).click()
  const board=page.locator('.draw-board-section')
  await expect(board).toBeVisible({timeout:15000})
  const clearButton=board.getByRole('button',{name:'Clear Main Board'})
  await expect(clearButton).toHaveCount(1)
  await expect(board.getByRole('button',{name:'Clear drawing',exact:true})).toHaveCount(0)
  await expect(board.getByRole('button',{name:'Delete board',exact:true})).toHaveCount(0)
  const canvas=board.locator('canvas')
  await expect(canvas).toHaveAttribute('data-loaded','true',{timeout:15000})
  await expect(clearButton).toBeEnabled()
  await board.getByRole('button',{name:'Line'}).click()
  await expect(canvas).toHaveAttribute('data-tool','line')
  await canvas.scrollIntoViewIfNeeded()
  const rect=await canvas.boundingBox()
  // Check that the real pointer coordinates land on the canvas, not a
  // sticky header or an off-screen portion of the drawing area.
  await expect.poll(()=>canvas.evaluate(el=>{
    const r=el.getBoundingClientRect()
    return document.elementFromPoint(r.x+r.width*.2,r.y+r.height*.25)===el
  })).toBe(true)
  await page.mouse.move(rect.x+rect.width*.2,rect.y+rect.height*.25)
  await page.mouse.down()
  await page.mouse.move(rect.x+rect.width*.6,rect.y+rect.height*.6,{steps:5})
  await page.mouse.up()
  const draftKey='workset-board-draft-v1:'+userId+':unsaved'
  await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.items?.length,draftKey)).toBe(1)
  await clearButton.click()
  await expect(page.getByRole('alertdialog')).toContainText('Clear the unsaved Main Board?')
  await page.getByRole('alertdialog').getByRole('button',{name:'Cancel'}).click()
  await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.items?.length,draftKey)).toBe(1)
  await clearButton.click()
  await page.getByRole('alertdialog').getByRole('button',{name:'Confirm'}).click()
  await expect(board.locator('canvas')).toBeVisible()
  await expect.poll(()=>page.evaluate(k=>localStorage.getItem(k),draftKey)).toBeNull()
  expect(errors).toEqual([])
})

test('Intervals mobile countdown and inputs never extend past the phone width',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.setViewportSize({width:360,height:780})
  await signedIn(page)
  const timer=page.locator('.training-timer-panel')
  await timer.locator('summary').click()
  await timer.getByRole('button',{name:'Intervals'}).click()
  const elements='.timer-display,.timer-display strong,.timer-round,.timer-phase,.timer-settings-grid input,.timer-controls button'
  for(const width of [320,360,390]){
    await page.setViewportSize({width,height:780})
    const layout=await page.evaluate(selector=>{
      const viewport=document.documentElement.clientWidth
      const panel=document.querySelector('.header-timer-dropdown').getBoundingClientRect()
      return [...document.querySelectorAll(selector)].filter(x=>x.getClientRects().length)
        .map(x=>({tag:x.tagName,text:x.textContent?.trim().slice(0,30),right:x.getBoundingClientRect().right,
          left:x.getBoundingClientRect().left,panelRight:panel.right,viewport}))
    },elements)
    expect(layout.length).toBeGreaterThan(5)
    for(const item of layout){
      expect(item.left,item.text).toBeGreaterThanOrEqual(-1)
      expect(item.right,item.text).toBeLessThanOrEqual(item.panelRight+1)
      expect(item.right,item.text).toBeLessThanOrEqual(width+1)
    }
  }
  await timer.getByRole('button',{name:'Start',exact:true}).click()
  await expect(timer).not.toHaveAttribute('open','')
  await expect(timer.locator('.header-timer-live')).toBeVisible()
  await timer.locator('summary').click()
  await expect(timer.locator('.timer-phase')).toContainText('WORK')
  await expect(timer.locator('.timer-round')).toContainText('Round 1 /')
  await expect(timer.locator('.timer-display strong')).toBeVisible()
  expect(errors).toEqual([])
})

test('Weight entry stays readable with the keyboard open on narrow phones',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:360,height:780})
  await signedIn(page)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.locator('.me-main-menu').getByRole('button',{name:/Training & Goals/}).click()
  const section=page.locator('[data-me-section="measurements"]')
  await section.locator('.me-section-toggle').click()
  await expect(section.locator('.measurement-edit-card').first()).toBeVisible({timeout:15000})
  for(const width of [320,360,390]){
    await page.setViewportSize({width,height:780})
    const card=section.locator('.measurement-edit-card').first()
    const opener=card.locator('button.measurement-edit-main')
    if(await opener.count())await opener.click()
    const field=section.getByRole('spinbutton',{name:'Enter Bodyweight in lb'})
    await field.fill('197.33')
    await expect(field).toHaveValue('197.33')
    await expect(card.locator('.measurement-entry-preview')).toHaveText('197.33 lb')
    const layout=await page.evaluate(()=>{
      const panel=document.querySelector('.measurement-edit-card.editing')
      const field=panel.querySelector('.measurement-inline-row input')
      const bounds=field.getBoundingClientRect(),card=panel.getBoundingClientRect()
      return {inputWidth:bounds.width,inputRight:bounds.right,cardRight:card.right,
        viewport:document.documentElement.clientWidth,cardWidth:card.width}
    })
    // The value preview makes the entire number visible even on a 320px phone.
    expect(layout.inputWidth).toBeGreaterThan(90)
    expect(layout.cardWidth).toBeGreaterThan(240)
    expect(layout.inputRight).toBeLessThanOrEqual(layout.cardRight+1)
    expect(layout.cardRight).toBeLessThanOrEqual(layout.viewport+1)
  }
  await section.getByRole('button',{name:'Cancel Bodyweight edit'}).click()
  expect(errors).toEqual([])
})

test('Editing a saved 1RM has a stable readable input on narrow phones',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:320,height:780})
  await signedIn(page)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.locator('.me-main-menu').getByRole('button',{name:/Training & Goals/}).click()
  const strength=page.locator('[data-me-section="strength"]')
  await strength.locator('.me-section-toggle').click()
  const field=strength.locator('#me-max-Bench')
  await field.fill('197.33')
  await expect(field).toHaveValue('197.33')
  const layout=await field.evaluate(input=>{
    const active=input.closest('.me-max-field'),field=input.getBoundingClientRect(),parent=active.getBoundingClientRect()
    return {width:field.width,parentWidth:parent.width,right:field.right,parentRight:parent.right}
  })
  expect(layout.width).toBeGreaterThan(140)
  expect(layout.right).toBeLessThanOrEqual(layout.parentRight+1)
  expect(errors).toEqual([])
})

test('a started Walk from yesterday resumes after refresh instead of vanishing at midnight',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page,{withOvernightWalk:true})
  await expect(page.locator('.quick-cardio-runner')).toBeVisible({timeout:15000})
  await expect(page.locator('.quick-cardio-timer-state')).toHaveText('TIMING NOW')
  await expect(page.locator('.quick-cardio-runner').getByRole('button',{name:'Pause'})).toBeVisible()
  await page.reload()
  await expect(page.locator('.quick-cardio-runner')).toBeVisible({timeout:15000})
  await expect(page.locator('.quick-cardio-timer-state')).toHaveText('TIMING NOW')
  expect(errors).toEqual([])
})


test('Today keeps workouts first and offers Food & Water as the final activity choice',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page)
  await expect(page.getByRole('heading',{name:'What are we doing today?'})).toBeVisible({timeout:15000})
  await expect(page.locator('.nutrition-today-card')).toHaveCount(0)
  const choices=page.locator('.today-choice-grid > button')
  const nutrition=choices.last()
  await expect(nutrition).toHaveClass(/today-choice-nutrition/)
  await expect(nutrition).toContainText('Food & Water')
  await expect(page.locator('.today-week-summary')).toContainText('recorded workouts')
  await expect(nutrition).toContainText('oz water')
  await expect(page.getByRole('button',{name:/Walk Time, distance or both/})).toBeVisible()
  await nutrition.click()
  await expect(page.locator('.app-header h1')).toHaveText('Nutrition')
  await expect(page.getByRole('heading',{name:'Nutrition & hydration'})).toBeVisible()
  await expect(page.getByRole('button',{name:'← Back',exact:true})).toHaveCount(1)
  await page.getByRole('button',{name:'← Back',exact:true}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Today')
  await expect(page.getByRole('heading',{name:'What are we doing today?'})).toBeVisible()
  expect(errors).toEqual([])
})

test('Header bell previews notifications; full inbox opens inside Me, not over Today',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page,{withNotification:true})
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
  const bell=page.getByRole('button',{name:/1 unread WorkSet notifications/})
  await expect(bell).toBeVisible({timeout:12000})
  const bellPosition=await bell.boundingBox()
  const messagesPosition=await page.getByRole('button',{name:'Open messages'}).boundingBox()
  expect(Math.abs(bellPosition.y-messagesPosition.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(bellPosition.height-messagesPosition.height)).toBeLessThanOrEqual(1)
  await bell.click()
  const preview=page.getByRole('region',{name:'Recent notifications'})
  await expect(preview).toBeVisible()
  await expect(preview.getByText('Friend request',{exact:true})).toBeVisible()
  await expect(page.locator('.ws-inbox-panel')).toHaveCount(0)
  const box=await preview.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(-1)
  expect(box.x+box.width).toBeLessThanOrEqual(page.viewportSize().width+1)
  await preview.getByRole('button',{name:'View all in Me'}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  const inboxPage=page.locator('.me-view-inbox')
  await expect(inboxPage).toBeVisible()
  const full=inboxPage.locator('.ws-inbox-inline')
  await expect(full).toBeVisible()
  expect(await full.evaluate(el=>getComputedStyle(el).position)).toBe('relative')
  await expect(page.locator('.ws-inbox-backdrop')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Header messages icon opens a full Me inbox page; Me navigation returns home',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page)
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
  const bell=page.locator('.app-header .ws-bell')
  const messages=page.getByRole('button',{name:'Open messages'})
  await expect(messages).toBeVisible()
  const b=await bell.boundingBox(),m=await messages.boundingBox()
  expect(Math.abs(b.y-m.y)).toBeLessThanOrEqual(2)
  expect(Math.abs(m.height-b.height)).toBeLessThanOrEqual(2)
  await expect(page.locator('.app-header .account-chip')).toHaveCount(0)
  await messages.click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  await expect(page.locator('.me-view-inbox')).toBeVisible()
  await expect(page.locator('.ws-inbox-tabs .selected')).toContainText('Messages')
  await expect(page.locator('.me-main-menu')).toHaveCount(0)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await expect(page.locator('.me-view-home')).toBeVisible()
  await expect(page.locator('.me-main-menu button')).toHaveCount(7)
  await expect(page.locator('.me-main-menu').getByRole('button',{name:/Help & Tips/})).toBeVisible()
  expect(errors).toEqual([])
})

test('Empty notification preview is compact and header controls align',async({page})=>{
  await signedIn(page)
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
  const bell=page.locator('.app-header .ws-bell')
  const messages=page.getByRole('button',{name:'Open messages'})
  await expect(bell).toBeVisible()
  const bellBox=await bell.boundingBox(),messageBox=await messages.boundingBox()
  expect(Math.abs(bellBox.y-messageBox.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(bellBox.height-messageBox.height)).toBeLessThanOrEqual(1)
  await bell.click()
  const preview=page.getByRole('region',{name:'Recent notifications'})
  await expect(preview).toBeVisible()
  await expect(preview.getByRole('button',{name:'Open inbox & messages'})).toBeVisible()
  const box=await preview.boundingBox()
  expect(box.width).toBeLessThanOrEqual(265)
  expect(box.x).toBeGreaterThanOrEqual(-1)
  expect(box.x+box.width).toBeLessThanOrEqual(page.viewportSize().width+1)
})

test('Planned strength runner finishes after two sets, deletes a set, and records a drop stage',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page,{withStartedStrength:true})
  const exercise=page.locator('.flex-exercise').filter({hasText:'Strict press'})
  await expect(exercise).toBeVisible({timeout:15000})
  await expect(exercise.locator('.set-progress-button')).toHaveCount(4)
  await expect(exercise.getByRole('button',{name:/Finish exercise \(2 of 4 sets\)/})).toBeVisible()
  await exercise.locator('.finish-exercise-early').click()
  await expect(exercise.locator('.set-progress-button.skipped')).toHaveCount(2)
  await expect(exercise.locator('.set-progress-button.done')).toHaveCount(2)
  await exercise.getByRole('button',{name:'Delete set 4'}).click()
  await expect(exercise.locator('.set-progress-button')).toHaveCount(3)
  await expect(exercise.locator('.set-progress-button.skipped')).toHaveCount(1)
  await exercise.getByRole('button',{name:'+ Drop set'}).click()
  await expect(exercise.locator('.set-progress-button')).toHaveCount(6)
  await expect(exercise.getByText('Drop stage 1')).toBeVisible()
  await exercise.getByRole('button',{name:'Complete Drop 1'}).click()
  await expect(page.getByText('Enter the actual reps completed for this drop stage.')).toBeVisible()
  await exercise.locator('.current-set-reps input').fill('11')
  await exercise.getByRole('button',{name:'Complete Drop 1'}).click()
  await expect(exercise.locator('.set-progress-button.done')).toHaveCount(3)
  await expect(exercise.getByText('Drop stage 2')).toBeVisible()
  expect(errors).toEqual([])
})

test('Batch H Admin filters only confirmed zero-workout guests and keeps deletion disabled outside staging',async({page})=>{
  await signedIn(page,{withAdmin:true,withBatchH:true})
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Administration/}).click()
  const rows=page.locator('.admin-user-row')
  await expect(rows).toHaveCount(3)
  await expect(rows.filter({hasText:'Guest-ABCD5678'})).toContainText('1 workout')
  await expect(rows.filter({hasText:'New Member'})).toBeVisible()
  await expect(rows.filter({hasText:'Guest-ABCD1234'})).toHaveCount(0)
  await page.getByRole('checkbox',{name:/Show zero-workout guests/}).check()
  await expect(rows).toHaveCount(4)
  await expect(rows.filter({hasText:'Guest-ABCD1234'})).toBeVisible()
  await page.getByRole('checkbox',{name:/Show zero-workout guests/}).uncheck()
  await expect(rows).toHaveCount(3)
  const queue=page.getByRole('region',{name:'Account deletion requests'})
  await expect(queue.getByText('Not enabled in production',{exact:true})).toBeVisible()
  await expect(queue.getByRole('button',{name:'Load deletion requests'})).toBeDisabled()
  await rows.filter({hasText:'Test Athlete'}).click()
  const deletion=page.getByRole('region',{name:'Delete user',exact:true})
  await expect(deletion.getByText('Not enabled in production',{exact:true})).toBeVisible()
  const disabled=deletion.getByRole('button',{name:'Request user deletion'})
  await expect(disabled).toBeDisabled()
  await expect(disabled).toHaveCSS('background-color','rgb(38, 51, 68)')
  await expect(disabled).toHaveCSS('cursor','not-allowed')
  await expect(disabled).toHaveAccessibleDescription(/requests and fulfillment are disabled/i)
})

test('Admin 1RM save confirms persisted weights directly under Save button',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page,{withAdmin:true})
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Administration/}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Admin')
  await page.locator('.admin-user-row').first().click()
  const card=page.locator('.simple-card').filter({has:page.getByRole('heading',{name:'Coach training numbers'})})
  await expect(card).toBeVisible()
  await card.getByLabel('Press').fill('165.50')
  await card.getByRole('button',{name:'Save 1 rep maxes'}).click()
  const saved=card.locator('.admin-max-save-feedback.success')
  await expect(saved).toBeVisible()
  await expect(saved).toContainText('1RMs saved and verified')
  await expect(saved).toContainText('Confirmed at')
  await card.getByLabel('Bench').fill('202.5')
  await expect(saved).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Admin 1RM database rejection is visibly reported beside Save',async({page})=>{
  await signedIn(page,{withAdmin:true})
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Administration/}).click()
  await page.locator('.admin-user-row').first().click()
  const card=page.locator('.simple-card').filter({has:page.getByRole('heading',{name:'Coach training numbers'})})
  await card.getByLabel('Press').fill('9999')
  await card.getByRole('button',{name:'Save 1 rep maxes'}).click()
  await expect(card.getByRole('alert')).toContainText('Test database refused')
  await expect(card.locator('.admin-max-save-feedback.success')).toHaveCount(0)
})

test('Exercise entry suggests only a few past names, supports manual match and rename',async({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await signedIn(page,{withStartedStrength:true})
  await expect(page.locator('.flex-exercise').first()).toBeVisible({timeout:15000})
  await page.locator('.quick-add-exercise').click()
  const add=page.locator('.add-exercise-card')
  await add.getByRole('textbox',{name:'Exercise name to add'}).fill('lat')
  const suggestions=page.getByRole('group',{name:'Matching exercise names'})
  await expect(suggestions).toBeVisible()
  expect(await suggestions.getByRole('button').count()).toBeLessThanOrEqual(5)
  await suggestions.getByRole('button',{name:/ISO lateral raises/}).click()
  await expect(add.getByRole('textbox',{name:'Exercise name to add'})).toHaveValue('ISO lateral raises')
  await add.getByRole('button',{name:'Add',exact:true}).click()
  const exercise=page.locator('.flex-exercise').filter({hasText:'ISO lateral raises'})
  await expect(exercise).toBeVisible()
  await exercise.getByText('Match exercise history',{exact:true}).click()
  await exercise.getByRole('textbox',{name:/Find a matching past exercise for ISO lateral raises/}).fill('hammer')
  const match=page.getByRole('group',{name:'Matching exercise names'})
  await expect(match.getByRole('button',{name:/Hammer ISO lateral/})).toBeVisible()
  await match.getByRole('button',{name:/Hammer ISO lateral/}).click()
  page.once('dialog',dialog=>dialog.accept())
  await exercise.getByRole('button',{name:'Link history'}).click()
  await expect(exercise.getByText('Linked to')).toBeVisible()
  const rename=exercise.locator('.exercise-rename-inline')
  await rename.locator('summary').click()
  await rename.getByRole('textbox',{name:/Change exercise name/}).fill('Cable Lateral Raises')
  await rename.getByRole('button',{name:'Use name'}).click()
  await expect(page.locator('.flex-exercise').filter({hasText:'Cable Lateral Raises'})).toBeVisible()
  expect(errors).toEqual([])
})

test('Me can link and unlink names later; previous workout records remain untouched',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page,{withStartedStrength:true})
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Me')
  await page.locator('.me-main-menu').getByRole('button',{name:/Training & Goals/}).click()
  await page.locator('[data-me-section="exercise-names"] .me-section-toggle').click()
  const manager=page.getByRole('region',{name:'Manage exercise names'}).or(page.locator('.exercise-history-manager'))
  await expect(manager).toBeVisible()
  await manager.getByRole('textbox',{name:'Exercise to match'}).fill('iso lat')
  await page.getByRole('group',{name:'Matching exercise names'})
    .getByRole('button',{name:/ISO lateral raises/}).click()
  await manager.getByRole('textbox',{name:'Preferred exercise name'}).fill('hammer')
  const preferredSuggestions=page.getByRole('group',{name:'Matching exercise names'})
  await expect(preferredSuggestions).toBeVisible()
  await expect.poll(async()=>{
    const list=await preferredSuggestions.boundingBox()
    const nav=await page.locator('.app-level-mobile-nav').boundingBox()
    return Boolean(list&&(!nav||list.y+list.height<=nav.y+1))
  }).toBe(true)
  await preferredSuggestions.getByRole('button',{name:/Hammer ISO lateral/}).click()
  page.once('dialog',dialog=>dialog.accept())
  await manager.getByRole('button',{name:'Link exercise history'}).click()
  await expect(manager.getByRole('status')).toContainText('Exercise history linked')
  const row=manager.locator('.exercise-manager-link-row')
  await expect(row).toContainText('ISO lateral raises')
  await expect(row).toContainText('Hammer ISO lateral')
  await row.getByRole('button',{name:'Unlink'}).click()
  await expect(manager.getByRole('status')).toContainText('History link removed')
  await expect(manager.locator('.exercise-manager-link-row')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Exercise name results stay visible when keyboard shrinks phone viewport',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await signedIn(page,{withStartedStrength:true})
  await expect(page.locator('.flex-exercise').first()).toBeVisible({timeout:15000})
  await page.locator('.quick-add-exercise').click()
  const field=page.getByRole('textbox',{name:'Exercise name to add'})
  await field.fill('lat')
  const dropdown=page.getByRole('group',{name:'Matching exercise names'})
  await expect(dropdown).toBeVisible()
  await page.setViewportSize({width:390,height:475})
  await field.scrollIntoViewIfNeeded()
  await expect(dropdown).toBeVisible()
  await expect.poll(async()=>{
    const input=await field.boundingBox(),box=await dropdown.boundingBox()
    return Boolean(box&&input&&box.y>=-1&&box.y+box.height<=475&&box.x>=-1&&box.x+box.width<=391)
  }).toBe(true)
  await dropdown.getByRole('button',{name:/ISO lateral raises/}).click()
  await expect(field).toHaveValue('ISO lateral raises')
  expect(errors).toEqual([])
})


test('Settings survives refresh; browser Back returns to Me without leaving WorkSet',async({page})=>{
  await signedIn(page)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-support"]').click()
  await page.locator('[data-me-section="app-updates"] > .me-section-title > .me-section-toggle').click()
  await expect(page.getByRole('region',{name:'App updates'})).toBeVisible()
  const beforeReload=await page.evaluate(()=>({length:history.length,tab:history.state?.tab,view:history.state?.meView}))
  await page.reload()
  await expect.poll(()=>page.evaluate(()=>({length:history.length,tab:history.state?.tab,view:history.state?.meView}))).toEqual(beforeReload)
  await expect(page.locator('.me-view-settings-support')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.me-view-settings')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.me-view-home')).toBeVisible()
})


test('History has one Back action and preserves filtered list and workout details across refresh',async({page})=>{
  await signedIn(page,{withStrengthSession:true})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Workout History/}).click()
  await expect(page.getByRole('button',{name:'← Back',exact:true})).toHaveCount(1)
  await page.getByRole('button',{name:'List & search'}).click()
  await page.getByLabel('Activity').selectOption('Strength')
  await page.getByRole('searchbox').fill('Bench')
  await page.getByRole('button',{name:/Bench workout.*View details/s}).click()
  await expect(page.getByRole('heading',{name:'Workout details'})).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading',{name:'Bench workout',exact:true})).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('Bench')
  await expect(page.getByLabel('Activity')).toHaveValue('Strength')
  await page.getByRole('button',{name:'← Back',exact:true}).click()
  await expect(page.locator('.me-view-home')).toBeVisible()
})

test('Progress Track & Update returns to the original chart on Back',async({page})=>{
  await signedIn(page,{withStrengthSession:true})
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Progress & Analytics/}).click()
  await page.locator('.progress-section-tabs').getByRole('button',{name:'Strength'}).click()
  await page.locator('.progress-saved-maxes').getByRole('button',{name:/Track.*update saved 1RMs/}).click()
  await expect(page.getByRole('button',{name:'Back to Progress'})).toBeVisible()
  await page.getByRole('button',{name:'Back to Progress'}).click()
  await expect(page.locator('.progress-section-tabs').getByRole('button',{name:'Strength',exact:true})).toHaveAttribute('aria-current','page')
})


test('Five equal navigation destinations fit on phone and desktop; Me is last',async({page})=>{
  await signedIn(page)
  const mobile=page.viewportSize().width<700
  if(mobile)await page.setViewportSize({width:320,height:780})
  const nav=mobile?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
  const buttons=nav.locator('button')
  await expect(buttons).toHaveCount(5)
  // The cached Today preview deliberately holds navigation read-only until reconciliation.
  await expect(buttons.last()).toBeEnabled({timeout:15000})
  expect(await buttons.allTextContents()).toEqual(expect.arrayContaining([expect.stringContaining('Today'),expect.stringContaining('Together'),expect.stringContaining('Plan'),expect.stringContaining('Board'),'Me']))
  await expect(buttons.last()).toHaveAccessibleName('Me')
  const boxes=await buttons.evaluateAll(items=>items.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,right:r.right,width:r.width,height:r.height,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}}))
  for(const b of boxes){expect(b.x).toBeGreaterThanOrEqual(0);expect(b.right).toBeLessThanOrEqual(page.viewportSize().width+1);expect(b.width).toBeGreaterThanOrEqual(44);expect(b.height).toBeGreaterThanOrEqual(44);expect(b.hit).toBe(true)}
  expect(Math.max(...boxes.map(b=>b.width))-Math.min(...boxes.map(b=>b.width))).toBeLessThanOrEqual(2)
  const utilities=page.locator('.ws-header-actions :is(.header-training-timer>summary,.ws-calendar-header-button,.ws-bell,.ws-messages-header-button)')
  await expect(utilities).toHaveCount(4)
  for(const utility of await utilities.all())await expect(utility).toBeVisible()
  const utilityBoxes=await utilities.evaluateAll(items=>items.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,right:r.right,y:r.y,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}}))
  for(const b of utilityBoxes){expect(b.x).toBeGreaterThanOrEqual(0);expect(b.right).toBeLessThanOrEqual(page.viewportSize().width+1);expect(Math.abs(b.y-utilityBoxes[0].y)).toBeLessThanOrEqual(1);expect(b.hit).toBe(true)}
  await buttons.last().click()
  await expect(page.locator('.me-view-home')).toBeVisible()
  await expect(buttons.last()).toHaveAttribute('aria-current','page')
})

test('Food & Water opened from Me has one Back and returns to Me even after reload',async({page})=>{
  await signedIn(page)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Food & Water/}).click()
  await expect(page.locator('.nutrition-page')).toBeVisible()
  await expect(page.getByRole('button',{name:'← Back',exact:true})).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.nutrition-page')).toBeVisible()
  await page.getByRole('button',{name:'← Back',exact:true}).click()
  await expect(page.locator('.me-view-home')).toBeVisible()
})


test('Today completed strength volume survives reload and matches History',async({page})=>{
  await signedIn(page,{withStrengthSession:true})
  await expandTodayCompleted(page)
  const entry=page.locator('.today-completed-entry').filter({hasText:'Bench workout'})
  await expect(entry).toContainText('990 lb')
  await page.reload()
  await expandTodayCompleted(page)
  await expect(entry).toContainText('990 lb')
  await entry.click()
  await expect(page.locator('.history-detail')).toContainText('990 lb')
  const back=page.locator('.workset-history .workset-back-control')
  await expect(back).toBeVisible()
  const box=await back.boundingBox()
  expect(box.height).toBeGreaterThanOrEqual(44)
  expect(box.width).toBeLessThan(page.viewportSize().width/2)
})

test('Program exercise preview shows details immediately and allows choosing a different day',async({page})=>{
  await signedIn(page)
  const nav=page.viewportSize().width<=700?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
  await nav.getByRole('button',{name:'Plan',exact:true}).click()
  await page.locator('.simplified-program-card').filter({has:page.getByRole('heading',{name:'8 Week Powerbuilding',exact:true})}).getByRole('button',{name:'Preview',exact:true}).click()
  const preview=page.locator('#program-preview')
  await expect(preview).toBeVisible()
  const toggle=preview.locator('.preview-day-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded','true')
  await expect(preview.locator('.sample-exercise').first()).toBeVisible()
  const days=preview.getByRole('group',{name:'Choose workout day'}).getByRole('button')
  await expect(days.first()).toHaveAttribute('aria-pressed','true')
  await days.nth(1).click()
  await expect(days.nth(1)).toHaveAttribute('aria-pressed','true')
  await expect(preview.locator('.sample-exercise').first()).toBeVisible()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded','false')
  await expect(days.nth(1)).toHaveAttribute('aria-pressed','true')
  await expect(preview.getByRole('button',{name:'Add workout',exact:true})).toHaveCount(0)
  await expect(preview.locator('input[type=date]')).toHaveCount(0)
  const back=preview.getByRole('button',{name:'Back to program list'})
  const bounds=await back.boundingBox()
  expect(bounds.height).toBeGreaterThanOrEqual(44)
  expect(bounds.width).toBeLessThan(page.viewportSize().width/2)
  await preview.getByText('How weights are calculated',{exact:true}).click()
  await expect(preview.getByText(/Enter your actual or estimated full 1RM/)).toBeVisible()
  await back.click()
  await page.getByRole('button',{name:'Schedule & tools',exact:true}).click()
  const schedule=page.locator('.schedule-program-tools')
  await schedule.getByText('Schedule a program workout',{exact:true}).click()
  await expect(schedule.getByRole('button',{name:'Add to schedule'})).toBeDisabled()
  const programSelect=schedule.getByRole('combobox',{name:'Program',exact:true})
  await expect(programSelect).toBeVisible()
  await expect(programSelect.locator('option[value="classic:powerbuilding-8"]')).toHaveText('8 Week Powerbuilding')
  await programSelect.selectOption('classic:powerbuilding-8')
  await expect(programSelect).toHaveValue('classic:powerbuilding-8')
  await expect(schedule.getByLabel('Week',{exact:true})).toBeVisible()
  await expect(schedule.getByLabel('Workout day',{exact:true})).toBeVisible()
  await expect(schedule.getByRole('button',{name:'Add to schedule'})).toBeEnabled()
})


test("What's New shows user-facing updates only, with reload and correct Back",async({page})=>{
  await signedIn(page)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-support"]').click()
  await page.getByRole('button',{name:/What's New/}).click()
  const journal=page.locator('.whats-new-page')
  await expect(journal.getByRole('heading',{name:"What's New"})).toBeVisible()
  await expect(journal.getByRole('region',{name:'Installed version'})).toContainText('WorkSet v')
  const installedVersion=(await journal.getByRole('region',{name:'Installed version'}).getByRole('heading').innerText()).replace(/^WorkSet v/,'')
  await expect(journal.locator('article')).toHaveCount(6)
  await expect(journal.locator('article').first()).toContainText(installedVersion)
  await expect(journal.getByText(/Installed build|Complete technical history|Administration|automated test|GitHub/i)).toHaveCount(0)
  await expect(journal.getByText('Workout totals and easier navigation')).toHaveCount(0)
  await journal.getByRole('button',{name:'See earlier updates'}).click()
  await expect(journal.getByText('Faster, more dependable everyday training')).toBeVisible()
  await expect(journal.getByText('Find your way around WorkSet')).toBeVisible()
  await expect(journal.getByText('Workout totals and easier navigation')).toBeVisible()
  await expect(journal.locator('a[href*="github.com"]')).toHaveCount(0)
  await expect(journal.getByText(/Administration|automated test|technical history|installed build/i)).toHaveCount(0)
  await page.reload()
  await expect(journal).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button',{name:/What's New/})).toBeVisible()
  await page.getByRole('button',{name:/What's New/}).click()
  await page.getByRole('button',{name:'Back to Settings'}).click()
  await expect(page.getByRole('button',{name:/What's New/})).toBeVisible()
  await page.getByRole('button',{name:'Back to Settings',exact:true}).click()
  await expect(page.locator('.me-view-settings')).toBeVisible()
  await page.getByRole('button',{name:'Back to Me'}).click()
  await expect(page.locator('.me-view-home')).toBeVisible()
})


test('Review latest workout corrects completed sets, previews volume and confirms read-back',async({page})=>{
  await signedIn(page,{withStrengthSession:true})
  await expandTodayCompleted(page)
  await page.getByRole('button',{name:/View latest workout summary/}).click()
  const summary=page.locator('.history-workout-summary')
  await expect(summary).toBeVisible()
  await expect(summary).toContainText('Completed sets')
  const editor=page.getByRole('region',{name:'Edit workout'})
  await expect(editor).toHaveCount(0)
  await page.getByRole('button',{name:'Edit',exact:true}).click()
  await expect(editor).toBeVisible()
  await editor.getByLabel('Set weight',{exact:true}).first().fill('145')
  await editor.getByLabel('Set 2 status').selectOption('skipped')
  await editor.getByRole('button',{name:'+ Add missed set',exact:true}).click()
  await editor.getByLabel('Set weight',{exact:true}).last().fill('100')
  await editor.getByLabel('Set repetitions',{exact:true}).last().fill('5')
  await expect(editor.locator('.review-metrics')).toContainText('1,225 lb')
  await expect(editor.getByRole('status')).toContainText('Draft saved on this device')
  await editor.getByRole('button',{name:'Save changes'}).click()
  await expect(page.getByText('Workout saved and synced.',{exact:true})).toBeVisible()
  await expect(page.locator('.history-detail')).toContainText('1,225 lb')
  await page.getByRole('button',{name:'Today',exact:true}).click()
  await expandTodayCompleted(page)
  await expect(page.locator('.today-completed-entry')).toContainText('1,225 lb')
})
test('Optional quick actions persist on this device without changing the six Me menu destinations',async({page})=>{
  await signedIn(page)
  await page.getByRole('button',{name:'Me',exact:true}).click()
  await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-preferences"]').click()
  await page.getByText('Quick shortcuts',{exact:true}).click()
  await page.getByRole('checkbox',{name:'Log food & water'}).check()
  await page.getByRole('checkbox',{name:'Log bodyweight'}).check()
  await page.getByRole('checkbox',{name:'View progress'}).check()
  await expect(page.getByText('4 of 4 selected')).toBeVisible()
  await page.getByRole('button',{name:'Back to Settings',exact:true}).click()
   await page.getByRole('button',{name:'Back to Me'}).click()
  const pinned=page.locator('.me-personal-shortcuts')
  await expect(pinned.getByRole('button')).toHaveCount(4)
  for(const name of ['Log bodyweight','Update 1RMs','Log food & water','View progress'])await expect(pinned.getByRole('button',{name:new RegExp(name.replace('&','&'))})).toBeVisible()
  await expect(page.locator('.me-main-menu button')).toHaveCount(7)
  await expect(page.locator('.me-main-menu').getByRole('button',{name:/Help & Tips/})).toBeVisible()
  await page.reload()
  await expect(pinned.getByRole('button')).toHaveCount(4)
  for(const name of ['Log bodyweight','Update 1RMs','Log food & water','View progress'])await expect(pinned.getByRole('button',{name:new RegExp(name.replace('&','&'))})).toBeVisible()
  await pinned.getByRole('button',{name:/Log food & water/}).click()
  await expect(page.locator('.nutrition-page')).toBeVisible()
})


test('Finishing an untracked strength workout opens a focused review before returning to Today',async({page})=>{
  await signedIn(page,{withStartedStrength:true})
  await page.getByRole('button',{name:'FINISH WORKOUT',exact:true}).click()
  const review=page.getByRole('region',{name:'Workout summary'})
  await expect(review).toBeVisible()
  await expect(review).toContainText('Strength set test')
  await expect(review).toContainText('780 lb')
  await expect(review.locator('.completion-review-warning')).toHaveCount(0)
  await expect(review.locator('.completion-exercise')).toContainText('2 completed sets · 2 unfinished')
  await expect(review).not.toContainText('These do not count toward completed sets')
  await expect(review).toContainText('105 × 4')
  await review.locator('.completion-exercise summary').first().click()
  await expect(review).toContainText('90 lb × 4 reps')
  await expect(review.getByRole('button',{name:'Edit workout'})).toBeVisible()
  await review.getByRole('button',{name:'View saved workout'}).click()
  const history=page.locator('.history-workout-summary')
  await expect(history).toContainText('2 completed sets · 2 unfinished')
  await expect(history.locator('.completion-review-warning')).toHaveCount(0)
  await expect(history).not.toContainText('These do not count toward completed sets')
  await expect(page.locator('.header-timer-live')).toHaveCount(0)
  await page.goBack()
  await expect(review).toBeVisible()
  await review.getByRole('button',{name:'Back to Today',exact:true}).click()
  await expect(review).toHaveCount(0)
  await expect(page.getByText('What are we doing today?',{exact:true})).toBeVisible()
})


test('Reopening a completed workout shows read-only summary at top and separate readable editor',async({page})=>{
 await signedIn(page,{withStrengthSession:true})
 await expandTodayCompleted(page)
 await page.getByRole('button',{name:/View latest workout summary/}).click()
 const summary=page.locator('.history-workout-summary')
 await expect(summary).toHaveAttribute('open','')
 await expect(summary).toContainText('990 lb')
 await expect(summary).toContainText('Bench Press')
 await expect(page.locator('.review-workout-editor')).toHaveCount(0)
 await summary.locator(':scope > summary').click()
 await expect(summary).not.toHaveAttribute('open','')
 await summary.locator(':scope > summary').click()
 await summary.locator('.completion-exercise summary').first().click()
 await expect(summary).toContainText('135 lb × 5 reps')
 await page.getByRole('button',{name:'Edit',exact:true}).click()
 const editor=page.getByRole('region',{name:'Edit workout'})
 await expect(editor).toBeVisible()
 const name=await editor.getByLabel('Exercise name',{exact:true}).boundingBox()
 const weight=await editor.getByLabel('Set weight',{exact:true}).first().boundingBox()
 const status=await editor.getByLabel('Set 1 status').boundingBox()
 expect(name.width).toBeGreaterThanOrEqual(180)
 expect(weight.width).toBeGreaterThanOrEqual(85)
 expect(status.width).toBeGreaterThanOrEqual(180)
 await editor.getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(summary).toBeVisible()
 await expect(editor).toHaveCount(0)
 await page.reload()
 await expect(summary).toBeVisible()
 await expect(editor).toHaveCount(0)
})


test('Workout summary opened from Today returns directly to Today, including after refresh',async({page})=>{
 await signedIn(page,{withStrengthSession:true})
 await expandTodayCompleted(page)
 await page.getByRole('button',{name:/View latest workout summary/}).click()
 await expect(page.locator('.history-workout-summary')).toBeVisible()
 await expect(page.getByRole('button',{name:'← Today',exact:true})).toBeVisible()
 await page.reload()
 await expect(page.locator('.history-workout-summary')).toBeVisible()
 await page.getByRole('button',{name:'← Today',exact:true}).click()
 await expandTodayCompleted(page)
 await expect(page.getByRole('button',{name:/View latest workout summary/})).toBeVisible()
 await page.getByRole('button',{name:/View completed Bench workout/}).click()
 await page.getByRole('button',{name:'← Today',exact:true}).click()
 await expandTodayCompleted(page)
 await expect(page.getByRole('button',{name:/View latest workout summary/})).toBeVisible()
})


test('Shared screen layout keeps primary navigation and page content within the viewport',async({page})=>{
 await signedIn(page)
 const mobile=page.viewportSize().width<700
 const nav=mobile?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
 for(const [name,title] of [['Today','Today'],['Together','Together'],['Plan','Plan'],['Board','Whiteboard'],['Me','Me']]){
   await nav.getByRole('button',{name,exact:true}).click()
   await expect(page.locator('.app-header h1')).toHaveText(title)
   const sizes=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,body:document.documentElement.scrollWidth,header:document.querySelector('.app-header').getBoundingClientRect().right}))
   expect(sizes.body).toBeLessThanOrEqual(sizes.viewport+2)
   expect(sizes.header).toBeLessThanOrEqual(sizes.viewport+2)
 }
 await page.getByRole('button',{name:/Progress & Analytics/}).click()
 await expect(page.locator('.app-header h1')).toHaveText('Progress')
 await page.locator('.progress-section-tabs').getByRole('button',{name:'Strength'}).click()
 if(mobile){
   await page.evaluate(()=>{document.documentElement.classList.add('workset-native-android');document.documentElement.style.setProperty('--workset-native-nav-inset','24px')})
   const clearance=await page.evaluate(()=>{
     const app=document.querySelector('.app'),nav=document.querySelector('.app-level-mobile-nav')
     return {padding:parseFloat(getComputedStyle(app).paddingBottom),nav:nav.getBoundingClientRect().height,bottom:parseFloat(getComputedStyle(nav).bottom)}
   })
   expect(clearance.padding).toBeGreaterThanOrEqual(clearance.nav+clearance.bottom+12)
 }
})

test('Plan shows full 1RM versus training max on program cards and preview',async({page})=>{
 await signedIn(page)
 const nav=page.viewportSize().width<=700?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
 await nav.getByRole('button',{name:'Plan',exact:true}).click()
 const power=page.locator('article.archive-card').filter({has:page.getByRole('heading',{name:'8 Week Powerbuilding',exact:true})})
 await expect(power.locator('.program-calculation-basis')).toContainText('Full saved 1RM (100%)')
 await power.getByRole('button',{name:'Preview',exact:true}).click()
 await expect(page.getByRole('region',{name:'Weight calculation basis'})).toContainText('Full saved 1RM (100%)')
 await page.getByRole('button',{name:'Back to program list'}).click()
 await expect(page.locator('#program-preview')).toHaveCount(0)
 const reset=page.locator('article.archive-card').filter({has:page.getByRole('heading',{name:'4 Week Reset',exact:true})})
 await expect(reset.locator('.program-calculation-basis')).toContainText('Training max (85% of 1RM)')
 await reset.getByRole('button',{name:'Preview',exact:true}).click()
 await expect(page.getByRole('region',{name:'Weight calculation basis'})).toContainText('Training max (85% of 1RM)')
})


test('Admin coaching management lives in Admin, not Together',async({page})=>{
 await signedIn(page,{withAdmin:true})
 const nav=page.viewportSize().width<=700?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
 await nav.getByRole('button',{name:'Together',exact:true}).click()
 await expect(page.locator('.my-team-card')).toHaveCount(0)
 await expect(page.getByRole('button',{name:'My Team · Follow program progress ›'})).toBeVisible()
 await page.getByRole('button',{name:'My Team · Follow program progress ›'}).click()
 await expect(page.getByRole('heading',{name:'Program groups',exact:true})).toBeVisible()
 await nav.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Administration/}).click()
 const card=page.locator('.admin-coaching-card')
 await expect(card).toBeVisible()
 await card.getByRole('button',{name:'+ Add person',exact:true}).click()
 await expect(card.getByPlaceholder('Team member name')).toBeVisible()
 await card.getByRole('button',{name:'Cancel',exact:true}).click()
 await nav.getByRole('button',{name:'Together',exact:true}).click()
 await expect(page.locator('.my-team-card')).toHaveCount(0)
})


test('My Team shows member-specific next workout and private fallback',async({page})=>{
 await signedIn(page)
 const team='00000000-0000-4000-8000-000000000061',friend='00000000-0000-4000-8000-000000000062',other='00000000-0000-4000-8000-000000000063'
 const now=new Date().toISOString()
 let membershipDenied=false,peerRemoved=false
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
 const respond=(route,rows)=>route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(rows)})
 await page.route(/\/rest\/v1\/program_groups\?/,route=>respond(route,[{id:team,owner_user_id:userId,name:'Training crew',program_name:'12 Week Hybrid',join_code:'ABCDEF123456'}]))
 await page.route(/\/rest\/v1\/program_group_members\?/,route=>membershipDenied?route.fulfill({status:403,contentType:'application/json',headers,body:JSON.stringify({message:'Membership unavailable'})}):respond(route,[{user_id:userId,display_name:'Me',share_workouts:true},...(peerRemoved?[]:[{user_id:friend,display_name:'Teammate',share_workouts:true}]),{user_id:other,display_name:'Private member',share_workouts:false}]))
 await page.route(/\/rest\/v1\/program_group_member_status\?/,route=>respond(route,[{user_id:friend,group_id:team,activity:'next',week:4,day_number:2,workout_title:'Bench Day',completed_count:13,total_count:48,updated_at:now}]))
 const nav=page.viewportSize().width<=700?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
 await nav.getByRole('button',{name:'Together',exact:true}).click()
 await page.getByRole('button',{name:'My Team',exact:true}).click()
 const roster=page.getByRole('region',{name:'Team member progress'})
 const mate=roster.locator('.team-progress-member').filter({hasText:'Teammate'})
 await expect(mate).toContainText('Week 4 · Day 2')
 await expect(mate).toContainText('Bench Day')
 await expect(mate).toContainText('13 of 48 workouts complete')
 await expect(roster.locator('.team-progress-member').filter({hasText:'Private member'})).toContainText('Current program status not shared')
 await expect(roster.getByRole('button',{name:'Share status'})).toBeVisible()
 // A fresh membership failure must not leave previously shared details on screen.
 membershipDenied=true
 await roster.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(page.getByRole('alert').filter({hasText:'Could not load group activity'})).toBeVisible()
 await expect(roster.getByText('Bench Day',{exact:true})).toHaveCount(0)
 await expect(roster.getByRole('button',{name:'Share status'})).toBeDisabled()
 // A former member's stale status response must not resurrect their details.
 membershipDenied=false;peerRemoved=true
 await roster.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(roster.getByText('Private member',{exact:true})).toBeVisible()
 await expect(mate).toHaveCount(0)
 await expect(roster.getByText('Bench Day',{exact:true})).toHaveCount(0)
})


test('Existing accounts never get auto tour and can replay all five steps from Help',async({page})=>{
 await signedIn(page)
 await expect(page.locator('.app-header h1')).toHaveText('Today')
 const dialog=page.getByRole('alertdialog',{name:'WorkSet welcome tour'})
 await expect(dialog).toHaveCount(0)
 const nav=page.viewportSize().width<=700?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
 await nav.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Help & Tips/}).click()
 await page.getByRole('button',{name:'Replay welcome tour'}).click()
 await expect(dialog).toContainText('1 OF 5')
 await expect(dialog.getByRole('button',{name:'Back',exact:true})).toBeDisabled()
 await dialog.getByRole('button',{name:'Next'}).click()
 await expect(dialog).toContainText('2 OF 5')
 await dialog.getByRole('button',{name:'Back',exact:true}).click()
 for(let i=0;i<4;i++)await dialog.getByRole('button',{name:'Next'}).click()
 await expect(dialog).toContainText('5 OF 5')
 await dialog.getByRole('button',{name:'Get started'}).click()
 await expect(dialog).toHaveCount(0)
 await page.getByText('Training max vs. 1RM',{exact:true}).click()
 await expect(page.getByText(/0.85 × your saved 1RM/)).toBeVisible()
})
test('New signup can skip and does not see automatic tour after reload',async({page})=>{
 await signedIn(page,{newSignup:true})
 const dialog=page.getByRole('alertdialog',{name:'WorkSet welcome tour'})
 await expect(dialog).toBeVisible()
 await dialog.getByRole('button',{name:'Skip'}).click()
 await expect(dialog).toHaveCount(0)
 await expect.poll(()=>page.evaluate(id=>localStorage.getItem('workset:welcome-tour:v1:'+id),userId)).toBe('done')
 await page.reload()
 await expect(page.locator('.app-header h1')).toHaveText('Today')
 await expect(dialog).toHaveCount(0)
})
test('Completed account metadata suppresses automatic tour on a fresh device',async({page})=>{
 await signedIn(page,{newSignup:true,tourCompleted:true})
 await expect(page.locator('.app-header h1')).toHaveText('Today')
 await expect(page.getByRole('alertdialog',{name:'WorkSet welcome tour'})).toHaveCount(0)
})


test('iPhone regression: populated notification thread opens and sends without app reload',async({page,browserName})=>{
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('Browser exception:',e.message)})
 page.on('console',msg=>{if(msg.type()==='error')console.log('Browser console:',msg.text())})
 const activate=locator=>browserName==='webkit'?locator.tap():locator.click()
 const {reportCalls}=await signedIn(page,{withChat:true})
 const bell=page.getByRole('button',{name:/1 unread WorkSet notifications/})
 await expect(bell).toBeVisible()
 await activate(bell)
 await activate(page.getByRole('region',{name:'Recent notifications'}).getByRole('button',{name:/New message/}))
 await expect(page.locator('.app-header h1')).toHaveText('Me')
 await expect(page.locator('.me-view-inbox')).toBeVisible()
 await expect(page.locator('.ws-chat-thread')).toBeVisible()
 await expect(page.locator('.ws-chat-messages')).toContainText('Hello from your teammate')
 const message=page.locator('.ws-chat-bubble.theirs').first()
 await expect(message.getByRole('button',{name:'Report member',exact:true})).toHaveCount(0)
 await message.getByRole('button',{name:'Message actions'}).click()
 const sheet=page.getByRole('dialog',{name:'Member profile'})
 await sheet.getByRole('button',{name:'Report member',exact:true}).click()
 await sheet.getByLabel('Reason').selectOption('spam')
 await sheet.getByRole('button',{name:'Submit report'}).click()
 await expect(sheet.getByRole('status')).toContainText('Report received')
 expect(reportCalls).toHaveLength(1);expect(reportCalls[0].p_kind).toBe('user')
 await sheet.getByRole('button',{name:'Close member profile'}).click()
 await page.getByPlaceholder('Write a message…').fill('Reply from browser')
 await page.getByRole('button',{name:'Send',exact:true}).click()
 await expect(page.locator('.ws-chat-messages')).toContainText('Reply from browser')
 await expect(page.locator('.workset-crash-screen')).toHaveCount(0)
 await expect(page.getByText("Messages couldn't open")).toHaveCount(0)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await expect(page.locator('.me-view-home')).toBeVisible()
 await page.getByRole('button',{name:'Open messages'}).click()
 await page.locator('.ws-chat-list-row').first().click()
 await expect(page.locator('.ws-chat-messages')).toContainText('Reply from browser')
 await page.reload()
 await expect(page.locator('.ws-chat-thread')).toBeVisible()
 await expect(page.locator('.ws-chat-messages')).toContainText('Reply from browser')
 expect(errors).toEqual([])
})
test('iPhone regression: recovered summary shows fifteen sets and readable exercise labels',async({page,browserName})=>{
 page.on('pageerror',e=>console.log('Browser exception:',e.message))
 page.on('console',msg=>{if(msg.type()==='error')console.log('Browser console:',msg.text())})
 await signedIn(page,{withRecoveredSession:true})
 await expandTodayCompleted(page)
 const entry=page.locator('.today-completed-entry').filter({hasText:'Recovered free workout'})
 if(browserName==='webkit')await entry.tap();else await entry.click()
 await expect(page.locator('.app-header h1')).toHaveText('History')
 const detail=page.locator('.history-detail')
 await expect(detail).toContainText('18,720 lb')
 await expect(detail.locator('.history-detail-kpis').getByText('15',{exact:true})).toBeVisible()
 const row=detail.locator('.completion-exercise').filter({hasText:'Hamstring curl one legged'})
 await expect(row).toContainText('3 completed sets')
 await expect(row).toContainText('1,240 lb')
 const title=await row.locator('strong').first().boundingBox()
 expect(title.width).toBeGreaterThan(70)
 await row.locator('summary').click()
 await expect(row).toContainText('Individual weights and reps were not available')
 await expect(detail.getByRole('button',{name:'Edit',exact:true})).toHaveCount(0)
})


test('Production offline shell opens deferred screens without caching account APIs',async({page,context})=>{
  test.setTimeout(60000)
  await signedIn(page)
  await expect(page.locator('.app-header h1')).toHaveText('Today')
  await expect(page.locator('.loading-card')).toHaveCount(0)
  await page.evaluate(()=>navigator.serviceWorker.ready)
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),{timeout:20000}).toBe(true)
  const cached=await page.evaluate(async()=>{
    const manifest=await (await fetch('/offline-assets.json',{cache:'no-store'})).json()
    const cache=await caches.open('workset-offline-v2-'+manifest.buildId.slice(0,48))
    const urls=(await cache.keys()).map(r=>new URL(r.url).pathname)
    return {assets:manifest.assets,all:manifest.assets.every(name=>urls.includes('/'+name)),private:urls.filter(path=>/\/(?:rest|auth|functions|storage)\/v1\/|version\.json$/.test(path))}
  })
  expect(cached.assets.some(name=>name.includes('NutritionPage'))).toBe(true)
  expect(cached.assets.some(name=>name.includes('MePage'))).toBe(true)
  expect(cached.all).toBe(true)
  expect(cached.private).toEqual([])
  await context.setOffline(true)
  await page.reload()
  const nav=page.getByRole('navigation',{name:'Workset mobile navigation'})
  await expect(nav).toBeVisible()
  await nav.getByRole('button',{name:'Me',exact:true}).click()
  await expect(page.getByRole('button',{name:/Food & Water/})).toBeVisible()
  await page.getByRole('button',{name:/Food & Water/}).click()
  await expect(page.locator('.nutrition-page')).toBeVisible()
  await nav.getByRole('button',{name:'Board',exact:true}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Whiteboard')
  await expect(page.locator('.loading-card')).toHaveCount(0)
  await expect(page.locator('.workset-crash-screen')).toHaveCount(0)
  await context.setOffline(false)
})


test('Manual workout quick weights change only the current unfinished set',async({page})=>{
 await signedIn(page,{withStartedStrength:true})
 const panel=page.locator('.current-set-panel').first()
 const input=panel.locator('.current-set-weight input').first()
 await expect(input).toHaveValue('105')
 await panel.getByRole('button',{name:'Increase current set weight by 5 lb'}).click()
 await expect(input).toHaveValue('110')
 await panel.getByRole('button',{name:'Decrease current set weight by 5 lb'}).click()
 await expect(input).toHaveValue('105')
 await input.fill('')
 await expect(panel.getByRole('button',{name:'Increase current set weight by 5 lb'})).toBeDisabled()
 await input.fill('100')
 await panel.getByRole('button',{name:'Complete Set 3'}).click()
 await expect(panel.getByRole('heading',{name:'Set 4 of 4'})).toBeVisible()
 await expect(input).toHaveValue('100')
 await expect(page.locator('.header-timer-live')).toContainText(/Rest/i)
 await page.getByRole('button',{name:'FINISH WORKOUT',exact:true}).click()
 await expect(page.locator('.header-timer-live')).toHaveCount(0)
 const review=page.getByRole('region',{name:'Workout summary'})
 await expect(review).toContainText('1,180 lb')
 await expect(page.locator('.training-timer-panel')).not.toHaveClass(/timer-floating-active/)
 await expect(page.locator('.header-timer-live')).toHaveCount(0)
 await review.locator('.completion-exercise summary').first().click()
 await expect(review).toContainText('90 lb × 4 reps')
 await expect(review).toContainText('105 lb × 4 reps')
})


test('iPhone regression: browse next week and move an unstarted workout without copying it',async({page})=>{
 await signedIn(page,{withSchedule:true})
 await page.getByRole('button',{name:'Plan',exact:true}).click()
 await page.getByRole('button',{name:'Schedule & tools'}).click()
 const calendar=page.locator('.weekly-schedule-card')
 await expect(calendar.getByRole('heading',{name:'Scheduled workouts'})).toBeVisible()
 await page.getByRole('button',{name:'Next schedule week'}).click()
 await expect(calendar.getByText('Calendar test workout',{exact:true})).toBeVisible()
 const tools=page.locator('.schedule-tool-list').filter({hasText:'Calendar test workout'})
 await tools.getByRole('button',{name:'Move',exact:true}).click()
 const dialog=page.getByRole('alertdialog',{name:'Move scheduled workout'})
 const future=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+21);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')})
 await dialog.getByLabel('New workout date').fill(future)
 await dialog.getByRole('button',{name:'Move workout',exact:true}).click()
 await expect(dialog).toHaveCount(0)
 await expect(calendar.getByText('Calendar test workout',{exact:true})).toHaveCount(0)
 await expect(tools).toContainText(future)
 await page.getByRole('button',{name:'Next schedule week'}).click()
 await page.getByRole('button',{name:'Next schedule week'}).click()
 await expect(calendar.getByText('Calendar test workout',{exact:true})).toHaveCount(1)
})


test('iPhone regression: water logging stays in Food & Water and Today totals update',async({page})=>{
 await signedIn(page,{withQuickWater:true})
 const summary=page.locator('.today-choice-nutrition')
 await expect(summary).toContainText('0 / 64 oz water')
 await expect(page.locator('.today-quick-water')).toHaveCount(0)
 await expect(page.getByRole('button',{name:'+ 8 oz water',exact:true})).toHaveCount(0)
 await summary.click()
 const water=page.locator('.nutrition-water-card')
 await expect(water).toContainText('0 / 64 oz')
 await water.getByRole('button',{name:'+ 8 oz',exact:true}).click()
 await expect(page.locator('.nutrition-status')).toContainText('Saved to your account')
 await expect(water).toContainText('8 / 64 oz')
 await page.getByText('Water entries (1)',{exact:true}).click()
 await expect(page.locator('.nutrition-water-entries')).toContainText('8 oz')
 await page.getByRole('button',{name:'← Back',exact:true}).click()
 await expect(summary).toContainText('8 / 64 oz water')
 await summary.click()
 await page.reload()
 await expect(water).toContainText('8 / 64 oz')
 await expect(page.getByText('Water entries (1)',{exact:true})).toBeVisible()
})

test('iPhone regression: diary water survives offline reload and reconnects exactly once',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>sessionStorage.getItem('test-offline')!=='yes'}))
 await signedIn(page,{withQuickWater:true})
 const summary=page.locator('.today-choice-nutrition')
 await expect(summary).toContainText('0 / 64 oz water')
 await summary.click()
 const water=page.locator('.nutrition-water-card')
 await expect(water).toContainText('0 / 64 oz')
 await page.evaluate(()=>{sessionStorage.setItem('test-offline','yes');window.dispatchEvent(new Event('offline'))})
 await water.getByRole('button',{name:'+ 8 oz',exact:true}).click()
 await expect(page.locator('.nutrition-status')).toContainText('Saved on this device')
 await expect(water).toContainText('8 / 64 oz')
 await page.getByRole('button',{name:'← Back',exact:true}).click()
 await expect(summary).toContainText('8 / 64 oz water')
 await page.reload()
 await expect(summary).toContainText('8 / 64 oz water')
 await summary.click()
 await expect(water).toContainText('8 / 64 oz')
 await page.evaluate(()=>{sessionStorage.removeItem('test-offline');window.dispatchEvent(new Event('online'))})
 await expect.poll(()=>page.evaluate(async()=>{const {getPendingOfflineCount}=await import('/src/offline.js');return getPendingOfflineCount('00000000-0000-4000-8000-000000000001')})).toBe(0)
 await page.reload()
 await expect(water).toContainText('8 / 64 oz')
 await page.getByText('Water entries (1)',{exact:true}).click()
 await expect(page.locator('.nutrition-water-entries')).toContainText('8 oz')
})


test('iPhone regression: completed offline strength workout survives abrupt close and syncs one record',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>sessionStorage.getItem('test-offline')!=='yes'}))
 const {workoutWrites}=await signedIn(page,{withStartedStrength:true})
 const panel=page.locator('.current-set-panel').first()
 await expect(panel.getByRole('heading',{name:'Set 3 of 4'})).toBeVisible()
 const key='workset-offline-state-v1:'+userId+':app-core'
 await expect.poll(()=>page.evaluate(k=>Boolean(JSON.parse(localStorage.getItem(k)||'null')?.value?.plannedToday),key)).toBe(true)
 const stale=await page.evaluate(k=>localStorage.getItem(k),key)
 await page.evaluate(()=>{sessionStorage.setItem('test-offline','yes');window.dispatchEvent(new Event('offline'))})
 await panel.locator('.current-set-weight input').first().fill('100')
 await panel.getByRole('button',{name:'Complete Set 3'}).click()
 await expect(panel.getByRole('heading',{name:'Set 4 of 4'})).toBeVisible()
 await page.getByRole('button',{name:'FINISH WORKOUT',exact:true}).click()
 const review=page.getByRole('region',{name:'Workout summary'})
 await expect(review).toContainText('1,180 lb')
 await expect(review).toContainText('Saved on device')
 expect(workoutWrites).toHaveLength(0)
 await page.evaluate(({k,raw})=>localStorage.setItem(k,raw),{k:key,raw:stale})
 await page.reload()
 await expect(page.getByRole('heading',{name:'What are we doing today?'})).toBeVisible()
 await expect(page.getByRole('button',{name:'FINISH WORKOUT',exact:true})).toHaveCount(0)
 await page.evaluate(()=>{sessionStorage.removeItem('test-offline');window.dispatchEvent(new Event('online'))})
 await expect.poll(()=>workoutWrites.length).toBe(1)
 expect(workoutWrites[0].total_volume).toBe(1180)
 expect(workoutWrites[0].id).toBe(workoutWrites[0].planned_workout_id)
 await expect.poll(()=>page.evaluate(async()=>{const {getPendingOfflineCount}=await import('/src/offline.js');return getPendingOfflineCount('00000000-0000-4000-8000-000000000001')})).toBe(0)
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await page.waitForTimeout(300)
 expect(workoutWrites).toHaveLength(1)
})


test('iPhone regression: first-time tour offers an optional direct path to Plan',async({page})=>{
 await signedIn(page,{newSignup:true})
 const dialog=page.getByRole('alertdialog',{name:'WorkSet welcome tour'})
 await expect(dialog).toBeVisible()
 for(let i=0;i<4;i++)await dialog.getByRole('button',{name:'Next'}).click()
 await expect(dialog.getByRole('button',{name:'Get started'})).toBeVisible()
 await dialog.getByRole('button',{name:'Explore training programs'}).click()
 await expect(dialog).toHaveCount(0)
 await expect(page.locator('.app-header h1')).toHaveText('Plan')
 await expect.poll(()=>page.evaluate(id=>localStorage.getItem('workset:welcome-tour:v1:'+id),userId)).toBe('done')
 await page.reload()
 await expect(dialog).toHaveCount(0)
})


test('iPhone regression: Today activity cards align in pairs and full-width summaries fit',async({page})=>{
 await signedIn(page)
 await expect(page.locator('.today-choice-grid')).toBeVisible()
 const cards=page.locator('.today-choice-grid > button')
 const rects=await cards.evaluateAll(items=>items.map(el=>{
  const r=el.getBoundingClientRect(),s=getComputedStyle(el)
  return {mobility:el.classList.contains('today-choice-mobility'),primary:el.matches('.today-choice-wod,.today-choice-free'),cardio:el.matches('.today-choice-run,.today-choice-bike,.today-choice-walk,.today-choice-conditioning'),x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,full:s.gridColumnEnd==='-1'||s.gridColumnEnd==='auto'&&el.classList.contains('today-choice-program')}
 }))
 for(const r of rects){
  expect(r.height).toBeGreaterThanOrEqual(r.mobility?48:r.primary?68:r.cardio?64:80)
  expect(r.scrollWidth).toBeLessThanOrEqual(r.clientWidth+2)
  expect(r.right).toBeLessThanOrEqual(page.viewportSize().width+1)
 }
 for(let i=0;i<rects.length-1;i++){
  const a=rects[i],b=rects[i+1]
  if(Math.abs(a.y-b.y)<1){
   expect(Math.abs(a.height-b.height)).toBeLessThanOrEqual(1)
   expect(Math.abs(a.width-b.width)).toBeLessThanOrEqual(1)
   expect(Math.abs(b.x-a.right-10)).toBeLessThanOrEqual(1)
  }
 }
 const nutrition=await cards.last().boundingBox()
 const weekly=await page.locator('.today-week-summary').boundingBox()
 expect(Math.abs(nutrition.x-weekly.x)).toBeLessThanOrEqual(1)
 expect(Math.abs(nutrition.width-weekly.width)).toBeLessThanOrEqual(1)
 for(const button of await page.locator('.today-choice-utility button').all())expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44)
})


test('Program title and card surface open the same preview without triggering other actions',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Plan',exact:true}).click()
 const card=page.locator('.simplified-program-card').filter({has:page.getByRole('heading',{name:'8 Week Powerbuilding',exact:true})})
 const title=card.getByRole('button',{name:'8 Week Powerbuilding',exact:true})
 const modal=page.getByRole('dialog',{name:'8 Week Powerbuilding'})
 await title.scrollIntoViewIfNeeded()
 await title.focus()
 await page.keyboard.press('Enter')
 await expect(modal).toBeVisible()
 const header=modal.locator('.program-preview-toolbar')
 const boxes=await header.evaluate(el=>[...el.children].map(node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}}))
 expect(boxes).toHaveLength(3)
 expect(boxes[1].x).toBeGreaterThanOrEqual(boxes[0].right)
 expect(boxes[2].x).toBeGreaterThanOrEqual(boxes[1].right)
 expect(Math.abs(boxes[0].y+boxes[0].h/2-boxes[1].y-boxes[1].h/2)).toBeLessThanOrEqual(2)
 await modal.getByRole('button',{name:'Back to program list'}).click()
 await expect(title).toBeFocused()
 await card.locator('.program-meta').click()
 await expect(modal).toBeVisible()
 await modal.getByRole('button',{name:'Back to program list'}).click()
 await expect(title).toBeFocused()
 const favorite=card.getByTitle('Favorite',{exact:true})
 const before=await favorite.innerText()
 await favorite.click()
 await expect(favorite).not.toHaveText(before)
 await expect(modal).toHaveCount(0)
 await favorite.click()
 await expect(favorite).toHaveText(before)
})

test('Whiteboard views stay on one row and Image uses the common drawing toolbar',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await signedIn(page)
 await page.getByRole('navigation',{name:'Workset mobile navigation'}).getByRole('button',{name:'Board',exact:true}).click()
 const views=page.getByRole('group',{name:'Whiteboard views'})
 const buttons=views.getByRole('button')
 await expect(buttons).toHaveCount(3)
 const boxes=await buttons.evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right}}))
 for(const box of boxes){expect(Math.abs(box.y-boxes[0].y)).toBeLessThanOrEqual(1);expect(box.h).toBeGreaterThanOrEqual(44);expect(box.right).toBeLessThanOrEqual(390)}
 const tools=page.getByRole('group',{name:'Drawing tools'})
 await expect(tools.getByRole('button')).toHaveCount(11)
 await expect(tools.getByRole('button',{name:'Image',exact:true})).toHaveCSS('background-color','rgb(23, 35, 56)')
 await expect(tools.getByRole('button',{name:'Image',exact:true})).toHaveCSS('background-color',await tools.getByRole('button',{name:'Line',exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor))
 await expect(tools.getByRole('button',{name:'Image',exact:true}).locator('svg')).toHaveCount(1)
 await views.getByRole('button',{name:'Cards',exact:true}).click()
 await expect(views.getByRole('button',{name:'Cards',exact:true})).toHaveAttribute('aria-pressed','true')
 await views.getByRole('button',{name:'Workouts',exact:true}).click()
 await expect(views.getByRole('button',{name:'Workouts',exact:true})).toHaveAttribute('aria-pressed','true')
 await views.getByRole('button',{name:'Draw',exact:true}).click()
 const canvas=page.locator('.draw-board-section canvas')
 await expect(canvas).toBeVisible()
 await expect(canvas).toHaveCSS('user-select','none')
 expect(await canvas.evaluate(el=>!el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})))).toBe(true)
})

test('iPhone regression: program preview remains readable and returns to selected library card',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Plan',exact:true}).click()
 const card=page.locator('.simplified-program-card').filter({has:page.getByRole('heading',{name:'8 Week Powerbuilding',exact:true})})
 const trigger=card.getByRole('button',{name:'Preview',exact:true})
 await trigger.scrollIntoViewIfNeeded()
 const initial=await card.boundingBox()
 await trigger.click()
 const preview=page.locator('#program-preview')
 const modal=page.getByRole('dialog',{name:'8 Week Powerbuilding'})
 await expect(modal).toBeVisible()
 await expect(preview.getByRole('heading',{name:'8 Week Powerbuilding',exact:true})).toBeVisible()
 await expect(preview.getByRole('button',{name:'Back to program list'})).toBeInViewport()
 const box=await modal.boundingBox()
 expect(box.x).toBeGreaterThanOrEqual(0)
 expect(box.x+box.width).toBeLessThanOrEqual(page.viewportSize().width+1)
 await expect(preview.locator('.preview-day-toggle')).toHaveAttribute('aria-expanded','true')
 await expect(preview.locator('.sample-exercise').first()).toBeVisible()
 const layout=await preview.evaluate(el=>({w:el.clientWidth,s:el.scrollWidth,fields:[...el.querySelectorAll('.preview-facts>div,.preview-controls select,.sample-exercise')].map(x=>({w:x.clientWidth,s:x.scrollWidth}))}))
 expect(layout.s).toBeLessThanOrEqual(layout.w+2)
 for(const field of layout.fields)expect(field.s).toBeLessThanOrEqual(field.w+2)
 await preview.getByRole('button',{name:'Back to program list'}).click()
 await expect(card.getByRole('button',{name:'Preview',exact:true})).toBeFocused()
 await expect(card).toBeInViewport()
 expect(Math.abs((await card.boundingBox()).y-initial.y)).toBeLessThanOrEqual(4)
 await trigger.click()
 await page.goBack()
 await expect(modal).toHaveCount(0)
 await expect(trigger).toBeFocused()
 await trigger.click()
 await page.evaluate(()=>window.dispatchEvent(new Event('workset-native-back',{cancelable:true})))
 await expect(modal).toHaveCount(0)
})
test('iPhone regression: Today program day previews show readable full prescriptions without changing program',async({page})=>{
 await signedIn(page,{withTrackedPreview:true})
 const homePreview=page.locator('.today-next-program-preview')
 await expect(homePreview.locator('.today-hero-preview')).toBeVisible()
 await expect(homePreview.getByRole('button',{name:'Start',exact:true})).toBeVisible()
 await expect(homePreview).toHaveCSS('background-color','rgb(36, 50, 71)')
 await expect(homePreview).toHaveCSS('background-image','none')
 await expect(homePreview.getByRole('button',{name:'Start',exact:true})).toHaveCSS('background-color','rgb(101, 163, 13)')
 await homePreview.getByRole('button',{name:'Change day',exact:true}).click()
 const cards=page.locator('.continue-program-card')
 await expect(cards).toHaveCount(2)
 const card=cards.first(),days=card.locator('.tracked-week-preview-days button')
 await expect(days.first()).toHaveAttribute('aria-pressed','true')
 await expect(card).toHaveCSS('background-color','rgb(36, 50, 71)')
 await expect(card).toHaveCSS('background-image','none')
 await expect(card.locator('.tracked-next-workout')).toHaveCSS('background-color','rgb(25, 38, 56)')
 await expect(card.locator('.tracked-next-workout')).toHaveCSS('background-image','none')
 await expect(days.first()).toHaveCSS('background-color','rgb(50, 108, 172)')
 await expect(days.first()).toHaveCSS('border-top-color','rgb(158, 208, 255)')
 await expect(days.nth(1)).toHaveCSS('background-color','rgb(25, 38, 56)')
 await expect(card.locator('.tracked-next-label b')).toHaveText('NEXT')
 await expect(card.getByRole('button',{name:'Start next workout',exact:true})).toHaveCSS('background-color','rgb(101, 163, 13)')
 const firstTitle=await card.locator('.tracked-next-content>strong').innerText()
 await days.nth(1).click()
 await expect(days.nth(1)).toHaveAttribute('aria-pressed','true')
 await expect(days.first()).toHaveAttribute('aria-pressed','false')
 await expect(days.nth(1)).toHaveCSS('background-color','rgb(50, 108, 172)')
 await expect(days.nth(1)).toHaveCSS('border-top-color','rgb(158, 208, 255)')
 await expect(days.first()).toHaveCSS('background-color','rgb(25, 38, 56)')
 await expect(card.locator('.tracked-next-label b')).toHaveText('SELECTED')
 await expect(card.getByRole('button',{name:'Start this day',exact:true})).toBeEnabled()
 await expect(card.locator('.tracked-next-content>strong')).not.toHaveText(firstTitle)
 const layout=await card.evaluate(el=>({w:el.clientWidth,s:el.scrollWidth,labels:[...el.querySelectorAll('.tracked-day-summary b,.tracked-day-summary small')].map(x=>({size:parseFloat(getComputedStyle(x).fontSize),wrap:getComputedStyle(x).whiteSpace,w:x.clientWidth,s:x.scrollWidth}))}))
 expect(layout.s).toBeLessThanOrEqual(layout.w+2)
 expect(layout.labels.length).toBeGreaterThan(0)
 for(const label of layout.labels){expect(label.size).toBeGreaterThanOrEqual(12);expect(label.wrap).not.toBe('nowrap');expect(label.s).toBeLessThanOrEqual(label.w+2)}
 const more=card.locator('.tracked-more-exercises')
 if(await more.count()){await more.locator('summary').click();await expect(more).toHaveAttribute('open','');await expect(more.locator('.tracked-day-summary')).toBeVisible()}
 await days.first().click()
 await expect(card.locator('.tracked-next-content>strong')).toHaveText(firstTitle)
})


test('iPhone regression: Ranger program long source filename and workout details fit the preview',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Plan',exact:true}).click()
 const search=page.locator('.program-search')
 await search.fill('Ranger Assessment')
 const card=page.locator('.simplified-program-card').filter({has:page.getByRole('heading',{name:'12 Week Ranger Assessment & Selection',exact:true})})
 await card.getByRole('button',{name:'Preview',exact:true}).click()
 const modal=page.getByRole('dialog',{name:'12 Week Ranger Assessment & Selection'})
 await expect(modal).toBeVisible()
 await expect(modal.locator('.source-pill')).toContainText('12 Week Ranger Assessment and Selection Program Training Plan2.pdf')
 await expect(modal.locator('.preview-day-toggle')).toHaveAttribute('aria-expanded','true')
 await expect(modal.locator('.sample-exercise').first()).toBeVisible()
 const geometry=await modal.evaluate(el=>{
  const box=el.getBoundingClientRect()
  const nodes=[el,...el.querySelectorAll('.program-preview-card,.source-pill,.preview-facts,.preview-facts>div,.preview-controls,.preview-controls select,.program-weight-preview-note,.sample-workout,.sample-exercise,.schedule-row,.schedule-row input,.program-preview-actions')]
  return nodes.map(n=>{const r=n.getBoundingClientRect();return {name:n.className||n.tagName,left:r.left-box.left,right:r.right-box.right,overflow:n.scrollWidth-n.clientWidth}})
 })
 for(const node of geometry){
  expect(node.left,node.name).toBeGreaterThanOrEqual(-1)
  expect(node.right,node.name).toBeLessThanOrEqual(1)
  expect(node.overflow,node.name).toBeLessThanOrEqual(2)
 }
 await modal.getByRole('button',{name:'Back to program list'}).click()
 await expect(modal).toHaveCount(0)
 await expect(search).toHaveValue('Ranger Assessment')
 await expect(card.getByRole('button',{name:'Preview',exact:true})).toBeFocused()
})


test('iPhone regression: optional difficulty rating leaves recorded workout totals unchanged',async({page})=>{
 await signedIn(page,{withStartedStrength:true})
 await page.getByRole('button',{name:'FINISH WORKOUT',exact:true}).click()
 const review=page.getByRole('region',{name:'Workout summary'})
 await expect(review).toBeVisible()
 const feedback=review.getByRole('region',{name:'Workout difficulty feedback'})
 await expect(feedback).toBeVisible()
 const before=await review.locator('.completion-stats').first().innerText()
 await feedback.getByRole('button',{name:'About right',exact:true}).click()
 await expect(feedback).toContainText('Feedback saved on this device.')
 await expect(feedback.getByRole('button',{name:'About right',exact:true})).toHaveAttribute('aria-pressed','true')
 expect(await review.locator('.completion-stats').first().innerText()).toBe(before)
 await review.getByRole('button',{name:'Done · back to Today'}).click()
 await expect(page.locator('.today-choice-grid')).toBeVisible()
})


test('iPhone regression: difficulty feedback is optional and editable in history without changing workout totals',async({page})=>{
 await signedIn(page,{withStrengthSession:true})
 await expandTodayCompleted(page)
 await page.getByRole('button',{name:/View latest workout summary/}).click()
 const summary=page.locator('.history-workout-summary')
 await expect(summary).toContainText('990 lb')
 const disclosure=summary.locator('.guidance-history')
 await disclosure.locator('summary').click()
 const rating=disclosure.getByRole('region',{name:'Workout difficulty feedback'})
 await rating.getByRole('button',{name:'Hard',exact:true}).click()
 await expect(rating).toContainText('Feedback saved on this device.')
 await rating.getByRole('button',{name:'About right',exact:true}).click()
 await expect(rating.getByRole('button',{name:'About right',exact:true})).toHaveAttribute('aria-pressed','true')
 await page.reload()
 await expect(summary).toContainText('990 lb')
 await expect(disclosure.locator('summary')).toHaveText('Workout felt: About right')
 await expect(page.locator('.review-workout-editor')).toHaveCount(0)
})

test('iPhone regression: compact viewport retains usable primary screens',async({page})=>{
 await page.setViewportSize({width:320,height:700})
 await signedIn(page)
 const nav=page.getByRole('navigation',{name:'Workset mobile navigation'})
 for(const [name,title] of [['Today','Today'],['Together','Together'],['Plan','Plan'],['Board','Whiteboard'],['Me','Me']]){
  await nav.getByRole('button',{name,exact:true}).click()
  await expect(page.locator('.app-header h1')).toHaveText(title)
  const geometry=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,body:document.documentElement.scrollWidth,nav:document.querySelector('.app-level-mobile-nav').getBoundingClientRect().right}))
  expect(geometry.body,name).toBeLessThanOrEqual(geometry.viewport+2)
  expect(geometry.nav,name).toBeLessThanOrEqual(geometry.viewport+2)
 }
})


test('iPhone regression: missing program 1RM is actionable without losing the preview',async({page})=>{
 const {maxWrites,trackingWrites,versionWrites}=await signedIn(page,{withMissingMaxes:true})
 await page.getByRole('button',{name:'Plan',exact:true}).click()
 const search=page.locator('.program-search')
 await search.fill('531 Original Challenge')
 const card=page.locator('.simplified-program-card').filter({has:page.getByRole('heading',{name:'531 Original Challenge',exact:true})})
 await card.getByRole('button',{name:'Preview',exact:true}).click()
 const preview=page.locator('#program-preview')
 await preview.getByRole('button',{name:'Track this program',exact:true}).click()
 const form=preview.getByRole('form',{name:'Starting 1RMs required'})
 await expect(form).toBeVisible()
 await expect(form.getByRole('alert').first()).toContainText('Starting 1RM required')
 await expect(form.getByLabel('Squat 1RM (lb)',{exact:true})).toBeVisible()
 expect(trackingWrites).toHaveLength(0)
 await form.getByLabel('Squat 1RM (lb)',{exact:true}).fill('225')
 await form.getByRole('button',{name:'Save 1RMs and return to program'}).click()
 await expect(form).toHaveCount(0)
 await expect(preview).toContainText('Starting 1RMs saved')
 expect(maxWrites).toHaveLength(1)
 expect(maxWrites[0].squat).toBe(225)
 expect(maxWrites[0].bench).toBe(197.33)
 expect(trackingWrites).toHaveLength(0)
 await preview.getByRole('button',{name:'Track this program',exact:true}).click()
 await expect.poll(()=>trackingWrites.length).toBe(1)
 expect(versionWrites[0].snapshot.starting_one_rms.Squat).toBe(225)
 await expect(preview).toBeVisible()
 await preview.getByRole('button',{name:'Back to program list'}).click()
 await expect(search).toHaveValue('531 Original Challenge')
})


test('iPhone regression: export a single completed workout without accessing account backup',async({page})=>{
 await signedIn(page,{withStrengthSession:true})
 await expandTodayCompleted(page)
 await page.getByRole('button',{name:/View latest workout summary/}).click()
 const summary=page.locator('.history-workout-summary')
 const trigger=page.getByRole('button',{name:'Export workout',exact:true})
 await expect(trigger).toBeInViewport()
 await trigger.click()
 const menu=page.getByRole('dialog',{name:'Export workout',exact:true})
 await expect(menu.getByRole('button',{name:'Download CSV'})).toBeVisible()
 await expect(menu.getByRole('button',{name:'Download JSON'})).toBeVisible()
 await expect(menu.getByRole('button',{name:'Share workout summary'})).toBeVisible()
 await menu.getByRole('button',{name:'Close export'}).click()
 await expect(menu).toHaveCount(0)
 await expect(trigger).toBeFocused()
 await expect(summary).toContainText('990 lb')
 await expect(page.locator('.review-workout-editor')).toHaveCount(0)
})

test('iPhone regression: WHOOP export copies completed strength text in two taps',async({page})=>{
 const {workoutWrites}=await signedIn(page,{withStrengthSession:true})
 await expandTodayCompleted(page)
 await page.getByRole('button',{name:/View latest workout summary/}).click()
 const summary=page.locator('.history-workout-summary')
 const trigger=page.getByRole('button',{name:'Export workout',exact:true})
 await trigger.click()
 const menu=page.getByRole('dialog',{name:'Export workout',exact:true})
 const field=menu.getByRole('textbox',{name:'Workout text',exact:true})
 await expect(field).toHaveCount(0)
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copiedWorksetWorkout=text}}}))
 await menu.getByRole('button',{name:'Copy for WHOOP',exact:true}).click()
 await expect(menu.getByRole('status')).toContainText('Copied!')
 const copied=await page.evaluate(()=>window.__copiedWorksetWorkout)
 expect(copied).toContain('Bench Press')
 expect(copied).toContain('5 reps at 135 lb')
 await menu.getByRole('button',{name:'View workout text',exact:true}).click()
 await expect(field).toHaveValue(copied)
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Unavailable')}}}))
 await menu.getByRole('button',{name:'Copy for WHOOP',exact:true}).click()
 await expect(menu.getByRole('status')).toContainText('Clipboard unavailable')
 await expect(field).toBeVisible()
 await menu.getByRole('button',{name:'Close export'}).click()
 await expect(menu).toHaveCount(0)
 await expect(summary).toContainText('990 lb')
 expect(workoutWrites).toHaveLength(0)
 await expect(page.locator('.review-workout-editor')).toHaveCount(0)
})

test('iPhone regression: opened settings card aligns below header and update controls fit',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await page.emulateMedia({reducedMotion:'reduce'})
 await signedIn(page)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-support"]').click()
 const card=page.locator('[data-me-section="app-updates"]')
 const toggle=card.locator('.me-section-toggle')
 await toggle.click()
 await expect(toggle).toHaveAttribute('aria-expanded','true')
 await expect.poll(()=>page.evaluate(()=>{
  const r=document.querySelector('[data-me-section="app-updates"]').getBoundingClientRect()
  const h=document.querySelector('.app-header').getBoundingClientRect()
  const nav=document.querySelector('.app-level-mobile-nav').getBoundingClientRect()
  return {aligned:r.top>=h.bottom-1&&r.top<=h.bottom+22,fits:r.bottom<=nav.top+1,cardTop:r.top,cardBottom:r.bottom,headerBottom:h.bottom,navTop:nav.top,scrollY:window.scrollY}
 })).toMatchObject({aligned:true,fits:true})
 const buttons=await card.locator('.me-update-actions button').evaluateAll(nodes=>nodes.map(el=>({w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height,overflow:el.scrollWidth-el.clientWidth})))
 expect(buttons).toHaveLength(2)
 expect(Math.abs(buttons[0].w-buttons[1].w)).toBeLessThanOrEqual(1)
 expect(Math.abs(buttons[0].h-buttons[1].h)).toBeLessThanOrEqual(1)
 for(const b of buttons)expect(b.overflow).toBeLessThanOrEqual(1)
 await toggle.click()
 await expect(toggle).toHaveAttribute('aria-expanded','false')
 await page.getByRole('button',{name:'Back to Settings',exact:true}).click()
  await page.locator('[data-settings-destination="settings-data"]').click()
  const next=page.locator('[data-me-section="app-data"]>.me-section-title>.me-section-toggle')
 await next.click()
 await expect.poll(()=>page.evaluate(()=>{
  const r=document.querySelector('[data-me-section="app-data"]').getBoundingClientRect()
  const h=document.querySelector('.app-header').getBoundingClientRect()
  return r.top>=h.bottom-1&&r.top<=h.bottom+22
 })).toBe(true)
})

test('New account retains usable navigation after focus loss and return',async({page})=>{
 await signedIn(page,{newSignup:true})
 const dialog=page.getByRole('alertdialog',{name:'WorkSet welcome tour'})
 await expect(dialog).toBeVisible()
 await dialog.getByRole('button',{name:'Skip'}).click()
 await expect(dialog).toHaveCount(0)
 const nav=page.viewportSize().width<=700?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
 await expect(nav).toBeVisible()
 await nav.getByRole('button',{name:'Plan',exact:true}).click()
 await expect(page.locator('.app-header h1')).toHaveText('Plan')
 await page.evaluate(()=>{
   window.dispatchEvent(new Event('blur'))
   document.dispatchEvent(new Event('visibilitychange'))
   window.dispatchEvent(new Event('focus'))
 })
 await expect(nav).toBeVisible()
 await expect(page.locator('.app-header h1')).toHaveText('Plan')
 await nav.getByRole('button',{name:'Me',exact:true}).click()
 await expect(page.locator('.app-header h1')).toHaveText('Me')
 await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-support"]').click()
 await page.getByRole('button',{name:/Community & feedback/}).click()
 await expect(page.getByRole('link',{name:'Open support website'})).toHaveAttribute('href','https://aalbertsberg-dotcom.github.io/WorkoutBoard/support/')
})

async function assertExerciseAccent(card,family,active){
 await expect(card).toHaveClass(new RegExp('exercise-accent-'+family))
 const blue=family==='a'
 await expect(card).toHaveCSS('background-image',blue
  ?(active?/rgb\(50, 108, 172\)/:/rgb\(37, 70, 110\)/)
  :(active?/rgb\(73, 105, 66\)/:/rgb\(44, 66, 59\)/))
 if(active){
  await expect(card).toHaveCSS('border-left-color',blue?'rgb(158, 208, 255)':'rgb(198, 244, 124)')
  await expect(card).toHaveAttribute('aria-current','true')
  await expect(card.locator('.exercise-current-label')).toHaveText('Current')
  await expect(card.locator('.current-set-panel')).toHaveCSS('background-color',blue?'rgb(32, 63, 101)':'rgb(43, 69, 47)')
 }else{
  await expect(card).not.toHaveAttribute('aria-current','true')
  await expect(card.locator('.exercise-current-label')).toHaveCount(0)
 }
}

test('Opening another exercise brings its active set controls into view without changing recorded sets',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 await page.emulateMedia({reducedMotion:'reduce'})
 await signedIn(page,{withStartedStrength:true,withAlternatingStrength:true})
 const press=page.locator('#workout-exercise-0'),row=page.locator('#workout-exercise-1')
 await expect(press.locator('.current-set-panel')).toBeVisible({timeout:15000})
 await expect(press.locator('.set-progress-button.done')).toHaveCount(2)
 await expect(page.locator('.superset-badge')).toHaveCount(0)
 await assertExerciseAccent(press,'a',true)
 await assertExerciseAccent(row,'b',false)
 await row.locator('.exercise-name-line strong').first().click()
 const panel=row.locator('.current-set-panel')
 await expect(panel).toBeVisible()
 await assertExerciseAccent(press,'a',false)
 await assertExerciseAccent(row,'b',true)
 await expect(panel).toBeInViewport({ratio:.9})
 await expect(press.locator('.current-set-panel')).toHaveCount(0)
 await expect(row.locator('.set-progress-button.done')).toHaveCount(0)
 await press.locator('.exercise-name-line strong').first().click()
 await expect(press.locator('.current-set-panel')).toBeInViewport({ratio:.9})
 await assertExerciseAccent(press,'a',true)
 await assertExerciseAccent(row,'b',false)
 await expect(press.locator('.set-progress-button.done')).toHaveCount(2)
 await expect(press.locator('.exercise-feedback summary')).toContainText('RPE (1–10)')
})

test('New signup can choose optional exercise guidance within welcome and still skip the tour',async({page})=>{
 await signedIn(page,{newSignup:true})
 const dialog=page.getByRole('alertdialog',{name:'WorkSet welcome tour'})
 await dialog.getByRole('button',{name:'Set up exercise guidance (optional)'}).click()
 await dialog.getByRole('radio',{name:'Beginner'}).check()
 await dialog.getByRole('button',{name:'Next'}).click()
 await dialog.getByRole('radio',{name:'Yes',exact:true}).check()
 await dialog.getByRole('button',{name:'Next'}).click()
 await expect(dialog.locator('.welcome-pulse')).toHaveCount(1)
 await dialog.getByRole('button',{name:'Save preferences'}).click()
 await dialog.getByRole('button',{name:'Skip',exact:true}).click()
 await expect(dialog).toHaveCount(0)
 await expect.poll(()=>page.evaluate(id=>JSON.parse(localStorage.getItem('workset:exercise-help:v1:'+id)),userId)).toEqual({experience:'Beginner',explanations:'Yes',coaching:'Simple'})
})

test('iPhone regression: offline set progress recovers from durable queue without screen cache',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>sessionStorage.getItem('test-offline')!=='yes'}))
 const {workoutWrites}=await signedIn(page,{withStartedStrength:true})
 const panel=page.locator('.current-set-panel').first()
 await expect(panel.getByRole('heading',{name:'Set 3 of 4'})).toBeVisible()
 await page.evaluate(()=>{sessionStorage.setItem('test-offline','yes');window.dispatchEvent(new Event('offline'))})
 await panel.locator('.current-set-weight input').first().fill('100')
 await panel.getByRole('button',{name:'Complete Set 3'}).click()
 await expect(panel.getByRole('heading',{name:'Set 4 of 4'})).toBeVisible()
 // Wait for the real workout autosave to reach the durable queue.
 await expect.poll(()=>page.evaluate(async()=>{
  const {pendingUpsertsForTable}=await import('/src/offline.js')
  return pendingUpsertsForTable('00000000-0000-4000-8000-000000000001','planned_workouts').some(row=>row.workout?.exercises?.[0]?.setProgress?.[2]?.done)
 }),{timeout:15000}).toBe(true)
 await page.evaluate(id=>{
  localStorage.removeItem('workset-offline-state-v1:'+id+':app-core')
  localStorage.removeItem('workset-offline-queue-v2')
 },userId)
 await page.reload()
 await expect(panel.getByRole('heading',{name:'Set 4 of 4'})).toBeVisible({timeout:15000})
 // A persistent offline notice must stay in flow, never block the sticky finish control.
 await expect(page.locator('.offline-status-toast')).toHaveCSS('position','static')
 await expect(page.getByRole('button',{name:'Review saved changes'})).toBeVisible()
 await page.getByRole('button',{name:'FINISH WORKOUT',exact:true}).click()
 const review=page.getByRole('region',{name:'Workout summary'})
 await expect(review).toContainText('1,180 lb')
 await expect(review).toContainText('Saved on device')
 expect(workoutWrites).toHaveLength(0)
 await page.evaluate(()=>{sessionStorage.removeItem('test-offline');window.dispatchEvent(new Event('online'))})
 await expect.poll(()=>workoutWrites.length).toBe(1)
 await expect.poll(()=>page.evaluate(async()=>{const {getPendingOfflineCount}=await import('/src/offline.js');return getPendingOfflineCount('00000000-0000-4000-8000-000000000001')})).toBe(0)
 await page.reload()
 await expandTodayCompleted(page)
 await expect(page.locator('.today-completed-entry').filter({hasText:'Strength set test'})).toHaveCount(1)
 await expect(page.locator('.today-completed-entry').filter({hasText:'Strength set test'})).toContainText('1,180 lb')
 await expect(page.getByRole('button',{name:'FINISH WORKOUT',exact:true})).toHaveCount(0)
 expect(workoutWrites).toHaveLength(1)
})

test('Startup network failure offers retry without overwriting cached workout data',async({page})=>{
 test.setTimeout(60000)
 let fail=true
 await signedIn(page,{withStrengthSession:true})
 const key='workset-offline-state-v1:'+userId+':app-core'
 // A navigation promise does not mean React has completed its first load.
 // Require a real successful snapshot before simulating a returning user.
 await expect(page.locator('.app-header h1')).toHaveText('Today')
 const cachedHistory=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'null')?.value?.completedTrainingSessions||[],key)
 await expect.poll(async()=> (await cachedHistory()).some(row=>row.title==='Bench workout')).toBe(true)
 await page.route(/\/rest\/v1\/planned_workouts\?/,async route=>{
  if(fail&&route.request().method()==='GET'){
   await route.abort('failed')
  }else await route.fallback()
 })
 await page.reload()
 // A returning account can use its last good snapshot instead of a blank screen.
 await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
 await expect.poll(async()=> (await cachedHistory()).some(row=>row.title==='Bench workout')).toBe(true)
 await page.evaluate(key=>localStorage.removeItem(key),key)
 await page.reload()
 await expect(page.getByRole('heading',{name:'WorkSet couldn’t open your workouts'})).toBeVisible({timeout:15000})
 fail=false
 await page.getByRole('button',{name:'Try again',exact:true}).click()
 await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
 await expect.poll(async()=> (await cachedHistory()).some(row=>row.title==='Bench workout')).toBe(true)
})

test('Back in Settings returns to Me instead of cancelling a background workout',async({page})=>{
 await signedIn(page,{withStartedStrength:true})
 await expect(page.locator('.current-set-panel').first().getByRole('heading',{name:'Set 3 of 4'})).toBeVisible()
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
 await expect(page.locator('.me-view-settings')).toBeVisible()
 await page.goBack()
 await expect(page.locator('.me-view-home')).toBeVisible()
 await page.getByRole('button',{name:'Today',exact:true}).click()
 await expect(page.locator('.current-set-panel').first().getByRole('heading',{name:'Set 3 of 4'})).toBeVisible()
})
test('Today opens immediately even when tracking refresh is slow',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 let release
 const delay=new Promise(resolve=>release=resolve)
 await page.route(/\/rest\/v1\/user_program_tracking\?/,async route=>{
  if(route.request().method()==='GET')await delay
  await route.fallback()
 })
 try{
  await page.getByRole('button',{name:'Today',exact:true}).click()
  await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:2500})
 }finally{release()}
})


test('Startup stalled read restores last known workout snapshot within a bounded interval without blocking first paint',async({page})=>{
 test.setTimeout(45000)
 await signedIn(page,{withStrengthSession:true})
 await expect(page.locator('.app-header h1')).toHaveText('Today')
 const key='workset-offline-state-v1:'+userId+':app-core'
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.value?.completedTrainingSessions?.some(x=>x.title==='Bench workout'),key)).toBe(true)
 let release
 const blocked=new Promise(r=>release=r)
 await page.route(/\/rest\/v1\/planned_workouts\?/,async route=>{
  if(route.request().method()==='GET')await blocked
  await route.fallback().catch(()=>{})
 })
 try{
  await page.reload()
  await expect(page.getByRole('region',{name:'Saved Today preview'})).toBeVisible({timeout:5000})
  const preview=page.getByRole('region',{name:'Saved Today preview'})
  await expect(preview.getByRole('button',{name:/Free workout/})).toBeDisabled()
  await expect(preview.getByRole('button',{name:/Workout of the Day/})).toBeVisible()
  await expect(page.locator('nav.primary-nav:visible, nav.app-level-mobile-nav:visible').first()).toBeVisible()
  await expect(page.locator('.app-header h1')).toHaveText('Today')
  await expect(page.getByText('Loading your workouts…',{exact:true})).toHaveCount(0)
  await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.value?.completedTrainingSessions?.some(x=>x.title==='Bench workout'),key)).toBe(true)
 }finally{release()}
 await expect(page.getByRole('region',{name:'Saved Today preview'})).toHaveCount(0,{timeout:15000})
})

test('Free Workout hub opens from real signed-in Today and returns without creating a workout',async({page})=>{
 const errors=[];
 const writes=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',req=>{if(/\/rest\/v1\/planned_workouts(?:\?|$)/.test(req.url())&&['POST','PATCH','DELETE'].includes(req.method()))writes.push(req.method())});
 await signedIn(page);
 await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000});
 await page.getByRole('button',{name:/Free workout Build or add exercises yourself/i}).click();
 const hub=page.getByRole('region',{name:'Free workout'});
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 const featured=hub.locator('.free-hub-featured');
 await expect(featured).toBeVisible();
 await featured.click();
 await expect(hub.getByRole('button',{name:'Start Workout',exact:true})).toBeVisible();
 await hub.getByRole('button',{name:'Back'}).click();
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 const originalUrl=page.url();
 const originalHistory=await page.evaluate(()=>history.state);
 expect(originalHistory.worksetFreeRoute.view).toBe('home');
 await hub.getByRole('button',{name:/Random Workout/}).click();
 await expect(hub.getByRole('button',{name:'Start Workout',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>history.state?.worksetFreeRoute?.view)).toBe('detail');
 expect(await page.evaluate(()=>history.state?.worksetFreeRoute?.depth)).toBe(2);
 await hub.getByRole('button',{name:'Back'}).click();
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 expect(page.url()).toBe(originalUrl);
 expect(await page.evaluate(()=>history.state)).toEqual(originalHistory);
 await hub.getByRole('button',{name:/Random Workout/}).click();
 await expect(hub.getByRole('button',{name:'Start Workout',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>window.dispatchEvent(new Event('workset-native-back',{cancelable:true})))).toBe(false);
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 // Real browser history, not just the APK's synthetic native Back event.
 await hub.getByRole('button',{name:/Random Workout/}).click();
 await expect(hub.getByRole('button',{name:'Start Workout',exact:true})).toBeVisible();
 await page.goBack();
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 expect(page.url()).toBe(originalUrl);
 expect(await page.evaluate(()=>history.state?.worksetFreeWorkout)).toBe(true);
 expect(await page.evaluate(()=>history.state?.worksetFreeRoute?.view)).toBe('home');
 // Two successive real history traversals must land on Today, not outside WorkSet.
 await page.goBack();
 await expect(hub).toHaveCount(0);
 await expect(page.locator('.app-header h1')).toHaveText('Today');
 await page.getByRole('button',{name:/Free workout Build or add exercises yourself/i}).click();
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 await hub.getByRole('button',{name:'Browse Workouts',exact:true}).click();
 await hub.locator('.free-hub-results button').first().click();
 await expect(hub.getByRole('button',{name:'Start Workout',exact:true})).toBeVisible();
 await hub.getByRole('button',{name:'Back'}).click();
 await expect(hub.getByRole('heading',{name:'Browse Workouts',exact:true})).toBeVisible();
 await hub.getByRole('button',{name:'Back'}).click();
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 await hub.getByRole('button',{name:'Generate a Workout'}).click();
 await expect(page.getByRole('region',{name:'Build something for you'})).toBeVisible();
 await page.getByRole('region',{name:'Build something for you'}).getByRole('button',{name:'← Back',exact:true}).click();
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 await hub.getByRole('button',{name:'← Back',exact:true}).click();
 await expect(hub).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>Boolean(history.state?.worksetFreeWorkout))).toBe(false);
 await expect(page.locator('.app-header h1')).toHaveText('Today');
 await page.getByRole('button',{name:/Free workout Build or add exercises yourself/i}).click();
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible();
 await page.goBack();
 await expect(hub).toHaveCount(0);
 await expect(page.locator('.app-header h1')).toHaveText('Today');
 expect(writes).toEqual([]);
 expect(errors).toEqual([]);
});

test('Account deletion preview is not exposed in the ordinary application before backend activation',async({page})=>{
 await signedIn(page)
 const requests=[]
 page.on('request',req=>{if(/account.deletion|workset_request_account_deletion/.test(req.url()))requests.push(req.url())})
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-account"]').click()
 await page.locator('[data-me-section="security"] .me-section-toggle').click()
 await expect(page.getByRole('region',{name:'Account deletion and recovery'})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Request account deletion'})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Send password reset'})).toBeVisible()
 expect(requests).toEqual([])
})

test('Account deletion recovery choices require password and explicit consent',async({page})=>{
 await page.goto('/tests/fixtures/account-deletion.html')
 const panel=page.getByRole('region',{name:'Account deletion and recovery'})
 const status=page.getByLabel('Confirmed account status')
 await expect(status).toHaveText('active')
 await panel.getByRole('button',{name:'Delete with 30-day recovery'}).click()
 const submit=panel.getByRole('button',{name:'Delete with 30-day recovery'})
 await expect(submit).toBeDisabled()
 await panel.getByLabel('Confirm your current password').fill('wrong')
 await panel.getByRole('checkbox').check()
 await submit.click()
 await expect(status).toHaveText('unknown')
 await expect(panel.getByRole('button',{name:'Permanently delete now'})).toHaveCount(0)
 await panel.getByRole('button',{name:'Check account status'}).click()
 await expect(status).toHaveText('active')
 await panel.getByRole('button',{name:'Delete with 30-day recovery'}).click()
 await panel.getByLabel('Confirm your current password').fill('fixture-password')
 await panel.getByRole('checkbox').check()
 await submit.click()
 await expect(status).toHaveText('scheduled')
 await expect(panel.getByText(/Recovery deadline/)).toBeVisible()
 await panel.getByRole('button',{name:'Restore my account'}).click()
 await panel.getByLabel('Confirm your current password').fill('fixture-password')
 await panel.getByRole('checkbox').check()
 await panel.getByRole('button',{name:'Restore my account'}).click()
 await expect(status).toHaveText('active')
 await panel.getByRole('button',{name:'Permanently delete now'}).click()
 await panel.getByLabel('Confirm your current password').fill('fixture-password')
 await panel.getByRole('checkbox').check()
 await panel.getByRole('button',{name:'Permanently delete now'}).click()
 await expect(status).toHaveText('purging')
 await expect(panel.getByText('Permanent deletion in progress')).toBeVisible()
 await expect(panel.getByRole('button',{name:'Restore my account'})).toHaveCount(0)
})

test('Verified account erasure cleans real IndexedDB and two browser tabs without touching another account',async({page,context})=>{
 const A='f4000000-0000-4000-8000-000000000001',B='f4000000-0000-4000-8000-000000000002'
 const other=await context.newPage()
 try{
  await page.goto('/tests/fixtures/account-deletion.html')
  await other.goto('/tests/fixtures/account-deletion.html')
  await page.evaluate(async({A,B})=>{
   const q=await import('/src/offline.js'),d=await import('/src/durableStore.js')
   q.setOfflineSyncOwner(A)
   await q.queueUpsert({userId:A,table:'planned_workouts',payload:{id:'plan-a',user_id:A},baseRevision:{kind:'insert'}})
   await d.persistWorkoutDraft(A,'plan-a',{note:'private A'})
   q.setOfflineSyncOwner(B)
   await q.queueUpsert({userId:B,table:'planned_workouts',payload:{id:'plan-b',user_id:B},baseRevision:{kind:'insert'}})
   await d.persistWorkoutDraft(B,'plan-b',{note:'private B'})
   q.setOfflineSyncOwner(null)
   for(const id of [A,B]){
    localStorage.setItem('workset:device-nutrition:v1:'+id,'raw private nutrition')
    localStorage.setItem('workset-board-draft-v1:'+id+':unsaved',JSON.stringify({version:1,items:[],title:'Private '+id}))
    localStorage.setItem('wb-workout-focus:'+id+':plan','private focus')
    localStorage.setItem('workset:workout-feelings:v1:'+id,'private feedback')
    if(!await d.durableWrite('workset:workout-feelings:v1:'+id,{synthetic:id}))throw Error('Expected actual IndexedDB feedback')
   }
   localStorage.setItem('workset:local-account-access:v1',JSON.stringify({userId:B,sessionId:B}))
   localStorage.setItem('workset:device-erasure-receipt:v1:'+A,'ab'.repeat(32))
   sessionStorage.setItem('workset:message-drafts:'+A,'private A')
  },{A,B})
  // Load real modules before taking the second tab offline. Its durable
  // cleanup must not need a fresh script or network request.
  await other.evaluate(async({A,B})=>{
   await Promise.all(['/src/deviceErasure.js','/src/deviceErasureCleanup.js','/src/durableStore.js','/src/offline.js','/src/messagePresentation.js','/src/whiteboardModel.js','/src/workoutFocusState.js','/src/erasureAwareAuthStorage.js','/src/localAccountAccess.js','/src/accountAccessRules.js'].map(path=>import(path)))
   sessionStorage.setItem('workset:navigation-reload-v1',JSON.stringify({owner:A}))
   sessionStorage.setItem('workset:message-drafts:'+A,'private A second tab')
   sessionStorage.setItem('workset:message-drafts:'+B,'private B second tab')
  },{A,B})
  const first=await page.evaluate(async({A,B})=>{
   const e=await import('/src/deviceErasure.js'),c=await import('/src/deviceErasureCleanup.js'),d=await import('/src/durableStore.js'),q=await import('/src/offline.js')
   if((await d.readOwnedDurableDrafts(A)).length!==1)throw Error('Expected actual IndexedDB draft before cleanup')
   const rejected=await e.checkDeviceReceipt({id:A,client:{rpc:async()=>({data:false})}})
   if(rejected||e.erasedOnDevice(A))throw Error('Unconfirmed deletion changed local state')
   const unavailable=await e.checkDeviceReceipt({id:A,client:{rpc:async()=>({data:null,error:{message:'Network unavailable'}})}})
   if(unavailable||e.erasedOnDevice(A)||!localStorage.getItem('workset-board-draft-v1:'+A+':unsaved')||!(await d.durableRead('workset:workout-feelings:v1:'+A)))throw Error('Unverified receipt discarded data')
   await e.checkDeviceReceipt({id:A,client:{rpc:async()=>({data:true})}})
   const result=await c.cleanupVerifiedDeviceOwner(A)
   // Read raw IndexedDB rather than a guarded application reader: absence
   // must be physical, not just hidden by the erased-account marker.
   const rawRating=id=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('workset-recovery-v1',1)
    open.onerror=()=>reject(Error('IndexedDB open failed'))
    open.onsuccess=()=>{const db=open.result,tx=db.transaction('records','readonly'),r=tx.objectStore('records').get('workset:workout-feelings:v1:'+id);r.onsuccess=()=>resolve(r.result??null);r.onerror=()=>reject(Error('IndexedDB read failed'));tx.oncomplete=()=>db.close()}
   })
   return {aRating:await rawRating(A),bRating:await rawRating(B),
    aBoard:localStorage.getItem('workset-board-draft-v1:'+A+':unsaved'),bBoard:!!localStorage.getItem('workset-board-draft-v1:'+B+':unsaved'),
    aFocus:localStorage.getItem('wb-workout-focus:'+A+':plan'),bFocus:localStorage.getItem('wb-workout-focus:'+B+':plan'),
    aFeedback:localStorage.getItem('workset:workout-feelings:v1:'+A),bFeedback:localStorage.getItem('workset:workout-feelings:v1:'+B),
    access:JSON.parse(localStorage.getItem('workset:local-account-access:v1')).userId,
    complete:result.complete,aDrafts:(await d.readOwnedDurableDrafts(A)).length,bDrafts:(await d.readOwnedDurableDrafts(B)).length,
    aQueue:await q.readOwnedRecoveryQueue(A),bQueue:await q.readOwnedRecoveryQueue(B),aNutrition:localStorage.getItem('workset:device-nutrition:v1:'+A),bNutrition:localStorage.getItem('workset:device-nutrition:v1:'+B),
    proof:localStorage.getItem(e.receiptPrefix+A),marker:e.erasedOnDevice(A)}
  },{A,B})
  expect(first).toMatchObject({complete:true,aDrafts:0,bDrafts:1,aQueue:[],aNutrition:null,bNutrition:'raw private nutrition',proof:null,marker:true})
  expect(first.bQueue).toHaveLength(1)
  expect(first).toMatchObject({aRating:null,bRating:{synthetic:B},aBoard:null,bBoard:true,aFocus:null,bFocus:'private focus',aFeedback:null,bFeedback:'private feedback',access:B})
  await context.setOffline(true)
  const second=await other.evaluate(async({A,B})=>{
   const e=await import('/src/deviceErasure.js'),c=await import('/src/deviceErasureCleanup.js'),d=await import('/src/durableStore.js'),q=await import('/src/offline.js'),m=await import('/src/messagePresentation.js')
   const board=await import('/src/whiteboardModel.js'),focus=await import('/src/workoutFocusState.js'),auth=await import('/src/erasureAwareAuthStorage.js')
   q.setOfflineSyncOwner(null)
   if(!e.erasedOwners().includes(A))throw Error('Missing cross-tab marker')
   const result=await c.cleanupVerifiedDeviceOwner(A)
   m.writeMessageDrafts(A,{chat:'stale'})
   const saved=await d.persistWorkoutDraft(A,'plan-a',{note:'stale'})
   let queued=false
   try{await q.queueUpsert({userId:A,table:'planned_workouts',payload:{id:'plan-a',user_id:A}});queued=true}catch{}
   const staleRating=await d.durableWrite('workset:workout-feelings:v1:'+A,{synthetic:'late'})
   const staleBoard=board.saveBoardDraft(localStorage,A,null,{title:'late',items:[]})
   const staleFocus=focus.saveWorkoutFocus(A,'plan',{id:'late'},0,localStorage)
   const sessionKey='fixture-erasure-auth'
   const authStorage=auth.createErasureAwareAuthStorage(localStorage,{sessionKey})
   const bSession=JSON.stringify({user:{id:B},access_token:'fixture-b'})
   await authStorage.setItem(sessionKey,bSession)
   let staleAuth=false
   try{await authStorage.setItem(sessionKey,JSON.stringify({user:{id:A},access_token:'fixture-a'}));staleAuth=true}catch{}
   const preservedAuth=await authStorage.getItem(sessionKey)===bSession
   const route=await import('/src/accountAccessRules.js')
   const erasedRoute=route.accountAccessRoute({enabled:true,session:{user:{id:A}},online:false,localVerified:true})
   return {complete:result.complete,staleDraft:saved,staleQueue:queued,staleRating,staleBoard,staleFocus,staleAuth,preservedAuth,erasedRoute,
    aNavigation:sessionStorage.getItem('workset:navigation-reload-v1'),aMessage:sessionStorage.getItem('workset:message-drafts:'+A),bMessage:sessionStorage.getItem('workset:message-drafts:'+B)}
  },{A,B})
  expect(second).toEqual({complete:true,staleDraft:false,staleQueue:false,staleRating:false,staleBoard:false,staleFocus:false,staleAuth:false,preservedAuth:true,erasedRoute:'deleted',aNavigation:null,aMessage:null,bMessage:'private B second tab'})
 }finally{await context.setOffline(false);await other.close()}
})

test('Privacy policy is readable without sign-in and matches the public page',async({page})=>{
 await page.goto('/')
 const open=page.getByRole('button',{name:'Privacy policy',exact:true})
 await expect(open).toBeVisible()
 await open.click()
 const dialog=page.getByRole('dialog',{name:'WorkSet Privacy Policy'})
 await expect(dialog).toBeVisible()
 await expect(dialog.getByText('Account deletion, recovery and retention',{exact:true})).toBeVisible()
 await expect(dialog.getByText(/30-day recovery period/)).toBeVisible()
 await dialog.getByRole('button',{name:'Close',exact:true}).click()
 await expect(dialog).toHaveCount(0)
 await expect(open).toBeFocused()
 await page.goto('/privacy/index.html')
 await expect(page.getByRole('heading',{name:'WorkSet Privacy Policy',exact:true})).toBeVisible()
 await expect(page.getByText(/30-day recovery period/)).toBeVisible()
})
test('Privacy policy remains accessible in Account and Security settings',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-account"]').click()
 await page.locator('[data-me-section="security"] .me-section-toggle').click()
 await page.getByRole('button',{name:'Privacy policy',exact:true}).click()
 const dialog=page.getByRole('dialog',{name:'WorkSet Privacy Policy'})
 await expect(dialog.getByText('Device-only information and backups',{exact:true})).toBeVisible()
 await page.keyboard.press('Escape')
 await expect(dialog).toHaveCount(0)
})

test('Admin moderation queue prioritizes pending reports and verifies decisions',async({page})=>{
 await signedIn(page,{withAdmin:true})
 const rows=Array.from({length:27},(_,i)=>({id:'report-'+String(i+1).padStart(2,'0'),reported_user_id:'synthetic-member',content_kind:'message',reason:'spam',evidence:'Synthetic report '+(i+1),created_at:new Date(Date.UTC(2026,0,1,0,i)).toISOString(),status:'pending',resolved_at:null}))
 rows.unshift({id:'old-resolved',reported_user_id:'other-member',content_kind:'community_post',reason:'other',evidence:'Old resolved report',created_at:'2025-01-01T00:00:00Z',status:'dismissed',resolved_at:'2025-01-02T00:00:00Z'})
 const calls=[]
 let rejectDecision=false
 const moderationHeaders={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info','Access-Control-Expose-Headers':'Content-Range'}
 await page.route(/\/rest\/v1\/workset_content_reports\?/,async route=>{
  if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers:moderationHeaders});return}
  const params=new URL(route.request().url()).searchParams
  const status=params.get('status')?.replace(/^eq\./,'')
  expect(['pending','removed','dismissed','reviewed']).toContain(status)
  const matching=rows.filter(r=>r.status===status).sort((a,b)=>status==='pending'?a.created_at.localeCompare(b.created_at):b.created_at.localeCompare(a.created_at))
  const offset=Number(params.get('offset')||0),limit=Number(params.get('limit')||25)
  const data=matching.slice(offset,offset+limit)
  await route.fulfill({status:200,contentType:'application/json',headers:{...moderationHeaders,'Content-Range':data.length?offset+'-'+(offset+data.length-1)+'/'+matching.length:'*/'+matching.length},body:JSON.stringify(data)})
 })
 await page.route(/\/rest\/v1\/rpc\/workset_(resolve_content_report|restrict_reported_member)$/,async route=>{
  if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers:moderationHeaders});return}
  const args=route.request().postDataJSON()
  calls.push(args);expect(args.p_expected_user).toBe(userId)
  const row=rows.find(r=>r.id===args.p_report)
  expect(row).toBeTruthy()
  if(rejectDecision){await route.fulfill({status:403,contentType:'application/json',headers:moderationHeaders,body:JSON.stringify({code:'42501',message:'Denied'})});return}
  if(args.p_action){row.status=args.p_action;row.resolved_at='2026-01-02T00:00:00Z'}
  await route.fulfill({status:200,contentType:'application/json',headers:moderationHeaders,body:JSON.stringify(args.p_action||'2027-01-01T00:00:00Z')})
 })
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Administration/}).click()
 const queue=page.getByRole('region',{name:'Community moderation reports'})
 await expect(queue.getByText('Showing 1–25 of 27')).toBeVisible()
 await expect(queue.getByLabel('27 pending reports')).toBeVisible()
 await expect(queue.getByText('Old resolved report',{exact:true})).toHaveCount(0)
 await queue.getByRole('button',{name:'Next',exact:true}).click()
 await expect(queue.getByText('Showing 26–27 of 27')).toBeVisible()
 const last=queue.locator('article').filter({hasText:'Synthetic report 27'})
 await last.getByRole('button',{name:'Remove reported content'}).click()
 const dialog=page.getByRole('alertdialog',{name:'Confirm moderation decision'})
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
 expect(calls).toHaveLength(0)
 await last.getByRole('button',{name:'Remove reported content'}).click()
 await dialog.getByRole('button',{name:'Confirm',exact:true}).click()
 await expect(queue.getByRole('status')).toContainText('Reported content removed')
 await expect(queue.getByText('Showing 26–26 of 26')).toBeVisible()
 await queue.getByLabel('Report status').selectOption('removed')
 const removed=queue.locator('article').filter({hasText:'Synthetic report 27'})
 await expect(removed).toBeVisible()
 await removed.getByRole('button',{name:'Restrict posting for 7 days'}).click()
 await dialog.getByRole('button',{name:'Confirm',exact:true}).click()
 await expect(queue.getByRole('status')).toContainText('Posting restricted until')
 expect(calls.at(-1)).toMatchObject({p_report:'report-27',p_days:7})
 await removed.getByRole('button',{name:'Lift posting restriction'}).click()
 await dialog.getByRole('button',{name:'Confirm',exact:true}).click()
 await expect(queue.getByRole('status')).toContainText('Posting restriction lifted')
 await queue.getByLabel('Report status').selectOption('pending')
 await expect(queue.getByText('Showing 1–25 of 26')).toBeVisible()
 rejectDecision=true
 await queue.locator('article').first().getByRole('button',{name:'Dismiss report'}).click()
 await dialog.getByRole('button',{name:'Confirm',exact:true}).click()
 await expect(queue.getByRole('status')).toContainText('Could not confirm this decision')
 await expect(queue.locator('article')).toHaveCount(0)
 await queue.getByRole('button',{name:'Load reports'}).click()
 await expect(queue.getByText('Showing 1–25 of 26')).toBeVisible()
 rejectDecision=false
 rows.unshift({id:'member-report',reported_user_id:'synthetic-member',content_kind:'user',reason:'harassment',evidence:'',created_at:'2025-12-31T00:00:00Z',status:'pending',resolved_at:null})
 await queue.getByRole('button',{name:'Refresh reports'}).click()
 const memberReport=queue.locator('article').filter({hasText:'Member · harassment'})
 await expect(memberReport.getByRole('button',{name:'Remove reported content'})).toHaveCount(0)
 await memberReport.getByRole('button',{name:'Mark reviewed'}).click()
 await dialog.getByRole('button',{name:'Confirm',exact:true}).click()
 await expect(queue.getByRole('status')).toContainText('Member report reviewed')
 expect(calls.at(-1)).toMatchObject({p_report:'member-report',p_action:'reviewed'})
 await queue.getByLabel('Report status').selectOption('reviewed')
 await expect(memberReport).toBeVisible()
 await expect(memberReport.getByRole('button',{name:'Remove reported content'})).toHaveCount(0)
 await expect(memberReport.getByRole('button',{name:'Restrict posting for 7 days'})).toBeVisible()
})

test('Combined offline account access preserves local session and locks remote writes until verified',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>sessionStorage.getItem('test-offline')!=='yes'}))
 await page.goto('/tests/fixtures/local-account-access.html')
 const route=page.getByLabel('Account route'),result=page.getByLabel('Remote result')
 const send=()=>page.getByRole('button',{name:'Try remote write'}).click()
 await expect(route).toHaveText('active')
 await send();await expect(result).toHaveText('sent 1')
 await page.evaluate(()=>{sessionStorage.setItem('test-offline','yes');window.dispatchEvent(new Event('offline'))})
 await expect(route).toHaveText('local-only')
 await send();await expect(result).toHaveText('blocked 1')
 await page.getByRole('button',{name:'Recover local session'}).click()
 await expect(route).toHaveText('local-only')
 await page.reload()
 await expect(route).toHaveText('local-only')
 await send();await expect(result).toHaveText('blocked 0')
 await page.getByRole('button',{name:'Hold status'}).click()
 await page.evaluate(()=>{sessionStorage.removeItem('test-offline');window.dispatchEvent(new Event('online'))})
 await expect(route).toHaveText('checking')
 await send();await expect(result).toHaveText('blocked 0')
 await page.getByRole('button',{name:'Release status'}).click()
 await expect(route).toHaveText('active')
 await send();await expect(result).toHaveText('sent 1')
 await page.getByRole('button',{name:'Suspend account'}).click()
 await expect(route).toHaveText('recovery')
 await page.evaluate(()=>{sessionStorage.setItem('test-offline','yes');window.dispatchEvent(new Event('offline'))})
 await expect(route).toHaveText('recovery')
 await send();await expect(result).toHaveText('blocked 1')
})

test('Together horizontal swipes move between adjacent tabs and preserve vertical scrolling',async({page})=>{
 await signedIn(page);
 await page.getByRole('button',{name:'Together',exact:true}).click();
 const area=page.locator('.together-swipe-area');
 const surface=page.locator('main.app-together');
 const tab=name=>area.getByRole('button',{name,exact:true});
 const swipe=async(dx,dy,target=area)=>target.evaluate((node,{dx,dy})=>{
  const touch=(x,y)=>new Touch({identifier:1,target:node,clientX:x,clientY:y});
  const start=touch(Math.round(window.innerWidth/2),120);
  const end=touch(start.clientX+dx,start.clientY+dy);
  node.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[start],changedTouches:[start]}));
  node.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[end]}));
 },{dx,dy});
 await expect(tab('Friends & Live')).toHaveAttribute('aria-pressed','true');
 await swipe(-105,10);
 await expect(tab('My Team')).toHaveAttribute('aria-pressed','true');
 // Start on the main surface itself and on bottom padding, not the tab/card subtree.
 await swipe(-105,10,surface);
 await expect(tab('Community')).toHaveAttribute('aria-pressed','true');
 await swipe(-105,10);
 await expect(tab('Community')).toHaveAttribute('aria-pressed','true');
 await swipe(10,105);
 await expect(tab('Community')).toHaveAttribute('aria-pressed','true');
 await swipe(105,10,surface.locator('.bottom-space'));
 await expect(tab('My Team')).toHaveAttribute('aria-pressed','true');
 await surface.evaluate(node=>{
  node.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse',pointerId:7,isPrimary:true,button:0,clientX:120,clientY:400}));
  node.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'mouse',pointerId:7,isPrimary:true,button:0,clientX:230,clientY:410}));
 });
 await expect(tab('Friends & Live')).toHaveAttribute('aria-pressed','true');
 expect(await surface.evaluate(node=>getComputedStyle(node).touchAction)).toContain('pan-y');
 expect(await surface.evaluate(node=>node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(await page.evaluate(()=>window.innerHeight)-2);
 await tab('Community').click();
 await expect(tab('Community')).toHaveAttribute('aria-pressed','true');
});

test('Today displays distinct non-active workout hues',async({page})=>{
 await signedIn(page);
 const color=cls=>page.locator('.today-choice-'+cls).evaluate(el=>getComputedStyle(el).backgroundImage);
 const blue=await color('walk'),rose=await color('free'),indigo=await color('mobility');
 expect(blue).not.toBe('none');
 expect(rose).not.toBe('none');
 expect(indigo).not.toBe('none');
 expect(new Set([blue,rose,indigo]).size).toBe(3);
});

test('Unstarted exercise exposes Skip and Remove only from its top X and can reopen skipped sets',async({page})=>{
 await signedIn(page,{withStartedStrength:true,withUnstartedStrength:true});
 const exercise=page.locator('.flex-exercise').filter({hasText:'Strict press'});
 await expect(exercise).toBeVisible({timeout:15000});
 await expect(exercise.getByRole('button',{name:'Skip exercise',exact:true})).toHaveCount(0);
 const x=exercise.getByRole('button',{name:'Skip or remove Strict press from this workout'});
 await x.click();
 const prompt=page.locator('.remove-exercise-confirm');
 await expect(prompt.getByRole('button',{name:'Skip',exact:true})).toBeVisible();
 await expect(prompt.getByRole('button',{name:'Remove',exact:true})).toBeVisible();
 await prompt.getByRole('button',{name:'Keep it'}).click();
 await expect(exercise.locator('.set-progress-button.skipped')).toHaveCount(0);
 await x.click();
 await prompt.getByRole('button',{name:'Skip',exact:true}).click();
 await expect(exercise.locator('.set-progress-button.skipped')).toHaveCount(4);
 await exercise.locator('.set-progress-button.skipped').first().click();
 await expect(exercise.locator('.set-progress-button.skipped')).toHaveCount(3);
});

test('Batch A shares one WOD identity across Today and Together and preserves Back',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Workout of the Day',exact:true}).click()
 const hub=page.getByRole('region',{name:'Free workout'})
 await expect(hub.getByRole('button',{name:'Start Workout'})).toBeVisible()
 const title=await hub.locator('.free-hub-header h3').innerText()
 await hub.getByRole('button',{name:'Back'}).click()
 await expect(hub).toHaveCount(0)
 await page.getByRole('button',{name:'Together',exact:true}).click()
 await page.getByRole('button',{name:'Community',exact:true}).click()
 await page.getByRole('button',{name:'Workout of the Day',exact:true}).click()
 await expect(hub.locator('.free-hub-header h3')).toHaveText(title)
 await hub.getByRole('button',{name:'Back'}).click()
 await expect(hub).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Community',exact:true})).toHaveAttribute('aria-pressed','true')
})

test('Community keeps ended unfinished recaps collapsed without hiding completed sessions',async({page})=>{
 await signedIn(page,{withCommunity:true})
 const active='00000000-0000-4000-8000-000000000501',ended='00000000-0000-4000-8000-000000000502',completed='00000000-0000-4000-8000-000000000503'
 const ids=[active,ended,completed]
 await page.route(/\/rest\/v1\/(session_participants|shared_sessions|session_results)\?/,async route=>{
  const req=route.request(),url=new URL(req.url()),select=url.searchParams.get('select')
  let rows
  if(url.pathname.endsWith('/session_participants')&&select==='session_id')rows=ids.map(session_id=>({session_id}))
  else if(url.pathname.endsWith('/session_participants')&&select==='session_id,user_id,display_name')rows=ids.map(session_id=>({session_id,user_id:userId,display_name:'Test Athlete'}))
  else if(url.pathname.endsWith('/shared_sessions')&&select==='id,program,week,lift,status,created_at,completed_at')rows=[
   {id:active,program:'Active session',week:1,lift:'Squat',status:'active',created_at:'2026-12-20T10:00:00Z'},
   {id:ended,program:'Ended session',week:1,lift:'Squat',status:'completed',created_at:'2026-12-19T10:00:00Z',completed_at:'2026-12-19T11:00:00Z'},
   {id:completed,program:'Completed session',week:1,lift:'Squat',status:'completed',created_at:'2026-12-18T10:00:00Z',completed_at:'2026-12-18T11:00:00Z'}
  ]
  else if(url.pathname.endsWith('/session_results')&&select==='session_id,user_id,total_volume,completed_at')rows=[{session_id:completed,user_id:userId,total_volume:500,completed_at:'2026-12-18T11:00:00Z'}]
  else return route.fallback()
  if(req.method()==='OPTIONS')return route.fallback()
  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(rows)})
 })
 await page.getByRole('button',{name:'Together',exact:true}).click()
 await page.getByRole('button',{name:'Community',exact:true}).click()
 const recaps=page.locator('.program-live-recaps')
 await recaps.locator(':scope > summary').click()
 await expect(recaps.getByText('Active session · Week 1 · Squat')).toBeVisible()
 await expect(recaps.getByText('Completed session · Week 1 · Squat')).toBeVisible()
 const archive=recaps.locator('.program-live-recaps-archive')
 await expect(archive.locator('summary')).toHaveText('Ended / unfinished sessions (1)')
 await expect(archive.getByText('Ended session · Week 1 · Squat')).not.toBeVisible()
 await archive.locator('summary').click()
 await expect(archive.getByText('Ended session · Week 1 · Squat')).toBeVisible()
 await expect(archive.getByText('0 of 1 finished')).toBeVisible()
 await expect(recaps).toHaveAttribute('open','')
})
 
test('Batch A Community privacy syncs across settings and feed and moderation is behind the profile',async({page})=>{
 const {communityWrites,setRemoteBodyweight}=await signedIn(page,{withCommunity:true,communityDelay:650})
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-account"]').click()
 await page.locator('[data-me-section="security"] .me-section-toggle').click()
 const sharing=page.getByRole('switch',{name:'Community sharing'})
 await expect(sharing).toHaveAttribute('aria-checked','false')
 await sharing.click()
 await expect(sharing).toHaveAttribute('aria-checked','true')
 await page.getByRole('button',{name:'Together',exact:true}).click()
 await page.getByRole('button',{name:'Community',exact:true}).click()
 await expect(sharing).toHaveAttribute('aria-checked','true')
 const bodyweight=page.getByRole('checkbox',{name:/Share bodyweight/})
 await expect(page.getByText('No community workouts yet.',{exact:false})).toHaveCount(0)
 await expect(page.locator('.community-feed')).toHaveAttribute('aria-busy','true')
 await expect(page.locator('.community-feed .community-card')).toHaveCount(1)
 await expect(bodyweight).toBeEnabled()
 await expect(bodyweight).not.toBeChecked()
 // Controlled checkbox changes only after the server confirms the preference.
 await bodyweight.click()
 await expect(bodyweight).toBeChecked()
 await expect(bodyweight).toBeEnabled()
 await expect(page.getByText('Bodyweight sharing is on for future workout summaries.',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'My Team',exact:true}).click()
 await page.getByRole('button',{name:'Community',exact:true}).click()
 await expect(bodyweight).toBeChecked()
 await expect(bodyweight).toBeEnabled()
 // Simulate another client saving the preference, then foreground this view.
 setRemoteBodyweight(false)
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect(bodyweight).not.toBeChecked()
 await expect(bodyweight).toBeEnabled()
 setRemoteBodyweight(true)
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect(bodyweight).toBeChecked()
 await expect(bodyweight).toBeEnabled()
 await bodyweight.click()
 await expect(bodyweight).not.toBeChecked()
 await expect(bodyweight).toBeEnabled()
 await expect(page.getByText('Bodyweight sharing is off for future workout summaries.',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'My Team',exact:true}).click()
 await page.getByRole('button',{name:'Community',exact:true}).click()
 await expect(bodyweight).not.toBeChecked()
 await sharing.click()
 await expect(sharing).toHaveAttribute('aria-checked','false')
 await expect.poll(()=>communityWrites).toEqual([true,false,'delete'])
 const feed=page.locator('.community-feed')
 await expect(feed.getByRole('button',{name:'Report post'})).toHaveCount(0)
 await expect(feed.getByRole('button',{name:'Block member'})).toHaveCount(0)
 await feed.getByRole('button',{name:'@community-teammate'}).click()
 const profile=page.getByRole('dialog',{name:'@community-teammate'})
 await expect(profile.getByRole('button',{name:'Add Friend'})).toBeEnabled()
 await profile.getByRole('button',{name:'More member actions'}).click()
 await expect(profile.getByRole('button',{name:'Remove Friend'})).toHaveCount(0)
 await profile.getByRole('button',{name:'Report post',exact:true}).click()
 await profile.getByLabel('Reason').selectOption('spam')
 await profile.getByRole('button',{name:'Submit report'}).click()
 await expect(profile.getByRole('status')).toContainText('Report received')
 await profile.getByRole('button',{name:'← Member actions'}).click()
 await profile.getByRole('button',{name:'More member actions'}).click()
 await profile.getByRole('button',{name:'Report member',exact:true}).click()
 await profile.getByLabel('Reason').selectOption('harassment')
 await profile.getByRole('button',{name:'Submit report'}).click()
 await expect(profile.getByRole('status')).toContainText('Report received')
 await profile.getByRole('button',{name:'← Member actions'}).click()
 await profile.getByRole('button',{name:'More member actions'}).click()
 await profile.getByRole('button',{name:'Block',exact:true}).click()
 await profile.getByRole('button',{name:'Confirm block'}).click()
 await expect(profile).toHaveCount(0)
 await expect(feed.getByRole('button',{name:'@community-teammate'})).toHaveCount(0)
})

test('Batch B superset alternates separate cards and preserves workout history',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 await page.emulateMedia({reducedMotion:'reduce'})
 const {workoutWrites}=await signedIn(page,{withStartedStrength:true,withUnstartedStrength:true,withAlternatingStrength:true})
 const press=page.locator('#workout-exercise-0'),row=page.locator('#workout-exercise-1')
 await expect(press.locator('.current-set-panel')).toBeVisible({timeout:15000})
 await press.getByRole('button',{name:'More actions for Strict press'}).click()
 await page.getByRole('dialog',{name:'Exercise actions: Strict press'}).getByRole('button',{name:'Link superset',exact:true}).click()
 await page.getByRole('dialog',{name:'Link superset'}).getByRole('button',{name:'Dumbbell Row',exact:true}).click()
 await expect(press.locator('.superset-badge')).toHaveText('Superset A1')
 await expect(row.locator('.superset-badge')).toHaveText('Superset A2')
 await expect(press.locator('.current-set-panel')).toBeVisible()
 await expect(row.locator('.current-set-panel')).toHaveCount(0)
 await expect.poll(()=>page.evaluate(()=>{
  const draft=JSON.parse(localStorage.getItem('workset-local-draft-v2:00000000-0000-4000-8000-000000000001:00000000-0000-4000-8000-000000000099')||'null')?.value
  return Boolean(draft?.exercises?.[0]?.supersetGroupId&&draft.exercises[0].supersetGroupId===draft.exercises[1].supersetGroupId)
 })).toBe(true)
 await page.reload()
 await expect(press.locator('.superset-badge')).toHaveText('Superset A1')
 await expect(row.locator('.superset-badge')).toHaveText('Superset A2')
 const panel=card=>card.locator('.current-set-panel')
 await assertExerciseAccent(press,'a',true)
 await assertExerciseAccent(row,'b',false)
 for(let i=1;i<=3;i++){
   await expect(panel(press).getByRole('heading',{name:'Set '+i+' of 4'})).toBeVisible()
   await panel(press).locator('.current-set-weight input').first().fill(String(100+i))
   await panel(press).locator('.current-set-reps input').fill('4')
   await expect(panel(row)).toHaveCount(0)
   await panel(press).getByRole('button',{name:'Complete Set '+i,exact:true}).click()
   await expect(panel(row).getByRole('heading',{name:'Set '+i+' of 3'})).toBeVisible()
   await assertExerciseAccent(press,'a',false)
   await assertExerciseAccent(row,'b',true)
   await expect(panel(row)).toBeInViewport({ratio:.8})
   await expect(page.locator('.header-timer-live')).toContainText(/Rest/i)
   await panel(row).getByRole('button',{name:'Complete Set '+i,exact:true}).click()
   await assertExerciseAccent(press,'a',true)
   if(i<3)await assertExerciseAccent(row,'b',false)
 }
 await expect(panel(press).getByRole('heading',{name:'Set 4 of 4'})).toBeVisible()
 await expect(row.locator('.set-progress-button.done')).toHaveCount(3)
 await expect(row).toHaveClass(/done/)
 await expect(row).toHaveCSS('background-image',/rgb\(41, 75, 69\)/)
 await expect(panel(row)).toHaveCount(0)
 await panel(press).locator('.current-set-weight input').first().fill('104')
 await panel(press).getByRole('button',{name:'Complete Set 4',exact:true}).click()
 await expect(press.locator('.set-progress-button.done')).toHaveCount(4)
 await expect(panel(row)).toHaveCount(0)
 await page.getByRole('button',{name:'FINISH WORKOUT',exact:true}).click()
 await expect(page.getByRole('region',{name:'Workout summary'})).toBeVisible()
 await expect.poll(()=>workoutWrites.length).toBe(1)
 const exercises=workoutWrites[0].workout.exercises
 expect(exercises).toHaveLength(2)
 expect(exercises[0].supersetGroupId).toBeTruthy()
 expect(exercises[0].supersetGroupId).toBe(exercises[1].supersetGroupId)
 expect(exercises[0].setProgress.map(s=>Number(s.weight))).toEqual([101,102,103,104])
 expect(exercises[1].setProgress.every(s=>s.done)).toBe(true)
 await expect(page.locator('.header-timer-live')).toHaveCount(0)
})

test('Batch B unlink removes both badges without modifying logged sets',async({page})=>{
 await signedIn(page,{withStartedStrength:true,withAlternatingStrength:true})
 const press=page.locator('#workout-exercise-0'),row=page.locator('#workout-exercise-1')
 await press.getByRole('button',{name:'More actions for Strict press'}).click()
 await page.getByRole('dialog',{name:'Exercise actions: Strict press'}).getByRole('button',{name:'Link superset',exact:true}).click()
 await page.getByRole('dialog',{name:'Link superset'}).getByRole('button',{name:'Dumbbell Row',exact:true}).click()
 await expect(row.locator('.superset-badge')).toHaveText('Superset A2')
 await row.getByRole('button',{name:'More actions for Dumbbell Row'}).click()
 await page.getByRole('dialog',{name:'Exercise actions: Dumbbell Row'}).getByRole('button',{name:'Unlink superset',exact:true}).click()
 await expect(page.locator('.superset-badge')).toHaveCount(0)
 await expect(press.locator('.set-progress-button.done')).toHaveCount(2)
 await expect(row.locator('.set-progress-button.done')).toHaveCount(0)
})

test('Batch E completion pill is inline, opens a quick sheet and closes on reload',async({page})=>{
 await signedIn(page,{withStrengthSession:true})
 const pill=page.locator('.today-completion-pill')
 const sheet=page.getByRole('dialog',{name:"Today's completed workouts"})
 await expect(pill).toContainText('1 completed')
 await expect(page.locator('.today-completed-workouts')).toHaveCount(0)
 await expect(sheet).toHaveCount(0)
 const row=page.locator('.today-heading-row')
 await expect(row.locator('.today-completion-pill')).toHaveCount(1)
 const title=await row.locator('h2').boundingBox(),badge=await pill.boundingBox()
 expect(badge.x).toBeGreaterThanOrEqual(title.x+title.width-1)
 await pill.click()
 await expect(sheet).toBeVisible()
 await expect(sheet.locator('.today-completed-entry')).toContainText('990 lb')
 await page.reload()
 await expect(pill).toBeVisible()
 await expect(sheet).toHaveCount(0)
 await pill.click()
 await sheet.getByRole('button',{name:'Open history & calendar',exact:true}).click()
 await expect(page.locator('.app-header h1')).toHaveText('History')
 await page.getByRole('button',{name:'Workset home'}).click()
 await expect(pill).toBeVisible()
 await expect(sheet).toHaveCount(0)
})
test('Batch D Today program hero, primary pair, cardio grid and slim recovery strip have balanced order',async({page})=>{
 await signedIn(page)
 await expect(page.locator('.today-choice-grid')).toBeVisible()
 await expect(page.locator('.today-completion-pill')).toHaveCount(0)
 await expect(page.locator('.today-completed-workouts')).toHaveCount(0)
 const grid=page.locator('.batch-c-today-grid')
 const keys=await grid.locator(':scope > button').evaluateAll(items=>items.map(el=>[...el.classList].find(c=>c.startsWith('today-choice-'))))
 expect(keys).toEqual(['today-choice-program','today-choice-wod','today-choice-free','today-choice-run','today-choice-bike','today-choice-walk','today-choice-conditioning','today-choice-mobility','today-choice-nutrition'])
 const box=cls=>grid.locator('.today-choice-'+cls).boundingBox()
 const [wod,free,program,run,bike,walk,other,warm,food]=await Promise.all(['wod','free','program','run','bike','walk','conditioning','mobility','nutrition'].map(box))
 for(const [a,b] of [[wod,free],[run,bike],[walk,other]]){expect(Math.abs(a.y-b.y)).toBeLessThan(2);expect(Math.abs(a.width-b.width)).toBeLessThan(2)}
 expect(wod.y-(program.y+program.height)).toBeGreaterThanOrEqual(19)
 expect(run.y).toBeGreaterThan(wod.y)
 expect(wod.height).toBeGreaterThanOrEqual(run.height+12)
 expect(warm.y).toBeGreaterThan(walk.y)
 expect(warm.height).toBeLessThan(run.height)
 expect(Math.abs(warm.width-food.width)).toBeLessThan(2)
 expect(Math.abs(program.width-food.width)).toBeLessThan(2)
 const weekly=await page.locator('.today-week-summary').boundingBox()
 expect(Math.abs(weekly.height-food.height)).toBeLessThan(2)
 expect(food.height).toBeGreaterThan(warm.height)
 expect(await grid.locator('.today-choice-nutrition').evaluate(el=>getComputedStyle(el).backgroundImage)).not.toBe(await page.locator('.today-week-summary').evaluate(el=>getComputedStyle(el).backgroundImage))
 await expect(page.getByRole('button',{name:'Classic Workset workout',exact:true})).toHaveCount(0)
})

test('Pre-release retires old personal launcher while preserving its saved draft',async({page})=>{
 const key='wb-draft-'+userId+'-andy-hybrid-12-1-Squat'
 await page.addInitScript(k=>localStorage.setItem(k,JSON.stringify({version:1,base:{kind:'insert'},dirty:true,workout:{main:[{weight:123,actualReps:5,done:true}],note:'Saved beta draft',complete:false}})),key)
 await signedIn(page)
 await expect(page.getByRole('button',{name:'Classic Workset workout',exact:true})).toHaveCount(0)
 await expect(page.getByRole('region',{name:'Saved workout recovery'})).toHaveCount(0)
 await expect(page.locator('.legacy-recovery-banner')).toHaveCount(0)
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).workout.note,key)).toBe('Saved beta draft')
 await expect(page.locator('.today-program-hero')).toBeVisible()
})
test('Batch D exercise swap keeps completed sets under their original name',async({page})=>{
 await signedIn(page,{withStartedStrength:true,withAlternatingStrength:true})
 const press=page.locator('#workout-exercise-0')
 await press.getByRole('button',{name:'More actions for Strict press'}).click()
 const menu=page.getByRole('dialog',{name:'Exercise actions: Strict press'})
 await menu.getByRole('button',{name:'Alternatives / Swap exercise',exact:true}).click()
 await menu.getByRole('button',{name:'DB Shoulder Press',exact:true}).click()
 await expect(menu).toContainText('Completed and skipped sets stay with Strict press')
 await menu.getByRole('button',{name:'Confirm swap'}).click()
 await expect(press.locator('.exercise-name-line strong')).toHaveText('Strict press')
 await expect(press.locator('.set-progress-button.done')).toHaveCount(2)
 const replacement=page.locator('#workout-exercise-1')
 await expect(replacement.locator('.exercise-name-line strong')).toHaveText('DB Shoulder Press')
 await expect(replacement.locator('.set-progress-button.done')).toHaveCount(0)
 await expect(replacement.locator('.set-progress-button')).toHaveCount(2)
 await expect(replacement.locator('.current-set-panel')).toBeVisible()
 await expect(page.locator('#workout-exercise-2 .exercise-name-line strong')).toHaveText('Dumbbell Row')
 await expect(page.getByRole('button',{name:'Use regular Today workout'})).toHaveCount(0)
})

test('Batch E header utilities fit narrow screens and brand returns home without a timer bar',async({page})=>{
 await page.setViewportSize({width:320,height:780})
 await signedIn(page)
 const header=page.locator('.app-header')
 const timer=header.locator('.header-training-timer')
 await expect(header.getByRole('button',{name:'Workset home'})).toBeVisible()
 await expect(header.getByRole('button',{name:'History & calendar',exact:true})).toBeVisible()
 await expect(header.getByRole('button',{name:'Open messages'})).toBeVisible()
 await expect(header.locator('.ws-bell')).toBeVisible()
 const rects=await header.locator('.ws-header-actions :is(summary,.ws-calendar-header-button,.ws-bell,.ws-messages-header-button)').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,right:r.right,y:r.y,height:r.height}}))
 expect(rects).toHaveLength(4)
 for(const r of rects){expect(r.x).toBeGreaterThanOrEqual(0);expect(r.right).toBeLessThanOrEqual(321);expect(r.height).toBeGreaterThanOrEqual(40);expect(Math.abs(r.y-rects[0].y)).toBeLessThanOrEqual(1)}
 await expect(page.locator('main.app > .training-timer-panel')).toHaveCount(0)
 await timer.locator('summary').click()
 await expect(timer.getByRole('button',{name:'Start',exact:true})).toBeVisible()
 await timer.getByRole('button',{name:'Start',exact:true}).click()
 await expect(timer.locator('.header-timer-live')).toBeVisible()
 await expect(timer).not.toHaveAttribute('open','')
 // Repeated immediate dismissal must not be undone by queued native toggle events.
 for(let i=0;i<3;i++){
   await timer.locator('summary').click()
   await expect(timer.getByRole('button',{name:'Pause'})).toBeVisible()
   await page.keyboard.press('Escape')
   await expect(timer).not.toHaveAttribute('open','')
   await expect(timer.locator('summary')).toHaveAttribute('aria-expanded','false')
   await expect(timer.locator('.header-timer-live')).toBeVisible()
 }
 await header.getByRole('button',{name:'History & calendar',exact:true}).click()
 await expect(header.locator('h1')).toHaveText('History')
 await expect(timer.locator('.header-timer-live')).toBeVisible()
 await header.getByRole('button',{name:'Workset home'}).click()
 await expect(header.locator('h1')).toHaveText('Today')
 await timer.locator('summary').click()
 await timer.getByRole('button',{name:'Pause'}).click()
 await timer.getByRole('button',{name:'Reset'}).click()
 await expect(timer.locator('.header-timer-live')).toHaveCount(0)
 await timer.getByRole('button',{name:'Close timer'}).click()
 await expect(timer).not.toHaveAttribute('open','')
})
test('Batch E brand closes the program-day subview and retains the program hero',async({page})=>{
 await signedIn(page,{withTrackedPreview:true})
 const hero=page.getByRole('region',{name:'Next Day Program'})
 await expect(hero).toBeVisible()
 await hero.getByRole('button',{name:'Change day'}).click()
 await expect(page.locator('.today-program-continue-panel')).toBeVisible()
 await page.getByRole('button',{name:'Workset home'}).click()
 await expect(hero).toBeVisible()
 await expect(page.locator('.today-program-continue-panel')).toHaveCount(0)
})

test('Batch F manual review is required before private save and public submission',async({page})=>{
 await signedIn(page)
 let writes=[]
 await page.route(/\/rest\/v1\/workset_wod_templates(?:\?|$)/,async route=>{
  const req=route.request()
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(req.method()==='POST'){
   const row=req.postDataJSON();writes.push(row)
   return route.fulfill({status:201,headers,contentType:'application/json',body:JSON.stringify({...row,id:'00000000-0000-4000-8000-000000000998',created_at:new Date().toISOString()})})
  }
  return route.fulfill({status:200,headers,contentType:'application/json',body:'[]'})
 })
 await page.getByRole('button',{name:'Board',exact:true}).click()
 await page.getByRole('button',{name:'Workouts',exact:true}).click()
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
 await studio.getByRole('textbox',{name:'Workout name'}).fill('Reviewed AMRAP')
 await studio.getByLabel('Workout format',{exact:true}).selectOption('AMRAP')
 await studio.getByLabel('Workout duration').fill('12')
 await studio.getByRole('textbox',{name:'Workout instructions'}).fill('10 air squats\n8 push-ups')
 await expect(studio.getByRole('button',{name:'Start reviewed workout'})).toBeDisabled()
 expect(writes).toHaveLength(0)
 await studio.getByRole('checkbox',{name:/I checked the workout/}).check()
 await studio.getByRole('textbox',{name:'Workout instructions'}).fill('10 air squats\n6 push-ups')
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
 await studio.getByRole('checkbox',{name:/I checked the workout/}).check()
 await studio.getByRole('button',{name:'Save privately'}).click()
 await expect(studio.getByRole('status')).toContainText('Saved privately')
 expect(writes[0].status).toBe('private')
 expect(writes[0].steps).toEqual(['10 air squats','6 push-ups'])
 await studio.getByRole('button',{name:'Submit for public review'}).click()
 await page.getByRole('alertdialog',{name:'Submit for approval'}).getByRole('button',{name:'Submit for review'}).click()
 await expect(studio.getByRole('status')).toContainText('not public')
 expect(writes.map(w=>w.status)).toEqual(['private','pending'])
 await studio.getByRole('button',{name:'Public workouts',exact:true}).click()
 await expect(studio.getByText('No workouts here yet.')).toBeVisible()
 await expect(studio.getByRole('button',{name:'Review queue'})).toHaveCount(0)
})

test('Batch F real printed photo OCR stays editable and does not write raw output',async({page,browserName})=>{
 test.skip(browserName!=='chromium'||page.viewportSize().width<700,'Run real OCR once on desktop Chromium; review controls tested across browsers.')
 test.setTimeout(110000)
 await signedIn(page)
 const writes=[]
 page.on('request',req=>{if(/\/rest\/v1\/(?:workset_wod_templates|planned_workouts)(?:\?|$)/.test(req.url())&&['POST','PATCH'].includes(req.method()))writes.push(req.url())})
 await page.getByRole('button',{name:'Board',exact:true}).click()
 await page.getByRole('button',{name:'Workouts',exact:true}).click()
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const image=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=1200;c.height=480
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='black';ctx.font='bold 64px Arial'
  ;['17 MIN EMOM','13 WALL BALLS','6 BOX JUMPS'].forEach((s,i)=>ctx.fillText(s,40,100+130*i))
  return c.toDataURL('image/png').split(',')[1]
 })
 await studio.getByLabel('Choose whiteboard photo').setInputFiles({name:'board.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')})
 await studio.getByRole('button',{name:'Scan photo'}).click()
 await expect(studio.getByRole('textbox',{name:'Workout instructions'})).toHaveValue(/WALL BALLS/i,{timeout:95000})
 await expect(studio.getByRole('textbox',{name:'Workout instructions'})).not.toHaveValue(/AIR SQUATS|PUSH UPS/i)
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
 await expect(studio.getByRole('textbox',{name:'Workout instructions'})).toBeEditable()
 expect(writes).toHaveLength(0)
})

test('Whiteboard enhanced scan reads a faint photo with a title above the workout',async({page,browserName})=>{
 test.skip(browserName!=='chromium'||page.viewportSize().width<700,'Run actual local OCR on desktop Chromium; review controls are covered on other browsers.')
 test.setTimeout(110000)
 await signedIn(page)
 const writes=[]
 page.on('request',req=>{if(/\/rest\/v1\/(?:workset_wod_templates|planned_workouts)(?:\?|$)/.test(req.url())&&['POST','PATCH'].includes(req.method()))writes.push(req.url())})
 await page.getByRole('button',{name:'Board',exact:true}).click()
 await page.getByRole('button',{name:'Workouts',exact:true}).click()
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const image=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=1100;c.height=620
  const ctx=c.getContext('2d');ctx.fillStyle='#e5e5e5';ctx.fillRect(0,0,c.width,c.height)
  ctx.fillStyle='#bcbcbc';ctx.font='bold 68px Arial'
  ;['MONDAY WOD','19 MIN AMRAP','14 WALL BALLS','7 BOX JUMPS'].forEach((s,i)=>ctx.fillText(s,40+(i%2)*25,100+140*i))
  return c.toDataURL('image/jpeg',.86).split(',')[1]
 })
 await studio.getByLabel('Choose whiteboard photo').setInputFiles({name:'synthetic-faint-board.jpg',mimeType:'image/jpeg',buffer:Buffer.from(image,'base64')})
 await studio.getByRole('button',{name:'Enhanced scan',exact:true}).click()
 await expect(studio.getByRole('textbox',{name:'Workout instructions'})).toHaveValue(/WALL BALLS/i,{timeout:95000})
 await expect(studio.getByLabel('Workout format',{exact:true})).toHaveValue('AMRAP')
 await expect(studio.getByLabel('Workout duration',{exact:true})).toHaveValue('19')
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
 await expect(studio.getByRole('button',{name:'Start reviewed workout'})).toBeDisabled()
 await expect(studio.getByRole('textbox',{name:'Workout instructions'})).toBeEditable()
 expect(writes).toHaveLength(0)
})

test('Batch F guest may create privately, not submit or browse public workouts',async({page})=>{
 await signedIn(page,{withGuest:true})
 await page.getByRole('button',{name:'Board',exact:true}).click()
 await page.getByRole('button',{name:'Workouts',exact:true}).click()
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 await studio.getByRole('textbox',{name:'Workout name'}).fill('Guest workout')
 await studio.getByRole('textbox',{name:'Workout instructions'}).fill('10 squats')
 await studio.getByRole('checkbox',{name:/I checked the workout/}).check()
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeEnabled()
 await expect(studio.getByRole('button',{name:'Start reviewed workout'})).toBeEnabled()
 await expect(studio.getByRole('button',{name:'Submit for public review'})).toHaveCount(0)
 await expect(studio.getByRole('button',{name:'Public workouts',exact:true})).toHaveCount(0)
 await expect(studio.getByRole('button',{name:'Review queue'})).toHaveCount(0)
})
test('Batch F administrator approves exact pending text before public display',async({page})=>{
 await signedIn(page,{withAdmin:true})
 let row={id:'00000000-0000-4000-8000-000000000987',user_id:'00000000-0000-4000-8000-000000000302',title:'Pending row workout',format:'For time',minutes:null,steps:['5 rounds','10 rows'],status:'pending',created_at:new Date().toISOString()}
 const reviews=[]
 await page.route(/\/rest\/v1\/workset_wod_templates(?:\?|$)/,async route=>{
  const req=route.request(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(req.method()==='PATCH'){
   const payload=req.postDataJSON();reviews.push(payload);row={...row,...payload}
   return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(row)})
  }
  const publicOnly=new URL(req.url()).searchParams.get('status')==='eq.approved'
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(publicOnly&&row.status!=='approved'?[]:[row])})
 })
 await page.getByRole('button',{name:'Board',exact:true}).click()
 await page.getByRole('button',{name:'Workouts',exact:true}).click()
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 await studio.getByRole('button',{name:'Public workouts',exact:true}).click()
 await expect(studio.getByText('No workouts here yet.')).toBeVisible()
 await studio.getByRole('button',{name:'Review queue'}).click()
 await expect(studio.getByText('Pending row workout')).toBeVisible()
 await studio.getByRole('button',{name:'Approve',exact:true}).click()
 expect(reviews).toHaveLength(0)
 await page.getByRole('alertdialog',{name:'Approve workout'}).getByRole('button',{name:'Approve and publish'}).click()
 await expect(studio.getByRole('button',{name:'Remove from public'})).toBeVisible()
 expect(reviews).toEqual([{status:'approved'}])
 await studio.getByRole('button',{name:'Public workouts',exact:true}).click()
 await expect(studio.getByText('Pending row workout')).toBeVisible()
 await studio.getByRole('button',{name:'Open workout'}).click()
 await expect(studio.getByRole('textbox',{name:'Workout instructions'})).toHaveValue('5 rounds\n10 rows')
 await expect(studio.getByRole('button',{name:'Start reviewed workout'})).toBeDisabled()
})
test('Batch F unreadable image retains manual preview and allows retry',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Board',exact:true}).click()
 await page.getByRole('button',{name:'Workouts',exact:true}).click()
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 await studio.getByRole('textbox',{name:'Workout name'}).fill('Manual fallback')
 await studio.getByRole('textbox',{name:'Workout instructions'}).fill('20 squats')
 await studio.getByLabel('Choose whiteboard photo').setInputFiles({name:'corrupt.png',mimeType:'image/png',buffer:Buffer.from('not an image')})
 await studio.getByRole('button',{name:'Scan photo'}).click()
 await page.getByRole('alertdialog',{name:'Scan another photo'}).getByRole('button',{name:'Scan',exact:true}).click()
 await expect(studio.getByRole('status')).toContainText(/photo could not be opened/i)
 await expect(studio.getByRole('textbox',{name:'Workout instructions'})).toHaveValue('20 squats')
 await expect(studio.getByRole('button',{name:'Scan photo'})).toBeEnabled()
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
})

test('Pre-release cancellation leaves the current runner, does not complete history, and stays cancelled after reload',async({page})=>{
 const {workoutWrites,cancelWrites}=await signedIn(page,{withStartedStrength:true,seedAuthOnce:true})
 await expect(page.locator('.flex-runner')).toBeVisible()
 await page.getByRole('button',{name:'Cancel workout',exact:true}).click()
 const modal=page.getByRole('alertdialog',{name:'Cancel workout',exact:true})
 await expect(modal).toBeVisible()
 await expect(modal.getByRole('button',{name:'Keep workout',exact:true})).toBeFocused()
 await modal.getByRole('button',{name:'Keep workout',exact:true}).click()
 await expect(modal).toHaveCount(0)
 await expect(page.locator('.flex-runner')).toBeVisible()
 expect(cancelWrites).toHaveLength(0)
 await page.getByRole('button',{name:'Cancel workout',exact:true}).click()
 await expect(modal).toBeVisible()
 await modal.getByRole('button',{name:'Yes, cancel',exact:true}).click()
 await expect(modal).toHaveCount(0,{timeout:20000})
 await expect(page.locator('.today-choice-grid')).toBeVisible()
 await expect.poll(()=>cancelWrites.length,{timeout:20000}).toBe(1)
 expect(cancelWrites[0].workout.cancelled_explicitly).toBe(true)
 expect(workoutWrites).toHaveLength(0)
 await page.reload()
 await expect(page.locator('.today-choice-grid')).toBeVisible()
 await expect(page.locator('.flex-runner')).toHaveCount(0)
})
test('Pre-release session remains stored across tabs, focus checks and reload without reseeding auth',async({page})=>{
 await signedIn(page,{seedAuthOnce:true})
 const read=()=>page.evaluate(()=>{
  const key=['4174','4175'].includes(location.port)?'sb-127-auth-token':'sb-example-auth-token'
  const s=JSON.parse(localStorage.getItem(key)||'null')
  return {owner:s?.user?.id,hasToken:Boolean(s?.access_token)}
 })
 expect(await read()).toEqual({owner:userId,hasToken:true})
 const nav=page.viewportSize().width<700?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
 for(const [tab,title] of [['Together','Together'],['Plan','Plan'],['Board','Whiteboard'],['Today','Today']]){
  await nav.getByRole('button',{name:tab,exact:true}).click()
  await expect(page.locator('.app-header h1')).toHaveText(title)
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  expect(await read()).toEqual({owner:userId,hasToken:true})
 }
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await expect(page.locator('.app-header h1')).toHaveText('Me')
 await page.reload()
 await expect(page.locator('.app-header')).toBeVisible({timeout:15000})
 expect(await read()).toEqual({owner:userId,hasToken:true})
 await page.getByRole('button',{name:'Workset home'}).click()
 await expect(page.locator('.today-choice-grid')).toBeVisible()
})

test('Batch G charts show actual volume, distinct training days, and selectable range and lift',async({page})=>{
 await signedIn(page,{withStrengthSession:true})
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Progress & Analytics/}).click()
 const volume=page.getByRole('region',{name:'Training volume',exact:true})
 const consistency=page.getByRole('region',{name:'Training consistency',exact:true})
 await expect(volume).toBeVisible()
 const prCard=page.locator('.recent-pr-home')
 await expect(prCard.getByRole('heading',{name:'Recent personal bests'})).toBeVisible()
 const prLayout=await prCard.locator('.section-heading').evaluate(node=>{
   const heading=node.querySelector('h3'),button=node.querySelector('button')
   const a=heading.getBoundingClientRect(),b=button.getBoundingClientRect()
   return {width:a.width,height:a.height,line:parseFloat(getComputedStyle(heading).lineHeight)||20,buttonWidth:b.width,overlap:a.right>b.left+1&&a.bottom>b.top+1&&a.top<b.bottom-1}
 })
 expect(prLayout.width).toBeGreaterThan(100)
 expect(prLayout.height).toBeLessThanOrEqual(prLayout.line*3+2)
 expect(prLayout.overlap).toBe(false)
 await expect(volume.locator('.analytics-chart-heading>strong')).toHaveText('990 lb')
 await expect(consistency.locator('.analytics-chart-heading>strong')).toHaveText('1 day')
 await expect(volume.locator('.weekly-trend-column')).toHaveCount(8)
 await page.getByRole('group',{name:'Chart time range'}).getByRole('button',{name:'12 weeks'}).click()
 await expect(volume.locator('.weekly-trend-column')).toHaveCount(12)
 await expect(volume.locator('.weekly-trend-selection')).toContainText('This week (in progress)')
 await volume.locator('.weekly-trend-column').first().click()
 await expect(volume.locator('.weekly-trend-selection strong')).toHaveText('0 lb')
 const nav=page.getByRole('navigation',{name:'Progress sections'})
 await nav.getByRole('button',{name:'Strength',exact:true}).click()
 await page.getByRole('group',{name:'Strength exercise filter'}).getByRole('button',{name:'Bench',exact:true}).click()
 await expect(page.locator('.analytics-strength-snapshot')).toContainText('Latest estimate')
 await expect(page.locator('.analytics-strength-snapshot')).toContainText('Best estimate')
 await expect(page.locator('.progress-saved-maxes')).toBeVisible()
 await nav.getByRole('button',{name:'Cardio',exact:true}).click()
 await page.getByRole('group',{name:'Cardio trend metric'}).getByRole('button',{name:'Steps',exact:true}).click()
 await expect(page.getByRole('region',{name:'Walk & run steps'})).toBeVisible()
 await nav.getByRole('button',{name:'History',exact:true}).click()
 await expect(page.getByRole('button',{name:'View Bench workout workout details'})).toBeVisible()
})
test('Batch G history opens trends directly and keeps history back navigation',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'History & calendar',exact:true}).click()
 await page.getByRole('button',{name:'View training trends ›',exact:true}).click()
 await expect(page.locator('.app-header h1')).toHaveText('Progress')
 await expect(page.getByRole('navigation',{name:'Progress sections'})).toBeVisible()
 await page.getByRole('button',{name:'← Back'}).first().click()
 await expect(page.locator('.app-header h1')).toHaveText('History')
})

test('Verified member changes a seeded username, rejects conflicts and searches exact handle',async({page})=>{
 const {inviteEmails}=await signedIn(page,{withUsernameInvite:true})
 let mine='member-1234567890abcdef',pending=false
 const calls=[],changes=[]
 await page.route(/\/rest\/v1\/rpc\/workset_username_friend(?:\?|$)/,async route=>{
   const req=route.request()
   if(req.method()==='OPTIONS')return route.fallback()
   const {p_action,p_username}=req.postDataJSON()
   calls.push([p_action,p_username])
   let body
   if(p_action==='ensure'||p_action==='mine')body={status:'ok',username:mine}
   else if(p_username===mine)body={status:'self'}
   else if(p_username!=='training-partner')body={status:'unavailable'}
   else if(p_action==='send'){pending=true;body={status:'outgoing',username:p_username}}
   else body={status:pending?'outgoing':'found',username:p_username}
   await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(body)})
 })
 await page.route(/\/rest\/v1\/rpc\/workset_username_change(?:\?|$)/,async route=>{
   if(route.request().method()==='OPTIONS')return route.fallback()
   const args=route.request().postDataJSON();changes.push(args)
   let body
   if(args.p_username==='taken-name')body={status:'conflict'}
   else if(args.p_username==='cooldown-name')body={status:'change_rate_limited'}
   else if(args.p_username==='test3')body={status:'changed',username:'test5'}
   else {mine=args.p_username;body={status:'changed',username:mine}}
   await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(body)})
 })
 await page.getByRole('button',{name:'Together',exact:true}).first().click()
 await page.getByRole('button',{name:'Friends & Live',exact:true}).click()
 await page.getByRole('button',{name:'+ Friend',exact:true}).click()
 const panel=page.getByRole('region',{name:'Find friends by username'})
 const own=panel.getByRole('region',{name:'Your username'})
 const search=panel.getByRole('region',{name:'Search by exact username'})
 await expect(own.getByText('Display name:',{exact:false})).toContainText('Test Athlete')
 await expect(own.getByText('@member-1234567890abcdef',{exact:true})).toBeHidden()
 await own.getByText('Current assigned username',{exact:true}).click()
 await expect(own.getByText('@member-1234567890abcdef',{exact:true})).toBeVisible()
 await own.getByRole('button',{name:'Change',exact:true}).click()
 const input=own.getByLabel('New username')
 await input.fill('Guest-0208080A')
 await own.getByRole('button',{name:'Save username'}).click()
 await expect(own.getByRole('status')).toContainText('reserved')
 await input.fill('test3.0')
 await own.getByRole('button',{name:'Save username'}).click()
 await expect(own.getByRole('status')).toContainText('no dots')
 expect(changes).toHaveLength(0)
 await input.fill('taken-name')
 await own.getByRole('button',{name:'Save username'}).click()
 await expect(own.getByRole('status')).toContainText('current username is unchanged')
 await expect(own.getByText('@member-1234567890abcdef',{exact:true})).toBeVisible()
 await input.fill('cooldown-name')
 await own.getByRole('button',{name:'Save username'}).click()
 await expect(own.getByRole('status')).toContainText('five minutes')
 await input.fill('test3')
 await own.getByRole('button',{name:'Save username'}).click()
 await expect(own.getByRole('status')).toContainText('different username')
 await expect(own.getByText('@member-1234567890abcdef',{exact:true})).toBeVisible()
 await input.fill('My-Handle')
 await own.getByRole('button',{name:'Save username'}).click()
 await expect(own.getByText('@my-handle',{exact:true})).toBeVisible()
 expect(changes.map(x=>x.p_username)).toEqual(['taken-name','cooldown-name','test3','my-handle'])
 expect(changes.every(x=>x.p_expected_username==='member-1234567890abcdef'&&typeof x.p_expected_user==='string')).toBe(true)
 const lookup=search.getByLabel("Friend's exact username")
 await lookup.fill('@my-handle')
 await search.getByRole('button',{name:'Find username'}).click()
 await expect(search.getByRole('status')).toHaveText('You cannot add yourself.')
 await lookup.fill('andy')
 await search.getByRole('button',{name:'Find username'}).click()
 await expect(search.getByRole('status')).toContainText('not their display name or email')
 await lookup.fill('@Training-Partner')
 await search.getByRole('button',{name:'Find username'}).click()
 await expect(search.getByText('@training-partner',{exact:true})).toBeVisible()
 await search.getByRole('button',{name:'Send friend request'}).click()
 await expect(search.getByRole('status')).toHaveText('Friend request pending. In-app and email invitations sent.')
 expect(inviteEmails).toHaveLength(1)
 await expect(search.getByRole('button',{name:'Send friend request'})).toHaveCount(0)
 await expect(page.getByLabel("Friend's email")).toBeVisible()
 expect(calls.filter(([action])=>['lookup','send'].includes(action))).toEqual([['lookup','my-handle'],['lookup','andy'],['lookup','training-partner'],['send','training-partner']])
})

test('Account deletion preview guest confirmation requires typed consent and never claims erasure',async({page})=>{
 await page.goto('/tests/fixtures/account-deletion.html?guest=true')
 const panel=page.getByRole('region',{name:'Guest account deletion preview'})
 await panel.getByRole('button',{name:'Request permanent guest deletion'}).click()
 await expect(panel.getByLabel('Type DELETE to confirm')).toBeVisible()
 await expect(panel.getByRole('button',{name:'Confirm guest deletion request'})).toBeDisabled()
 await expect(panel.locator('input[type=password]')).toHaveCount(0)
 await panel.getByLabel('Type DELETE to confirm').fill('DELETE')
 await panel.getByRole('button',{name:'Cancel',exact:true}).click()
 await panel.getByRole('button',{name:'Request permanent guest deletion'}).click()
 await expect(panel.getByRole('button',{name:'Confirm guest deletion request'})).toBeDisabled()
 await panel.getByLabel('Type DELETE to confirm').fill('DELETE')
 await panel.getByRole('button',{name:'Confirm guest deletion request'}).click()
 await expect(panel.getByRole('status')).toContainText('No data has been erased')
 await expect(panel.getByRole('button',{name:'Request permanent guest deletion'})).toHaveCount(0)
 await panel.getByRole('button',{name:'Check guest account status'}).click()
 await expect(panel.getByRole('status')).toContainText('No data has been erased')
})

test('Community modal sends directly and reflects four relationship states without email redirect',async({page})=>{
 const {communityActions,setCommunityRelationship,inviteEmails}=await signedIn(page,{withCommunity:true,communityDelay:650})
 await page.getByRole('button',{name:'Together',exact:true}).click()
 await page.getByRole('button',{name:'Community',exact:true}).click()
 await expect(page.getByText('No community workouts yet.',{exact:false})).toHaveCount(0)
 const card=page.locator('.community-feed').getByRole('button',{name:'@community-teammate'})
 await card.click()
 const modal=page.getByRole('dialog',{name:'@community-teammate'})
 await modal.getByRole('button',{name:'Add Friend'}).click()
 await expect(modal.getByText('Request sent to @community-teammate. In-app and email invitations sent.',{exact:true})).toBeVisible()
 await expect(modal.getByRole('button',{name:'Request Pending'})).toBeDisabled()
 await expect(page.getByText('Or find by email')).toHaveCount(0)
 await modal.getByRole('button',{name:'Cancel Request'}).click()
 await expect(modal.getByRole('button',{name:'Add Friend'})).toBeEnabled()
 await modal.getByRole('button',{name:'Close profile'}).click()
 setCommunityRelationship('incoming')
 await card.click()
 await expect(modal.getByRole('button',{name:'Accept',exact:true})).toBeEnabled()
 await expect(modal.getByRole('button',{name:'Decline',exact:true})).toBeEnabled()
 await modal.getByRole('button',{name:'More member actions'}).click()
 await expect(modal.getByRole('button',{name:'Remove Friend'})).toHaveCount(0)
 await expect(modal.getByRole('button',{name:'Report post',exact:true})).toHaveCount(0)
 await expect(modal.getByRole('button',{name:'Report member',exact:true})).toBeVisible()
 await expect(modal.getByRole('button',{name:'Block',exact:true})).toBeVisible()
 await modal.getByRole('button',{name:'Accept',exact:true}).click()
 await expect(modal.getByRole('button',{name:'Friends',exact:true})).toBeDisabled()
 await modal.getByRole('button',{name:'More member actions'}).click()
 await expect(modal.getByRole('button',{name:'Remove Friend'})).toBeEnabled()
 expect(communityActions.filter(x=>x!=='status')).toEqual(['send','cancel','accept'])
 expect(inviteEmails).toHaveLength(1)
})

test('Whiteboard manual typing survives late OCR, parent renders and failed scans without example text',async({page})=>{
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const instructions=studio.getByRole('textbox',{name:'Workout instructions'})
 await expect(instructions).toHaveValue('')
 await expect(instructions).toHaveAttribute('placeholder','Type your workout instructions here')
 const photo=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=64;return c.toDataURL('image/png').split(',')[1]})
 await studio.getByLabel('Choose whiteboard photo').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
 await studio.getByRole('button',{name:'Scan photo',exact:true}).click()
 await expect(instructions).toBeEditable()
 await instructions.pressSequentially('23 step ups')
 await page.getByRole('button',{name:'Parent re-render'}).click()
 await expect(instructions).toHaveValue('23 step ups')
 await page.getByRole('button',{name:'Resolve OCR'}).click()
 await expect(studio.getByRole('region',{name:'Separate scan transcription'})).toContainText('13 WALL BALLS')
 await expect(instructions).toHaveValue('23 step ups')
 await studio.getByRole('button',{name:'Keep manual instructions'}).click()
 await studio.getByRole('button',{name:'Enhanced scan',exact:true}).click()
 await page.getByRole('alertdialog',{name:'Scan another photo'}).getByRole('button',{name:'Scan',exact:true}).click()
 await instructions.pressSequentially(' and 9 rows')
 await page.getByRole('button',{name:'Reject OCR'}).click()
 await expect(studio.getByRole('status')).toContainText('Your instructions are unchanged')
 await expect(instructions).toHaveValue('23 step ups and 9 rows')
 await studio.getByRole('button',{name:'Scan photo',exact:true}).click()
 await page.getByRole('alertdialog',{name:'Scan another photo'}).getByRole('button',{name:'Scan',exact:true}).click()
 await page.getByRole('button',{name:'Empty OCR'}).click()
 await expect(studio.getByRole('status')).toContainText('No readable text found')
 await expect(instructions).toHaveValue('23 step ups and 9 rows')
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
})

test('Whiteboard camera and gallery pickers reset native filenames and retain only the active photo',async({page})=>{
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const gallery=studio.getByLabel('Choose whiteboard photo'),camera=studio.getByLabel('Take whiteboard photo')
 const filename=studio.getByLabel('Selected photo filename')
 const instructions=studio.getByRole('textbox',{name:'Workout instructions'})
 const bytes=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=64;return c.toDataURL('image/png').split(',')[1]})
 const makePhoto=name=>({name,mimeType:'image/png',buffer:Buffer.from(bytes,'base64')})
 await instructions.fill('Keep my instructions')
 await gallery.setInputFiles(makePhoto('gallery.png'))
 await expect(filename).toHaveText('Selected photo: gallery.png')
 await expect(gallery).toHaveValue('')
 await expect(camera).toHaveValue('')
 await camera.setInputFiles(makePhoto('camera.png'))
 await expect(filename).toHaveText('Selected photo: camera.png')
 await expect(gallery).toHaveValue('')
 await expect(camera).toHaveValue('')
 await expect(studio.getByAltText('Selected whiteboard photo')).toBeVisible()
 await studio.getByRole('button',{name:'Remove photo'}).click()
 await expect(filename).toHaveCount(0)
 await expect(studio.getByAltText('Selected whiteboard photo')).toHaveCount(0)
 await expect(gallery).toHaveValue('')
 await expect(camera).toHaveValue('')
 await camera.setInputFiles(makePhoto('camera.png'))
 await expect(filename).toHaveText('Selected photo: camera.png')
 await gallery.setInputFiles(makePhoto('gallery.png'))
 await gallery.setInputFiles(makePhoto('gallery.png'))
 await expect(filename).toHaveText('Selected photo: gallery.png')
 await expect(gallery).toHaveValue('')
 await expect(instructions).toHaveValue('Keep my instructions')
})

test('Whiteboard mobile editor survives keyboard-like resize, blur, scroll, parent refresh and late scan completion',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const instructions=studio.getByRole('textbox',{name:'Workout instructions'})
 const name=studio.getByRole('textbox',{name:'Workout name'})
 const photo=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=64;return c.toDataURL('image/png').split(',')[1]})
 await studio.getByLabel('Choose whiteboard photo').setInputFiles({name:'mobile.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
 await studio.getByRole('button',{name:'Scan photo',exact:true}).click()
 await name.fill('Manual workout')
 await studio.getByLabel('Workout format',{exact:true}).selectOption('AMRAP')
 await studio.getByLabel('Workout duration').fill('10')
 await instructions.focus()
 await page.setViewportSize({width:390,height:475})
 await instructions.pressSequentially('2 wall balls, 4 wall balls')
 await expect(instructions).toBeFocused()
 await instructions.evaluate(el=>el.blur())
 await page.setViewportSize({width:390,height:844})
 await studio.getByRole('button',{name:'Save privately'}).scrollIntoViewIfNeeded()
 await page.getByRole('button',{name:'Parent re-render'}).click()
 await expect(instructions).toHaveValue('2 wall balls, 4 wall balls')
 await instructions.scrollIntoViewIfNeeded()
 await instructions.focus()
 await page.setViewportSize({width:390,height:475})
 await instructions.evaluate(el=>el.setSelectionRange(el.value.length,el.value.length))
 await instructions.pressSequentially(', 8 wall balls')
 await instructions.evaluate(el=>el.blur())
 await page.setViewportSize({width:390,height:844})
 await page.getByRole('button',{name:'Resolve OCR'}).click()
 await expect(studio.getByRole('region',{name:'Separate scan transcription'})).toContainText('13 WALL BALLS')
 await expect(instructions).toHaveValue('2 wall balls, 4 wall balls, 8 wall balls')
 await expect(name).toHaveValue('Manual workout')
 await expect(studio.getByLabel('Workout format',{exact:true})).toHaveValue('AMRAP')
 await expect(studio.getByLabel('Workout duration')).toHaveValue('10')
 await studio.getByRole('button',{name:'Keep manual instructions'}).click()
 await expect(instructions).toHaveValue('2 wall balls, 4 wall balls, 8 wall balls')
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
})

test('Whiteboard editor stays mounted when a delayed cards read finishes',async({page})=>{
 await signedIn(page)
 let release,started
 const pending=new Promise(resolve=>{release=resolve})
 const requested=new Promise(resolve=>{started=resolve})
 await page.route(url=>url.pathname.endsWith('/rest/v1/whiteboard_notes'),async route=>{
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  started()
  await pending
  await route.fulfill({status:200,headers,contentType:'application/json',body:'[]'})
 })
 try{
  await page.getByRole('button',{name:'Board',exact:true}).click()
  await requested
  await page.getByRole('button',{name:'Workouts',exact:true}).click()
  const instructions=page.getByRole('region',{name:'Whiteboard workouts'}).getByRole('textbox',{name:'Workout instructions'})
  await instructions.fill('Keep these edits during the cards read')
  await instructions.evaluate(el=>{el.dataset.editorInstance='original'})
  const finished=page.waitForResponse(response=>response.url().includes('/rest/v1/whiteboard_notes')&&response.request().method()==='GET')
  release()
  await finished
  await expect(instructions).toHaveValue('Keep these edits during the cards read')
  await expect(instructions).toHaveAttribute('data-editor-instance','original')
  await page.getByRole('button',{name:'Cards',exact:true}).click()
  await page.getByRole('button',{name:'Workouts',exact:true}).click()
  await expect(instructions).toHaveValue('Keep these edits during the cards read')
 }finally{release()}
})

test('Offline cold startup uses the owned saved Today and Together recovers on reconnect',async({page})=>{
 test.setTimeout(45000)
 await signedIn(page,{withStrengthSession:true})
 const nav=page.locator('nav.primary-nav:visible, nav.app-level-mobile-nav:visible').first()
 await expect(nav.getByRole('button',{name:'Today',exact:true})).toBeEnabled()
 const key='workset-offline-state-v1:'+userId+':app-core'
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.value?.completedTrainingSessions?.some(x=>x.title==='Bench workout'),key)).toBe(true)
 // Mock the WebView connectivity signal without preventing the local dev shell
 // from loading. The separate production service-worker regression tests real offline assets.
 await page.addInitScript(()=>{
  window.__worksetTestOffline=true
  Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>!window.__worksetTestOffline})
 })
 let offlinePlanReads=0,observingOffline=true
 await page.route(url=>url.pathname.endsWith('/rest/v1/planned_workouts'),async route=>{
  if(observingOffline)offlinePlanReads++
  await route.fallback()
 })
 await page.reload()
 await expect(nav.getByRole('button',{name:'Today',exact:true})).toBeEnabled({timeout:5000})
 expect(offlinePlanReads).toBe(0)
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.value?.completedTrainingSessions?.some(x=>x.title==='Bench workout'),key)).toBe(true)
 await nav.getByRole('button',{name:'Together',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Together is offline'})).toBeVisible()
 await expect(page.getByText('Enable Workout Together',{exact:true})).toHaveCount(0)
 observingOffline=false
 await page.evaluate(()=>{window.__worksetTestOffline=false;window.dispatchEvent(new Event('online'))})
 await expect(page.getByRole('button',{name:'Start together',exact:true})).toBeVisible({timeout:15000})
})

test('Together transient read failure preserves service distinction and retry',async({page})=>{
 await signedIn(page)
 await page.locator('nav.primary-nav:visible, nav.app-level-mobile-nav:visible').first().getByRole('button',{name:'Together',exact:true}).click()
 await expect(page.getByRole('button',{name:'Start together',exact:true})).toBeVisible()
 let mode='network'
 await page.route(url=>url.pathname.endsWith('/rest/v1/together_invites'),async route=>{
  if(route.request().method()!=='GET'||mode==='ok')return route.fallback()
  if(mode==='network')return route.abort('failed')
  return route.fulfill({status:404,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({code:'PGRST205',message:'Table not found in schema cache'})})
 })
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(page.getByRole('heading',{name:'Together is offline'})).toBeVisible({timeout:15000})
 mode='schema'
 await page.getByRole('button',{name:'Retry Together'}).click()
 await expect(page.getByRole('heading',{name:'Together is temporarily unavailable'})).toBeVisible()
 await expect(page.getByText('Enable Workout Together',{exact:true})).toHaveCount(0)
 mode='ok'
 await page.getByRole('button',{name:'Retry Together'}).click()
 await expect(page.getByRole('button',{name:'Start together',exact:true})).toBeVisible()
})

test('Community uses published display name instead of generated handle and retains direct relationship actions',async({page})=>{
 const {communityActions,setCommunityRelationship}=await signedIn(page,{withCommunity:true,communityGeneratedIdentity:true})
 await page.getByRole('button',{name:'Together',exact:true}).click()
 await page.getByRole('button',{name:'Community',exact:true}).click()
 const card=page.locator('.community-feed').getByRole('button',{name:'Andy',exact:true})
 await expect(card).toBeVisible()
 await expect(page.locator('.community-feed')).not.toContainText('member-1ae4d9f1186844d5')
 await card.click()
 const modal=page.getByRole('dialog',{name:'Andy'})
 await modal.getByRole('button',{name:'Add Friend'}).click()
 await expect(modal.getByText('Request sent to Andy. In-app invitation sent. Recipient has disabled invitation emails.',{exact:true})).toBeVisible()
 await modal.getByRole('button',{name:'Cancel Request'}).click()
 await expect(modal.getByRole('button',{name:'Add Friend'})).toBeEnabled()
 await modal.getByRole('button',{name:'Close profile'}).click()
 setCommunityRelationship('incoming')
 await card.click()
 await modal.getByRole('button',{name:'Decline',exact:true}).click()
 await expect(modal.getByText('Friend request declined.',{exact:true})).toBeVisible()
 await modal.getByRole('button',{name:'Close profile'}).click()
 setCommunityRelationship('accepted')
 await card.click()
 await expect(modal.getByRole('button',{name:'Friends',exact:true})).toBeDisabled()
 await modal.getByRole('button',{name:'More member actions'}).click()
 await modal.getByRole('button',{name:'Remove Friend'}).click()
 await page.getByRole('alertdialog',{name:'Confirm action'}).getByRole('button',{name:'Confirm',exact:true}).click()
 await expect(modal.getByText('Friend removed.',{exact:true})).toBeVisible()
 await expect(modal.getByRole('button',{name:'Add Friend'})).toBeEnabled()
 await modal.getByRole('button',{name:'Close profile'}).click()
 expect(communityActions.filter(x=>x!=='status')).toEqual(['send','cancel','decline','remove'])
 await expect(page.getByText('Or find by email')).toHaveCount(0)
})

test('Whiteboard preserves manual draft across reload and another account never sees it',async({page})=>{
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 await studio.getByLabel('Workout name').fill('My manual workout')
 await studio.getByLabel('Workout format',{exact:true}).selectOption('AMRAP')
 await studio.getByLabel('Workout duration').fill('12')
 await studio.getByLabel('Workout instructions').fill('8 push ups')
 await page.reload()
 await expect(studio.getByLabel('Workout name')).toHaveValue('My manual workout')
 await expect(studio.getByLabel('Workout format',{exact:true})).toHaveValue('AMRAP')
 await expect(studio.getByLabel('Workout duration')).toHaveValue('12')
 await expect(studio.getByLabel('Workout instructions')).toHaveValue('8 push ups')
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
 await page.goto('/tests/fixtures/whiteboard-scan-race.html?owner=second')
 await expect(studio.getByLabel('Workout instructions')).toHaveValue('')
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 await expect(studio.getByLabel('Workout instructions')).toHaveValue('8 push ups')
 await studio.getByRole('button',{name:'Clear preview',exact:true}).click()
 await page.getByRole('alertdialog',{name:'Clear workout preview'}).getByRole('button',{name:'Clear preview',exact:true}).click()
 await expect(studio.getByLabel('Workout instructions')).toHaveValue('')
 await page.reload()
 await expect(studio.getByLabel('Workout instructions')).toHaveValue('')
})

test('Whiteboard cancel and retry never overwrite a preexisting manual preview or metadata',async({page})=>{
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const instructions=studio.getByLabel('Workout instructions')
 const photo=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=64;return c.toDataURL('image/png').split(',')[1]})
 const longName='camera_'+('1234567890'.repeat(8))+'.png'
 await studio.getByLabel('Take whiteboard photo').setInputFiles({name:longName,mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
 await expect(studio.getByLabel('Selected photo filename')).toContainText('…')
 await expect(studio.getByLabel('Selected photo filename').locator('span')).toHaveAttribute('title',longName)
 await studio.getByLabel('Workout name').fill('Keep title')
 await studio.getByLabel('Workout format',{exact:true}).selectOption('Other')
 await studio.getByLabel('Workout duration').fill('9')
 await instructions.fill('Manual movements')
 await studio.getByRole('button',{name:'Scan photo',exact:true}).click()
 await page.getByRole('alertdialog',{name:'Scan another photo'}).getByRole('button',{name:'Scan',exact:true}).click()
 await expect(studio.getByLabel('Photo text recognition')).toBeVisible()
 await studio.getByRole('button',{name:'Cancel scan'}).click()
 await expect(studio.getByRole('status')).toContainText('Scan cancelled')
 await page.getByRole('button',{name:'Resolve OCR'}).click()
 await expect(instructions).toHaveValue('Manual movements')
 await studio.getByRole('button',{name:'Enhanced scan',exact:true}).click()
 await page.getByRole('alertdialog',{name:'Scan another photo'}).getByRole('button',{name:'Scan',exact:true}).click()
 await expect(studio.getByRole('button',{name:'Cancel scan'})).toBeVisible()
 await page.getByRole('button',{name:'Resolve OCR'}).click()
 await expect(studio.getByRole('region',{name:'Separate scan transcription'})).toContainText('13 WALL BALLS')
 await expect(instructions).toHaveValue('Manual movements')
 await studio.getByRole('button',{name:'Use scan transcription'}).click()
 await page.getByRole('alertdialog',{name:'Use scan transcription'}).getByRole('button',{name:'Use transcription'}).click()
 await expect(instructions).toHaveValue(/13 WALL BALLS/)
 await expect(studio.getByLabel('Workout name')).toHaveValue('Keep title')
 await expect(studio.getByLabel('Workout format',{exact:true})).toHaveValue('Other')
 await expect(studio.getByLabel('Workout duration')).toHaveValue('9')
 await expect(studio.getByRole('button',{name:'Save privately'})).toBeDisabled()
})

test('Admin Back matches detail controls without overlapping header utilities or activating deletion',async({page})=>{
 const requests=[]
 page.on('request',request=>{if(/\/rest\/v1\/(?:rpc\/[^/?]*deletion[^/?]*|account_deletion_requests)(?:[/?]|$)/i.test(request.url()))requests.push(request.url())})
 await signedIn(page,{withAdmin:true,withBatchH:true})
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Administration/}).click()
 const header=page.locator('.header-admin')
 const back=header.getByRole('button',{name:'← Back',exact:true})
 await expect(header.getByRole('heading',{name:'Admin',exact:true})).toBeVisible()
 await expect(back).toBeEnabled()
 await expect(page.getByRole('button',{name:'Load deletion requests'})).toBeDisabled()
 for(const width of [320,390,1200]){
  await page.setViewportSize({width,height:844})
  const geometry=await header.evaluate(el=>{
   const bounds=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}}
   return {header:bounds(el),brand:bounds(el.querySelector('.brand-lockup')),actions:bounds(el.querySelector('.ws-header-actions')),back:bounds(el.querySelector('.app-history-back')),title:bounds(el.querySelector('h1')),viewport:innerWidth}
  })
  expect(geometry.back.height).toBeGreaterThanOrEqual(44)
  expect(geometry.back.top).toBeGreaterThanOrEqual(geometry.actions.bottom-1)
  expect(geometry.brand.right).toBeLessThanOrEqual(geometry.actions.left+1)
  expect(geometry.back.right).toBeLessThanOrEqual(geometry.title.left)
  expect(Math.abs((geometry.back.top+geometry.back.bottom)/2-(geometry.title.top+geometry.title.bottom)/2)).toBeLessThanOrEqual(2)
  expect(geometry.actions.right).toBeLessThanOrEqual(geometry.viewport+1)
  expect(geometry.back.left).toBeGreaterThanOrEqual(geometry.header.left)
 }
 await page.route(/\/rest\/v1\/rpc\/workset_admin_block_status$/,async route=>route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:JSON.stringify({outgoing:2,incoming:1})}))
 await page.locator('.admin-user-row').first().click()
 await expect(page.getByRole('region',{name:'Read-only block status'})).toContainText('Blocked users: 2')
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThanOrEqual(5)
 await expect(page.getByRole('button',{name:'Request user deletion'})).toBeDisabled()
 await back.click()
 await expect(page.getByRole('button',{name:'Load deletion requests'})).toBeDisabled()
 await back.click()
 await expect(page.locator('.app-header h1')).toHaveText('Me')
 expect(requests).toEqual([])
})

test('Community refresh does not wait on personal history, coalesces focus, and distinguishes offline and empty states',async({page,context})=>{
 await signedIn(page,{withCommunity:true,communityDelay:650})
 await page.getByRole('button',{name:'Together',exact:true}).click()
 let historyReads=0,feedReads=0,empty=false,fail=false
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
 await page.route(url=>url.pathname.endsWith('/rest/v1/body_measurements')||url.pathname.endsWith('/rest/v1/one_rep_max_history'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  historyReads++
  await route.fulfill({status:503,headers,contentType:'application/json',body:'{"message":"Personal history unavailable"}'})
 })
 await page.route(url=>url.pathname.endsWith('/rest/v1/community_activity'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  feedReads++
  await new Promise(resolve=>setTimeout(resolve,900))
  await route.fulfill({status:fail?503:200,headers,contentType:'application/json',body:fail?'{"message":"Feed unavailable"}':JSON.stringify(empty?[]:[{id:'community-test-post',user_id:'00000000-0000-4000-8000-000000000302',display_name:'Member',title:'Bench day',created_at:new Date().toISOString(),summary:{volume:100}}])})
 })
 await page.getByRole('button',{name:'Community',exact:true}).click()
 const feed=page.locator('.community-feed')
 await expect(feed).toHaveAttribute('aria-busy','true')
 await expect(feed).not.toContainText('No community workouts yet')
 await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('pageshow'))})
 await expect(feed.getByText('Bench day')).toBeVisible()
 expect(historyReads).toBe(0)
 expect(feedReads).toBe(1)
 await context.setOffline(true)
 await page.evaluate(()=>window.dispatchEvent(new Event('offline')))
 await expect(feed).toContainText('Reconnect to view current community posts')
 await expect(feed.getByText('Bench day')).toHaveCount(0)
 await expect(feed).not.toContainText('No community workouts yet')
 fail=true
 await context.setOffline(false)
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(page.getByText('Community could not be loaded.',{exact:false})).toBeVisible({timeout:15000})
 await expect(feed).not.toContainText('No community workouts yet')
 fail=false;empty=true
 await page.getByRole('button',{name:'Retry feed',exact:true}).click()
 await expect(feed).toContainText('No community workouts yet')
 empty=false
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect(feed.getByText('Bench day')).toBeVisible()
})

test('Explicit account switch signs out locally, shows slow sign-in feedback and restores only the new web session',async({page})=>{
 test.setTimeout(55000)
 await signedIn(page,{withAdmin:true,seedAuthOnce:true})
 const ownerB='00000000-0000-4000-8000-000000000093'
 const identityB={id:ownerB,aud:'authenticated',role:'authenticated',email:'second@example.test',email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false,user_metadata:{},app_metadata:{}}
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
 const json=(route,data,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)})
 let logoutScope=null,attempts=0,second=false
 await page.route(url=>url.pathname==='/auth/v1/logout',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  logoutScope=new URL(route.request().url()).searchParams.get('scope')
  return route.fulfill({status:204,headers})
 })
 await page.route(url=>url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  attempts++
  if(attempts===1)return json(route,{code:'invalid_credentials',message:'Invalid login credentials'},400)
  await new Promise(resolve=>setTimeout(resolve,6000))
  second=true
  return json(route,{access_token:'e2e.mock.second',refresh_token:'e2e-second-refresh',expires_in:86400,token_type:'bearer',user:identityB})
 })
 await page.route(url=>url.pathname==='/auth/v1/user',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(!second)return route.fallback()
  return json(route,identityB)
 })
 await page.route(url=>url.pathname.endsWith('/rest/v1/profiles')||url.pathname.endsWith('/rpc/is_workout_admin'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(!second)return route.fallback()
  if(route.request().url().includes('/rpc/'))return json(route,false)
  const row={id:ownerB,display_name:'Second Athlete',active_program:'andy-hybrid-12',current_week:1,community_opt_in:false,community_share_bodyweight:false}
  return json(route,(route.request().headers()['accept']||'').includes('application/vnd.pgrst.object+json')?row:[row])
 })
 const readOwner=()=>page.evaluate(()=>{
  const key=['4174','4175'].includes(location.port)?'sb-127-auth-token':'sb-example-auth-token'
  return JSON.parse(localStorage.getItem(key)||'null')?.user?.id||null
 })
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Test Athlete',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Sign out',exact:true}).click()
 await page.getByRole('alertdialog',{name:'Sign out?'}).getByRole('button',{name:'Sign out',exact:true}).click()
 const form=page.getByRole('form',{name:'Sign in form'})
 await expect(form).toBeVisible()
 expect(logoutScope).toBe('local')
 expect(await readOwner()).toBeNull()
 await form.getByLabel('Email').fill('second@example.test')
 await form.getByLabel('Password',{exact:true}).fill('synthetic-test-password')
 await form.getByRole('button',{name:'Sign in',exact:true}).click()
 await expect(page.getByText('Invalid login credentials',{exact:false})).toBeVisible()
 await form.getByRole('button',{name:'Sign in',exact:true}).click()
 await expect(form.getByRole('button',{name:'Signing in…'})).toBeDisabled()
 await expect(page.getByText('This is taking longer than expected.',{exact:false})).toBeVisible({timeout:7000})
 await expect(page.locator('.app-header')).toBeVisible({timeout:15000})
 expect(await readOwner()).toBe(ownerB)
 expect(attempts).toBe(2)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Second Athlete',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:/Administration/})).toHaveCount(0)
 await page.reload()
 await expect(page.locator('.app-header')).toBeVisible({timeout:15000})
 expect(await readOwner()).toBe(ownerB)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Second Athlete',exact:true})).toBeVisible()
 await expect(form).toHaveCount(0)
})

test('Admin access is independent of workout cache recovery and reverified after going offline',async({page,context})=>{
 test.setTimeout(55000)
 await signedIn(page,{withAdmin:true,withBatchH:true,seedAuthOnce:true,withStrengthSession:true})
 await expect(page.locator('.app-header h1')).toHaveText('Today')
 const cacheKey='workset-offline-state-v1:'+userId+':app-core'
 await expect.poll(()=>page.evaluate(k=>Boolean(JSON.parse(localStorage.getItem(k)||'null')?.value?.completedTrainingSessions?.length),cacheKey)).toBe(true)
 let permission='error',checks=0
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
 await page.route(url=>url.pathname.endsWith('/rpc/is_workout_admin'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  checks++
  await route.fulfill({status:permission==='error'?503:200,headers,contentType:'application/json',body:permission==='error'?'{"message":"Permission service unavailable"}':JSON.stringify(permission==='yes')})
 })
 await page.route(url=>url.pathname.endsWith('/rest/v1/planned_workouts'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(route.request().method()!=='GET')return route.fallback()
  await route.fulfill({status:503,headers,contentType:'application/json',body:'{"message":"Workout service unavailable"}'})
 })
 await page.reload()
 await expect(page.locator('.app-header h1')).toHaveText('Today')
 await page.getByRole('button',{name:'Me',exact:true}).click()
 const admin=page.getByRole('button',{name:/Administration/})
 const retry=page.getByRole('button',{name:'Retry permission check'})
 await expect(retry).toBeVisible({timeout:15000})
 await expect(admin).toHaveCount(0)
 permission='yes'
 await retry.click()
 await expect(admin).toBeVisible()
 await admin.click()
 await expect(page.getByRole('heading',{name:'Admin',exact:true})).toBeVisible()
 await context.setOffline(true)
 await expect(page.getByText('Reconnect to verify access.',{exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Load deletion requests'})).toHaveCount(0)
 await page.getByRole('button',{name:'Back to Me',exact:true}).click()
 await expect(admin).toHaveCount(0)
 const count=checks
 await context.setOffline(false)
 await expect(admin).toBeVisible({timeout:15000})
 expect(checks).toBeGreaterThan(count)
 await admin.click()
 await expect(page.getByRole('button',{name:'Load deletion requests'})).toBeDisabled()
 permission='no'
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect(page.getByText('This account does not have access to Administration.',{exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Load deletion requests'})).toHaveCount(0)
 await page.getByRole('button',{name:'Back to Me',exact:true}).click()
 await expect(admin).toHaveCount(0)
})

test('Current social display names replace snapshots across posts, member modal, Friends and notifications',async({page})=>{
 test.setTimeout(55000)
 await signedIn(page,{withCommunity:true})
 const peer='00000000-0000-4000-8000-000000000302',friendship='00000000-0000-4000-8000-000000000771'
 let peerName='Current Athlete',ownName='Test Athlete',calls=0
 const posts=[{id:'community-test-post',user_id:peer,display_name:'Historic Athlete',title:'Bench day',created_at:new Date().toISOString(),summary:{volume:100}},{id:'self-post',user_id:userId,display_name:'Old self name',title:'My completed walk',created_at:new Date().toISOString(),summary:{volume:100}}]
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
 const json=(route,data)=>route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(data)})
 const answer=(route,data)=>route.request().method()==='OPTIONS'?route.fulfill({status:204,headers}):json(route,data)
 const member=(post)=>({post_id:post.id,user_id:post.user_id,display_name:post.user_id===peer?peerName:ownName,username:post.user_id===peer?'community-teammate':'my-handle',status:post.user_id===peer?'accepted':'self'})
 await page.route(url=>url.pathname.endsWith('/rest/v1/profiles'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(route.request().method()==='PATCH'){expect(new URL(route.request().url()).searchParams.get('id')).toBe('eq.'+userId);ownName=route.request().postDataJSON().display_name;expect(route.request().postDataJSON()).not.toHaveProperty('username')}
  const row={id:userId,display_name:ownName,active_program:'andy-hybrid-12',current_week:1,community_opt_in:true,community_share_bodyweight:false}
  return json(route,(route.request().headers()['accept']||'').includes('application/vnd.pgrst.object+json')?row:[row])
 })
 await page.route(url=>url.pathname.endsWith('/rest/v1/community_activity'),route=>answer(route,posts))
 await page.route(url=>url.pathname.endsWith('/rpc/workset_community_members'),route=>answer(route,posts.map(member)))
 await page.route(url=>url.pathname.endsWith('/rpc/workset_community_friend'),route=>answer(route,member(posts[0])))
 await page.route(url=>url.pathname.endsWith('/rest/v1/workset_friendships'),route=>answer(route,[{id:friendship,requester_user_id:userId,addressee_user_id:peer,status:'accepted',addressee_display_name:'Historic Athlete',created_at:new Date().toISOString()}]))
 await page.route(url=>url.pathname.endsWith('/rpc/workset_friend_identities'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  expect(route.request().postDataJSON()).toEqual({p_friendships:[friendship]});calls++
  return json(route,[{friendship_id:friendship,user_id:peer,display_name:peerName,username:'community-teammate'}])
 })
 await page.route(url=>url.pathname.endsWith('/rest/v1/workset_notifications'),route=>answer(route,[{id:'00000000-0000-4000-8000-000000000099',kind:'friend_accepted',actor_user_id:peer,title:'Friend request accepted',body:'Historic Athlete accepted your friend request.',related_id:friendship,read_at:null,created_at:new Date().toISOString(),resolved_at:null}]))
 await page.reload()
 await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:'Edit name'}).click()
 await page.getByRole('textbox',{name:'Display name'}).fill('Renamed Self')
 await page.getByRole('button',{name:'Save name'}).click()
 await expect(page.getByText('Display name saved.')).toBeVisible()
 await page.getByRole('button',{name:'Together',exact:true}).click()
 await expect(page.locator('.friend-chips')).toContainText('Current Athlete')
 await expect(page.locator('.friend-chips')).toContainText('@community-teammate')
 await page.getByRole('button',{name:'Community',exact:true}).click()
 const feed=page.locator('.community-feed')
 await expect(feed.getByRole('button',{name:'Current Athlete',exact:true})).toBeVisible()
 await expect(feed).toContainText('@community-teammate')
 await expect(feed).toContainText('Renamed Self')
 await expect(feed).not.toContainText('Historic Athlete')
 await expect(feed).not.toContainText('Old self name')
 await feed.getByRole('button',{name:'Current Athlete',exact:true}).click()
 const modal=page.getByRole('dialog',{name:'Current Athlete'})
 await expect(modal.getByText('@community-teammate',{exact:true})).toBeVisible()
 await expect(modal.getByRole('button',{name:'Friends',exact:true})).toBeDisabled()
 await modal.getByRole('button',{name:'Close profile'}).click()
 peerName='Renamed Athlete'
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect(feed.getByRole('button',{name:'Renamed Athlete',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Friends & Live',exact:true}).click()
 await expect(page.locator('.friend-chips')).toContainText('Renamed Athlete')
 expect(calls).toBeGreaterThan(0)
 const bell=page.getByRole('button',{name:/1 unread WorkSet notifications/})
 await expect(bell).toBeVisible()
 await bell.click()
 await expect(page.getByRole('region',{name:'Recent notifications'})).toContainText('Renamed Athlete accepted your friend request.')
 expect(posts[0].display_name).toBe('Historic Athlete')
 expect(posts[1].display_name).toBe('Old self name')
})

test('Startup and reconnect keep the known program through failed reads and accept only a confirmed empty program list',async({page})=>{
 test.setTimeout(55000)
 await signedIn(page,{withTrackedPreview:true,withStrengthSession:true,seedAuthOnce:true})
 const hero=page.getByRole('region',{name:'Next Day Program'})
 await expect(hero).toBeVisible()
 const initialName=await hero.locator('h3').innerText()
 const key='workset-offline-state-v1:'+userId+':app-core'
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.value?.trackedProgramsInfo?.length||0,key)).toBeGreaterThan(0)
 let mode='fail',reads=0
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
 await page.route(url=>url.pathname.endsWith('/rest/v1/user_program_tracking'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(route.request().method()!=='GET')return route.fallback()
  reads++
  if(mode==='ok')return route.fallback()
  return route.fulfill({status:mode==='fail'?503:200,headers,contentType:'application/json',body:mode==='fail'?'{"message":"Tracking temporarily unavailable"}':'[]'})
 })
 await page.reload()
 await expect(hero).toContainText(initialName)
 await expect(page.getByRole('button',{name:/Free workout/})).toBeEnabled({timeout:15000})
 await page.evaluate(()=>{
  window.__falseProgramCount=0
  const watch=()=>{if(document.querySelector('.today-choice-program-discovery')?.textContent?.includes('Choose a program'))window.__falseProgramCount++}
  const observer=new MutationObserver(watch);observer.observe(document.body,{childList:true,subtree:true,characterData:true})
  window.__programObserver=observer
 })
 const before=reads
 await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('pageshow'));window.dispatchEvent(new Event('online'))})
 await expect.poll(()=>reads).toBeGreaterThan(before)
 await expect(hero).toContainText(initialName)
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.value?.trackedProgramsInfo?.length||0,key)).toBeGreaterThan(0)
 // The shell starts from the same-owner program snapshot even on offline cold launch.
 await page.addInitScript(()=>{window.__worksetTestOffline=true;Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>!window.__worksetTestOffline})})
 await page.reload()
 await expect(hero).toContainText(initialName)
 await expect(page.getByRole('button',{name:/Free workout/})).toBeEnabled({timeout:5000})
 await expect(page.getByText('Choose a program',{exact:true})).toHaveCount(0)
 await page.evaluate(()=>{
  window.__falseProgramCount=0
  const observer=new MutationObserver(()=>{if(document.querySelector('.today-choice-program-discovery')?.textContent?.includes('Choose a program'))window.__falseProgramCount++})
  observer.observe(document.body,{childList:true,subtree:true,characterData:true});window.__programObserver=observer
  window.__worksetTestOffline=false;window.dispatchEvent(new Event('online'))
 })
 await expect(hero).toContainText(initialName)
 mode='ok'
 const next=reads
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect.poll(()=>reads).toBeGreaterThan(next)
 await expect(hero).toContainText(initialName)
 expect(await page.evaluate(()=>window.__falseProgramCount)).toBe(0)
 await page.evaluate(()=>window.__programObserver.disconnect())
 // A real server-confirmed empty list is not a connection failure.
 mode='empty'
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect(page.getByText('Choose a program',{exact:true})).toBeVisible({timeout:15000})
})

test('Foreground refresh does not replace a mounted workout runner on a failed or delayed read',async({page})=>{
 await signedIn(page,{withStartedStrength:true})
 const panel=page.locator('.current-set-panel').first()
 await expect(panel.getByRole('heading',{name:'Set 3 of 4'})).toBeVisible()
 const count=await page.locator('.current-set-panel').count()
 const weight=panel.locator('.current-set-weight input').first()
 let planReads=0,revisionReads=0,trackingReads=0,release
 const held=new Promise(resolve=>release=resolve)
 await page.route(url=>url.pathname.endsWith('/rest/v1/planned_workouts'),async route=>{
  if(route.request().method()==='GET'){
   const params=new URL(route.request().url()).searchParams
   // The edited set's optimistic-concurrency autosave must still read the
   // exact owned row. Only list/schedule reads can replace the Today plan.
   if(params.get('id')==='eq.00000000-0000-4000-8000-000000000099'&&params.get('user_id')==='eq.'+userId)revisionReads++
   else planReads++
  }
  await route.fallback()
 })
 await page.route(url=>url.pathname.endsWith('/rest/v1/user_program_tracking'),async route=>{
  if(route.request().method()!=='GET')return route.fallback()
  trackingReads++;await held
  await route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:'{"message":"Connection interrupted"}'}).catch(()=>{})
 })
 try{
  await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('pageshow'))})
  await expect.poll(()=>trackingReads).toBeGreaterThan(0)
  await weight.fill('115')
  await expect(weight).toHaveValue('115')
  await expect(panel.getByRole('heading',{name:'Set 3 of 4'})).toBeVisible()
 }finally{release()}
 // Verify the required autosave revision read still occurs, but the failed
 // foreground response never requests a replacement workout list.
 await expect.poll(()=>revisionReads).toBeGreaterThan(0)
 await page.waitForTimeout(1200)
 expect(planReads).toBe(0)
 await expect(weight).toHaveValue('115')
 await expect(panel.getByRole('heading',{name:'Set 3 of 4'})).toBeVisible()
 await expect(page.locator('.current-set-panel')).toHaveCount(count)
 await expect(page.getByRole('region',{name:'Saved Today preview'})).toHaveCount(0)
})

test('Automatic two-minute rest floats above navigation, dismisses without stopping and returns on the next set',async({page})=>{
 await signedIn(page,{withStartedStrength:true,withTwoMinuteRest:true})
 const panel=page.locator('.current-set-panel').first()
 // Use an explicit programmed two-minute rest on the owned workout fixture.
 await expect(panel.getByRole('heading',{name:'Set 3 of 4'})).toBeVisible()
 const timer=page.locator('.training-timer-panel')
 const float=page.getByRole('region',{name:'Automatic rest timer'})
 await expect(float).toHaveCount(0)
 await panel.getByRole('button',{name:'Complete Set 3'}).click()
 await expect(float).toBeVisible()
 await expect(timer).not.toHaveAttribute('open','')
 const clock=float.getByRole('timer')
 await expect(clock).toHaveText(/^(02:00|01:59|01:58)$/)
 // Verify both views reflect the same clock within a single evaluation.
 expect(await page.evaluate(()=>document.querySelector('.automatic-rest-time').textContent===document.querySelector('.header-timer-live strong').textContent)).toBe(true)
 const first=await float.boundingBox()
 expect(first.width).toBeGreaterThanOrEqual(130)
 expect(first.width).toBeLessThanOrEqual(160)
 expect(await float.evaluate(el=>getComputedStyle(el).position)).toBe('fixed')
 if(page.viewportSize().width<=700){
  const nav=await page.getByRole('navigation',{name:'Workset mobile navigation'}).boundingBox()
  expect(first.y+first.height).toBeLessThanOrEqual(nav.y-4)
 }
 await page.evaluate(()=>window.scrollBy(0,300))
 const after=await float.boundingBox()
 expect(Math.abs(after.x-first.x)).toBeLessThan(1)
 expect(Math.abs(after.y-first.y)).toBeLessThan(1)
 await float.getByRole('button',{name:'Dismiss floating rest timer'}).click()
 await expect(float).toHaveCount(0)
 await expect(timer.locator('.header-timer-live')).toBeVisible()
 await panel.getByRole('button',{name:'Complete Set 4'}).click()
 await expect(float).toBeVisible()
 await expect(timer.locator('.header-timer-live')).toBeVisible()
 await page.getByRole('button',{name:'FINISH WORKOUT',exact:true}).click()
 await expect(float).toHaveCount(0)
 await expect(timer.locator('.header-timer-live')).toHaveCount(0)
})
test('Automatic rest completion stays visible; zero rest and other timer modes never start a floating countdown',async({page})=>{
 await signedIn(page)
 const timer=page.locator('.training-timer-panel'),float=page.getByRole('region',{name:'Automatic rest timer'})
 // signedIn installs routes and navigates, but does not wait for the live
 // account screen. Wait for the real Today controls, then interact with
 // the mounted header timer before dispatching synthetic timer events.
 await expect(page.getByRole('button',{name:/Free workout/})).toBeEnabled()
 await expect(timer).toBeVisible()
 await timer.locator('summary').click()
 await expect(timer).toHaveAttribute('open','')
 await timer.locator('summary').click()
 await expect(timer).not.toHaveAttribute('open','')
 const rest=seconds=>page.evaluate(seconds=>window.dispatchEvent(new CustomEvent('workoutboard:rest-timer',{detail:{seconds}})),seconds)
 await rest(0);await expect(float).toHaveCount(0)
 await rest(1);await expect(float).toBeVisible()
 await expect(float.getByText('Rest complete',{exact:true})).toBeVisible({timeout:5000})
 await expect(float.getByRole('timer')).toHaveText('00:00')
 await float.getByRole('button',{name:'Dismiss floating rest timer'}).click()
 await expect(float).toHaveCount(0)
 await rest(120);await expect(float).toBeVisible()
 await expect(float.getByRole('timer')).toHaveText(/^(02:00|01:59|01:58)$/)
 await page.evaluate(()=>window.dispatchEvent(new Event('workoutboard:stop-rest-timer')))
 await expect(float).toHaveCount(0)
 await timer.locator('summary').click()
 await timer.getByRole('button',{name:'AMRAP',exact:true}).click()
 await timer.getByRole('button',{name:'Start',exact:true}).click()
 await expect(timer.locator('.header-timer-live')).toContainText('AMRAP')
 await rest(120);await expect(float).toHaveCount(0)
 await expect(timer.locator('.header-timer-live')).toContainText('AMRAP')
})

test('Active Rest doubles the header width and remains readable without covering other header controls',async({page})=>{
 await signedIn(page)
 const timer=page.locator('.training-timer-panel'),summary=timer.locator('summary')
 const float=page.getByRole('region',{name:'Automatic rest timer'})
 for(const width of [320,390,1200]){
  await page.setViewportSize({width,height:844})
  await page.evaluate(()=>window.dispatchEvent(new Event('workoutboard:stop-rest-timer')))
  await expect(timer).not.toHaveClass(/header-rest-active/)
  const idle=await summary.boundingBox()
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('workoutboard:rest-timer',{detail:{seconds:120}})))
  await expect(float).toBeVisible()
  await expect(timer).toHaveClass(/header-rest-active/)
  const active=await summary.boundingBox()
  expect(Math.abs(active.width-idle.width*2)).toBeLessThanOrEqual(1)
  expect(Math.abs(active.height-idle.height)).toBeLessThanOrEqual(1)
  const font=await timer.locator('.header-timer-live strong').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))
  expect(font).toBeGreaterThanOrEqual(16)
  const geometry=await page.locator('.app-header').evaluate(header=>{
   const brand=header.querySelector('.brand-lockup'),actions=header.querySelector('.ws-header-actions')
   const b=brand.getBoundingClientRect(),a=actions.getBoundingClientRect()
   const controls=[...actions.querySelectorAll(':scope > button,:scope > .header-training-timer > summary,.ws-bell')].filter(el=>el.getClientRects().length)
   return {brandRight:b.right,actionsLeft:a.left,actionsRight:a.right,viewport:innerWidth,controlsReachable:controls.every(el=>{
    const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
   })}
  })
  expect(geometry.brandRight).toBeLessThanOrEqual(geometry.actionsLeft+1)
  expect(geometry.actionsRight).toBeLessThanOrEqual(geometry.viewport)
  expect(geometry.controlsReachable).toBe(true)
  await float.getByRole('button',{name:'Dismiss floating rest timer'}).click()
  await expect(timer).toHaveClass(/header-rest-active/)
  await expect(float).toHaveCount(0)
  await page.evaluate(()=>window.dispatchEvent(new Event('workoutboard:stop-rest-timer')))
  await expect(timer).not.toHaveClass(/header-rest-active/)
  expect(Math.abs((await summary.boundingBox()).width-idle.width)).toBeLessThanOrEqual(1)
 }
})


test('Whiteboard dark inputs and local photo comparison preserve the editable draft',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const instructions=studio.getByRole('textbox',{name:'Workout instructions'})
 await instructions.fill('12 squats\n8 push ups')
 const photo=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=480;return c.toDataURL('image/png').split(',')[1]})
 await studio.getByLabel('Choose whiteboard photo').setInputFiles({name:'local-board.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
 await expect(instructions).toHaveCSS('background-color','rgb(11, 22, 40)')
 await expect(instructions).toHaveCSS('color','rgb(241, 245, 249)')
 await expect(instructions).toHaveCSS('font-size','16px')
 await studio.getByRole('button',{name:'Enlarge whiteboard photo'}).click()
 const dialog=page.getByRole('dialog',{name:'Compare whiteboard photo'})
 await expect(dialog).toBeVisible()
 await expect(dialog.getByRole('img',{name:'Enlarged whiteboard photo'})).toHaveAttribute('src',/^blob:/)
 await expect(dialog.getByRole('region',{name:'Current workout instructions'})).toContainText('12 squats')
 await dialog.getByRole('button',{name:'Close photo'}).click()
 await expect(dialog).toHaveCount(0)
 await expect(instructions).toHaveValue('12 squats\n8 push ups')
 await studio.getByRole('button',{name:'Compare photo',exact:true}).click()
 await page.keyboard.press('Escape')
 await expect(dialog).toHaveCount(0)
 await instructions.focus()
 await page.setViewportSize({width:390,height:420})
 await expect(page.locator('html')).toHaveClass(/workset-wod-keyboard/)
 await expect(instructions).toHaveValue('12 squats\n8 push ups')
 await instructions.fill('12 squats\n8 push ups\n6 rows')
 await page.setViewportSize({width:390,height:844})
 await expect(page.locator('html')).not.toHaveClass(/workset-wod-keyboard/)
 await expect(instructions).toHaveValue('12 squats\n8 push ups\n6 rows')
})

test('Saved 1RM shows durable pending status offline and clears after reconnect',async({page,context})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.locator('.me-main-menu').getByRole('button',{name:/Training & Goals/}).click()
 const strength=page.locator('[data-me-section="strength"]')
 await strength.locator('.me-section-toggle').click()
 await context.setOffline(true)
 const bench=strength.locator('.me-max-field').filter({has:page.getByText('Bench',{exact:true})})
 await bench.locator('input').fill('197.33')
 await bench.getByRole('button',{name:'Save'}).click()
 await expect(strength.getByText('1RM and training max changes saved on this device. Pending synchronization.')).toBeVisible()
 await strength.locator('.me-section-toggle').click()
 await strength.locator('.me-section-toggle').click()
 await expect(strength.locator('#me-max-Bench')).toHaveValue('197.33')
 await expect(strength.getByText('1RM and training max changes saved on this device. Pending synchronization.')).toBeVisible()
 await context.setOffline(false)
 await expect(strength.getByText('1RM and training max changes saved on this device. Pending synchronization.')).toHaveCount(0,{timeout:20000})
 await expect(strength.locator('#me-max-Bench')).toHaveValue('197.33')
})


test('Whiteboard scan reveals progress and passes only selected region; fragmented text remains a separate suggestion',async({page})=>{
 await page.setViewportSize({width:390,height:500})
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const photo=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=480;return c.toDataURL('image/png').split(',')[1]})
 await studio.getByLabel('Choose whiteboard photo').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
 await studio.getByText('Choose scan region (optional)',{exact:true}).click()
 const trim=studio.getByLabel('Trim left',{exact:true})
 await trim.fill('40')
 await studio.getByRole('button',{name:'Scan photo',exact:true}).click()
 await expect(page.getByLabel('Scan region sent')).toContainText('"left":40')
 const bar=studio.getByRole('progressbar',{name:'Photo text recognition'})
 await expect(bar).toBeInViewport()
 await page.getByRole('button',{name:'Fragmented OCR'}).click()
 await expect(studio.getByRole('status')).toContainText('Reading is unreliable')
 await expect(studio.getByRole('region',{name:'Separate scan transcription'})).toBeVisible()
 await expect(studio.getByRole('textbox',{name:'Workout instructions'})).toHaveValue('')
 await expect(studio.getByRole('button',{name:'Start reviewed workout'})).toBeDisabled()
})


test('Sync Review opens the single conflict directly and keeps account with a preserved device copy',async({page})=>{
 await signedIn(page)
 const id='00000000-0000-4000-8000-000000000888',older='2026-12-25T15:19:51Z',newer='2026-12-25T15:20:03Z'
 const remote={id,user_id:userId,title:'Sync test Squat Day',status:'planned',scheduled_date:'2026-12-25',updated_at:newer,workout:{exercises:[]}}
 let writes=0
 await page.route(/\/rest\/v1\/planned_workouts(?:\?|$)/,async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.searchParams.get('id')!=='eq.'+id){await route.fallback();return}
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
  if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers});return}
  if(req.method()!=='GET')writes++
  await route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify((req.headers()['accept']||'').includes('application/vnd.pgrst.object+json')?remote:[remote])})
 })
 await page.evaluate(async({remote,older,userId})=>{
  const {queueUpsert}=await import('/src/offline.js')
  await queueUpsert({userId,table:'planned_workouts',dedupeKey:'planned:'+remote.id,needsReview:true,baseRevision:{kind:'update',updatedAt:older},payload:{...remote,updated_at:older,status:'skipped'}})
  window.dispatchEvent(new Event('workset:retry-offline-sync'))
 },{remote,older,userId})
 const banner=page.locator('.offline-status-toast')
 await expect(banner).toContainText('Review required')
 await expect(banner.getByRole('button',{name:'Retry syncing saved WorkSet changes'})).toHaveCount(0)
 await banner.getByRole('button',{name:'Review saved changes'}).click()
 const dialog=page.getByRole('dialog',{name:'Resolve sync changes'})
 await expect(dialog).toBeVisible()
 await expect(dialog.getByText('Device version',{exact:true})).toBeVisible()
 await expect(dialog.getByText('Account version',{exact:true})).toBeVisible()
 await expect(dialog).toContainText('skipped')
 await expect(dialog).toContainText('planned')
 await dialog.getByRole('button',{name:'Keep account and save device copy'}).click()
 await expect(dialog).toHaveCount(0)
 await expect(banner).toHaveCount(0)
 await expect.poll(()=>page.evaluate(async({userId,id})=>{
  const {readWorkoutRecoveryCopies,getPendingOfflineCount}=await import('/src/offline.js')
  return {pending:getPendingOfflineCount(userId),saved:readWorkoutRecoveryCopies(userId).some(copy=>copy.local.id===id&&copy.local.status==='skipped')}
 },{userId,id})).toEqual({pending:0,saved:true})
 expect(writes).toBe(0)
 await expect(page.getByRole('heading',{name:'Settings & Account'})).toHaveCount(0)
})

test('P3.4–P3.6 member posting status, appeal and accurate privacy policy',async({page})=>{
 await signedIn(page)
 let calls=0
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
 await page.route(/\/rest\/v1\/rpc\/workset_posting_status$/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  expect(route.request().postDataJSON()).toEqual({p_report:null});calls++
  return route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify({restricted:true,expires_at:'2027-01-15T00:00:00Z'})})
 })
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-support"]').click()
 const section=page.locator('[data-me-section="community"]')
 await section.locator('.me-section-toggle').click()
 await page.getByRole('button',{name:'Check posting status'}).click()
 await expect(page.getByText(/Posting restricted until/)).toBeVisible()
 expect(calls).toBe(1)
 await expect(page.getByRole('link',{name:'Appeal a moderation decision'})).toHaveAttribute('href',/mailto:a\.aalbertsberg@gmail\.com/)
 await page.goto('/privacy/index.html')
 await expect(page.getByText(/when account deletion is available, verified members can choose a 30-day recovery period/)).toBeVisible()
 await expect(page.getByText(/your email is unconfirmed, or you cannot verify ownership, contact support/)).toBeVisible()
 await expect(page.getByText(/Guest permanent deletion has no recovery period/)).toBeVisible()
 await expect(page.getByText(/Individual FatSecret nutrition records/)).toBeVisible()
 await page.goto('/support/index.html')
 await expect(page.getByRole('heading',{name:'Community safety and appeals'})).toBeVisible()
})
test('P3.4–P3.6 reviewed member report supports explicit restriction without account removal',async({page})=>{
 await signedIn(page,{withAdmin:true})
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info','Access-Control-Expose-Headers':'Content-Range'}
 let calls=[]
 const row={id:'reviewed-member-report',reported_user_id:'synthetic-member',content_kind:'user',reason:'harassment',evidence:'',created_at:'2026-12-20T12:00:00Z',status:'reviewed',resolved_at:'2026-12-20T13:00:00Z'}
 await page.route(/\/rest\/v1\/workset_content_reports\?/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  const status=new URL(route.request().url()).searchParams.get('status')
  const data=status==='eq.reviewed'?[row]:[]
  return route.fulfill({status:200,contentType:'application/json',headers:{...headers,'Content-Range':data.length?'0-0/1':'*/0'},body:JSON.stringify(data)})
 })
 await page.route(/\/rest\/v1\/rpc\/workset_(restrict_reported_member|posting_status)$/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
  const args=route.request().postDataJSON();calls.push(args);expect(args.p_report).toBe(row.id)
  if(route.request().url().endsWith('workset_posting_status'))return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({restricted:false,expires_at:null})})
  expect(args.p_expected_user).toBe(userId);expect(args.p_days).toBe(7)
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify('2027-01-15T00:00:00Z')})
 })
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Administration/}).click()
 const queue=page.getByRole('region',{name:'Community moderation reports'})
 await queue.getByLabel('Report status').selectOption('reviewed')
 const article=queue.locator('article')
 await expect(article.getByText('Account-level report; no content attached.')).toBeVisible()
 await expect(article.getByRole('button',{name:'Remove reported content'})).toHaveCount(0)
 await article.getByRole('button',{name:'Check current restriction'}).click()
 await expect(queue.getByRole('status')).toContainText('No active posting restriction.')
 await article.getByRole('button',{name:'Restrict posting for 7 days'}).click()
 await page.getByRole('alertdialog',{name:'Confirm moderation decision'}).getByRole('button',{name:'Confirm',exact:true}).click()
 await expect(queue.getByRole('status')).toContainText('Posting restricted until')
 expect(calls).toHaveLength(2)
})

test('Finishing an untracked strength workout can skip Community once and Today exits summary',async({page})=>{
 const {workoutWrites,communityWrites}=await signedIn(page,{withStartedStrength:true,withCommunity:true,initialCommunityOptIn:true})
 let posts=0
 await page.route(url=>url.pathname.endsWith('/rest/v1/community_activity'),async route=>{
  if(route.request().method()!=='POST')return route.fallback()
  posts++
  return route.fulfill({status:201,headers:{'Access-Control-Allow-Origin':'*'},body:'[]'})
 })
 const choice=page.getByRole('checkbox',{name:/Post to Community/})
 await expect(choice).toBeChecked()
 await choice.uncheck()
 await expect(choice).not.toBeChecked()
 await page.getByRole('button',{name:'FINISH WORKOUT',exact:true}).click()
 const review=page.getByRole('region',{name:'Workout summary'})
 await expect(review).toBeVisible()
 const compactBack=review.getByRole('button',{name:'Back to Today',exact:true})
 await expect(compactBack).toBeInViewport()
 await expect(compactBack).toHaveText('← Today')
 const backBox=await compactBack.boundingBox(),headingBox=await review.locator('.completion-review-heading').boundingBox()
 expect(backBox.height).toBeGreaterThanOrEqual(44)
 expect(backBox.width).toBeLessThan(headingBox.width/2)
 await expect(review.locator('.completion-saved-inline')).toBeVisible()
 expect(workoutWrites).toHaveLength(1)
 expect(posts).toBe(0);expect(communityWrites).toEqual([])
 await page.getByRole('button',{name:'Today',exact:true}).click()
 await expect(review).toHaveCount(0)
 await expect(page.getByText('What are we doing today?',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Together',exact:true}).click()
 await page.getByRole('button',{name:'Community',exact:true}).click()
 await expect(page.getByRole('switch',{name:'Community sharing'})).toHaveAttribute('aria-checked','true')
})
test('Reporting and blocking a member: Blocked users has its own auto-loaded Settings section',async({page})=>{
 await signedIn(page)
 await page.route(url=>url.pathname.endsWith('/rest/v1/workset_user_blocks'),async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}})
  expect(route.request().method()).toBe('GET')
  expect(new URL(route.request().url()).searchParams.get('blocker_user_id')).toBe('eq.'+userId)
  return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:JSON.stringify([{blocked_user_id:'synthetic-peer',blocked_display_name:'Synthetic blocked member',created_at:'2026-12-20T12:00:00Z'}])})
 })
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
  await page.locator('[data-settings-destination="settings-account"]').click()
 await page.locator('[data-me-section="blocked-users"] .me-section-toggle').click()
 const list=page.getByRole('region',{name:'Blocked users'})
 await expect(list.getByText('Synthetic blocked member')).toBeVisible()
 await expect(list.getByRole('button',{name:'Unblock',exact:true})).toBeVisible()
})


test('Username retry is reserved for a real load failure and succeeds on retry',async({page})=>{
 await signedIn(page)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
 await page.locator('[data-settings-destination="settings-account"]').click()
 let release,phase='initial',initialRequests=0,retryRequests=0
 const firstResponse=new Promise(resolve=>{release=resolve})
 await page.route(/\/rest\/v1\/rpc\/workset_username_friend(?:\?|$)/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fallback()
  // More than one ensure can be issued during mount. Every request in
  // the initial phase must wait and fail, not just the first request.
  const initial=phase==='initial'
  if(initial){initialRequests++;await firstResponse}
  else retryRequests++
  const body=initial?{status:'unavailable'}:{status:'ok',username:'test-athlete'}
  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(body)})
 })
 try{
  await page.locator('[data-me-section="public-username"] .me-section-toggle').click()
  const panel=page.getByRole('region',{name:'Manage public username'})
  await expect.poll(()=>initialRequests).toBeGreaterThan(0)
  await expect(panel.getByRole('status')).toHaveText('Loading your username…')
  await expect(panel.getByRole('button',{name:'Retry username'})).toHaveCount(0)
  release()
  await expect(panel.getByRole('status')).toContainText('not available yet')
  phase='retry'
  await panel.getByRole('button',{name:'Retry username'}).click()
  await expect.poll(()=>retryRequests).toBeGreaterThan(0)
  await expect(panel.getByText('@test-athlete',{exact:true})).toBeVisible()
  await expect(panel.getByRole('button',{name:'Retry username'})).toHaveCount(0)
 }finally{release()}
})

test('Account & Security keeps Back and the opened section heading accessible',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await page.emulateMedia({reducedMotion:'reduce'})
 await signedIn(page)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
 await page.locator('[data-settings-destination="settings-account"]').click()
 const security=page.locator('[data-me-section="security"] .me-section-toggle')
 await security.click()
 await expect(security).toHaveAttribute('aria-expanded','true')
 await expect.poll(()=>page.evaluate(()=>{
  const app=document.querySelector('.app-header').getBoundingClientRect()
  const account=document.querySelector('.me-account-header').getBoundingClientRect()
  const section=document.querySelector('[data-me-section="security"] .me-section-toggle').getBoundingClientRect()
  return account.top>=app.bottom-2&&section.top>=account.bottom-2&&section.top<=account.bottom+24
 })).toBe(true)
 await page.getByRole('button',{name:'Back to Settings',exact:true}).click()
 await expect(page.locator('.me-view-settings')).toBeVisible()
})

test('Saved board clearing is undoable and separate from deleting the board',async({page})=>{
 await signedIn(page)
 const id='00000000-0000-4000-8000-000000000777'
 const drawing={version:2,grid:true,items:[{id:'sample-line',type:'shape',shape:'line',color:'#111827',width:4,start:{x:.2,y:.2},end:{x:.6,y:.6}}]}
 let mutations=0
 await page.route(/\/rest\/v1\/whiteboard_drawings(?:\?|$)/,async route=>{
  const method=route.request().method()
  if(method==='OPTIONS')return route.fallback()
  if(method!=='GET')mutations++
  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify([{id,user_id:userId,title:'Saved board test',drawing,updated_at:new Date().toISOString()}])})
 })
 const nav=page.viewportSize().width<700?page.getByRole('navigation',{name:'Workset mobile navigation'}):page.locator('.primary-nav')
 await nav.getByRole('button',{name:'Board',exact:true}).click()
 const board=page.locator('.draw-board-section')
 await expect(board.locator('canvas')).toHaveAttribute('data-loaded','true')
 await expect(board.getByRole('button',{name:'Delete board',exact:true})).toBeVisible()
 await expect(board.getByRole('button',{name:'Clear Main Board',exact:true})).toHaveCount(0)
 await board.getByRole('button',{name:'Clear drawing',exact:true}).click()
 await expect(page.getByRole('alertdialog')).toContainText('board itself will not be deleted')
 await page.getByRole('alertdialog').getByRole('button',{name:'Confirm'}).click()
 const key='workset-board-draft-v1:'+userId+':'+id
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.items?.length,key)).toBe(0)
 await board.getByRole('button',{name:'Undo',exact:true}).click()
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.items?.length,key)).toBe(1)
 expect(mutations).toBe(0)
})

test('Program preview keeps its scroll area within the resized mobile viewport',async({page})=>{
 await page.setViewportSize({width:390,height:740})
 await signedIn(page)
 await page.getByRole('button',{name:'Plan',exact:true}).click()
 const card=page.locator('.simplified-program-card').filter({has:page.getByRole('heading',{name:'8 Week Powerbuilding',exact:true})})
 await card.getByRole('button',{name:'Preview',exact:true}).click()
 const modal=page.getByRole('dialog',{name:'8 Week Powerbuilding'})
 await expect(modal).toBeVisible()
 await page.setViewportSize({width:390,height:565})
 await expect.poll(()=>modal.evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=(window.visualViewport?.height||window.innerHeight)+2&&r.height>0})).toBe(true)
 await modal.evaluate(el=>{el.scrollTop=el.scrollHeight})
 await expect(modal.getByRole('button',{name:'Back to program list'})).toBeInViewport()
 await modal.getByRole('button',{name:'Back to program list'}).click()
 await expect(card.getByRole('button',{name:'Preview',exact:true})).toBeFocused()
})

// Regression from physical iPhone TestFlight build 10: explicit low-confidence
// transcription had no name, silently disabling the acknowledgement.
test('Whiteboard uncertain scan can be explicitly reviewed, with visible validation and no implicit save',async({page})=>{
 await page.goto('/tests/fixtures/whiteboard-scan-race.html')
 const studio=page.getByRole('region',{name:'Whiteboard workouts'})
 const name=studio.getByRole('textbox',{name:'Workout name'})
 const steps=studio.getByRole('textbox',{name:'Workout instructions'})
 const review=studio.getByRole('checkbox',{name:/I checked the workout/})
 const submit=studio.getByRole('button',{name:'Submit for public review'})
 await expect(studio.getByText(/Before reviewing: Enter a workout name/)).toBeVisible()
 await expect(review).toBeDisabled()
 const photo=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=64;return c.toDataURL('image/png').split(',')[1]})
 await studio.getByLabel('Choose whiteboard photo').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
 await studio.getByRole('button',{name:'Scan photo',exact:true}).click()
 await page.getByRole('button',{name:'Fragmented OCR'}).click()
 await studio.getByRole('button',{name:'Use scan transcription'}).click()
 await page.getByRole('alertdialog',{name:'Use scan transcription'}).getByRole('button',{name:'Use transcription'}).click()
 await expect(name).toHaveValue('Whiteboard workout')
 await expect(steps).toHaveValue('il\nit\nhi\ni\nif\n|')
 await steps.fill('4 pull ups\n8 dips')
 await expect(review).toBeEnabled();await expect(submit).toBeDisabled()
 await review.check();await expect(submit).toBeEnabled()
 await steps.fill('4 pull ups\n8 dips\n16 squats');await expect(review).not.toBeChecked();await expect(submit).toBeDisabled()
 await name.fill('');await expect(studio.getByText(/Before reviewing: Enter a workout name/)).toBeVisible();await expect(review).toBeDisabled()
})


test('Free Workout hub imports a planned workout through the existing reviewed editor and preserves Back',async({page})=>{
 const writes=[],errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.on('request',req=>{if(/\/rest\/v1\/(?:planned_workouts|workset_wod_templates|training_sessions)(?:\?|$)/.test(req.url())&&['POST','PATCH','DELETE'].includes(req.method()))writes.push(req.method())})
 await signedIn(page)
 await expect(page.locator('.app-header h1')).toHaveText('Today',{timeout:15000})
 await page.getByRole('button',{name:/Free workout Build or add exercises yourself/i}).click()
 const hub=page.getByRole('region',{name:'Free workout'})
 await hub.getByRole('button',{name:'Build a Workout'}).click()
 await expect(hub.getByRole('heading',{name:'Build a Workout',exact:true})).toBeVisible()
 await expect(hub.getByRole('button',{name:'Start from scratch'})).toBeVisible()
 await hub.getByRole('button',{name:'Import workout'}).click()
 const editor=page.getByRole('region',{name:'Import workout',exact:true})
 await expect(editor).toBeVisible()
 const original='8 min AMRAP\n40 air squats\n20 push-ups'
 const instructions=editor.getByLabel('Workout instructions',{exact:true})
 const review=editor.getByRole('checkbox',{name:/I checked the workout/})
 const start=editor.getByRole('button',{name:'Start reviewed workout'})
 const save=editor.getByRole('button',{name:'Save privately'})
 await expect(start).toBeDisabled();await expect(save).toBeDisabled()
 await expect(editor.getByLabel('Choose whiteboard photo')).toHaveCount(0)
 await expect(editor.getByRole('button',{name:'Submit for public review'})).toHaveCount(0)
 await editor.getByLabel('Paste workout text').fill(original)
 await editor.getByRole('button',{name:'Review import'}).click()
 await expect(instructions).toHaveValue(original)
 await expect(editor.getByLabel('Workout name')).toHaveValue('Imported workout')
 await expect(editor.getByLabel('Workout format')).toHaveValue('AMRAP')
 await expect(start).toBeDisabled();await expect(save).toBeDisabled()
 await review.check()
 await expect(start).toBeEnabled();await expect(save).toBeEnabled()
 const corrected=original.replace('40','35')
 await instructions.fill(corrected)
 await expect(review).not.toBeChecked();await expect(start).toBeDisabled()
 await editor.getByText('Original imported text',{exact:true}).click()
 await expect(editor.locator('pre.wod-scan-transcription')).toHaveText(original)
 await page.getByRole('dialog',{name:'Free workout builder'}).getByRole('button',{name:'← Back',exact:true}).click()
 await expect(hub.getByRole('heading',{name:'Build a Workout',exact:true})).toBeVisible()
 await hub.getByRole('button',{name:'Import workout'}).click()
 await expect(instructions).toHaveValue(corrected)
 await expect(editor.getByLabel('Paste workout text')).toHaveValue(original)
 await expect(review).not.toBeChecked()
 await editor.getByLabel('Paste workout text').fill(original+'\nRest 2 minutes')
 await editor.getByRole('button',{name:'More import options'}).click()
 await expect(page.getByRole('region',{name:'Import options'})).toBeVisible()
 await page.getByRole('button',{name:'Back to import source'}).click()
 await expect(editor).toBeVisible()
 await expect(instructions).toHaveValue(corrected)
 await expect(editor.getByLabel('Paste workout text')).toHaveValue(original+'\nRest 2 minutes')
 await expect(review).not.toBeChecked()
 await page.goBack()
 await expect(hub.getByRole('heading',{name:'Build a Workout',exact:true})).toBeVisible()
 await hub.getByRole('button',{name:'Back'}).click()
 await expect(hub.getByRole('heading',{name:'Free Workout',exact:true})).toBeVisible()
 await hub.getByRole('button',{name:'Back'}).click()
 await expect(hub).toHaveCount(0)
 await expect(page.locator('.app-header h1')).toHaveText('Today')
 expect(writes).toEqual([]);expect(errors).toEqual([])
})


test('Settings Import routes into existing editors and returns to the actual source',async({page})=>{
 const errors=[],writes=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',req=>{if(/\/rest\/v1\/(?:program_library|planned_workouts|workset_wod_templates|training_sessions)(?:\?|$)/.test(req.url())&&['POST','PATCH','DELETE'].includes(req.method()))writes.push(req.method())})
 await signedIn(page)
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
 await page.locator('[data-settings-destination="settings-import"]').click()
 const options=page.getByRole('region',{name:'Import options'})
 await expect(options).toBeVisible()
 await options.getByRole('button',{name:/^Paste workout/}).click()
 const editor=page.getByRole('region',{name:'Import workout',exact:true})
 await expect(editor).toBeVisible()
 await expect(editor.getByRole('button',{name:'Start reviewed workout'})).toBeDisabled()
 await page.getByRole('dialog',{name:'Free workout builder'}).getByRole('button',{name:'← Back',exact:true}).click()
 await expect(editor).toHaveCount(0)
 await expect(options).toBeVisible()
 await options.getByRole('button',{name:/^Upload workout day or program/}).click()
 const uploader=page.getByRole('region',{name:'Upload a workout program'})
 await expect(uploader).toBeVisible({timeout:20000})
 await expect(uploader.getByRole('button',{name:'Analyze spreadsheet'})).toBeDisabled()
 await uploader.getByRole('button',{name:'More import options'}).click()
 await expect(options).toBeVisible()
 await page.getByRole('button',{name:'Back to import source'}).click()
 await expect(uploader).toBeVisible()
 await page.locator('.app-history-back').click()
 await expect(options).toBeVisible()
 await options.getByRole('button',{name:/^Scan whiteboard/}).click()
 const board=page.getByRole('region',{name:'Whiteboard workouts',exact:true})
 await expect(board.getByLabel('Choose whiteboard photo')).toBeVisible()
 await board.getByRole('button',{name:'More import options'}).click()
 await expect(options).toBeVisible()
 await page.goBack()
 await expect(board.getByLabel('Choose whiteboard photo')).toBeVisible()
 await page.locator('.app-history-back').click()
 await expect(options).toBeVisible()
 await options.getByRole('button',{name:/^Saved workouts & whiteboard scans/}).click()
 await expect(board.getByRole('button',{name:'My workouts',exact:true})).toHaveAttribute('aria-pressed','true')
 await page.locator('.app-history-back').click()
 await expect(options).toBeVisible()
 await options.getByRole('button',{name:/^Imported days & programs/}).click()
 await expect(page.locator('.category-chips').getByRole('button',{name:'My Programs',exact:true})).toHaveClass(/active/)
 await page.goBack()
 await expect(options).toBeVisible()
 await page.getByRole('button',{name:'Back to Settings',exact:true}).click()
 await expect(page.locator('[data-settings-destination="settings-import"]')).toBeVisible()
 expect(writes).toEqual([]);expect(errors).toEqual([])
})


test('Manage imports edits the same reviewed private program without creating another record',async({page})=>{
 const errors=[],writes=[]
 page.on('pageerror',e=>errors.push(e.message))
 await signedIn(page)
 const id='00000000-0000-4000-8000-000000000812'
 let row={id,owner_user_id:userId,name:'Imported correction test',description:'Private imported program',visibility:'private',status:'active',source_type:'manual',created_at:'2026-12-30T10:00:00Z',updated_at:'2026-12-31T12:00:00Z',weeks_count:1,plan:{schema_version:1,reviewed:true,import_source:'spreadsheet',author_name:'Test Author',source_format:'csv',source_file:'test.csv',weeks:[{week:1,days:[{title:'Day 1',exercises:[{name:'Squat',prescription:'3x5 @ 100 lb',note:'',imported:{sets:3,reps:'5',pct:null,weight:100,tm_offset:0,basis:null,maxLift:''}}]}]}]}}
 await page.route(/\/rest\/v1\/program_library(?:\?|$)/,async route=>{
  const req=route.request(),params=new URL(req.url()).searchParams
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
  if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers});return}
  if(req.method()==='PATCH'){
   expect(params.get('id')).toBe('eq.'+id)
   expect(params.get('owner_user_id')).toBe('eq.'+userId)
   expect(params.get('updated_at')).toBe('eq.'+row.updated_at)
   const patch=req.postDataJSON()
   writes.push({method:'PATCH',patch})
   row={...row,...patch}
  }else if(req.method()!=='GET'){writes.push({method:req.method()})}
  await route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify((req.headers().accept||'').includes('application/vnd.pgrst.object+json')?row:[row])})
 })
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
 await page.locator('[data-settings-destination="settings-import"]').click()
 await page.getByRole('region',{name:'Import options'}).getByRole('button',{name:/^Imported days & programs/}).click()
 await page.getByRole('button',{name:'Imported correction test',exact:true}).click()
 const preview=page.locator('.program-preview-modal')
 await preview.getByRole('button',{name:'Edit imported program',exact:true}).click()
 const editor=preview.getByRole('region',{name:'Edit imported program'})
 await expect(editor.getByRole('button',{name:'Save program changes'})).toBeDisabled()
 await editor.getByLabel('Program name',{exact:true}).fill('Corrected program')
 await editor.getByText('Week 1 · 1 workout',{exact:true}).click()
 await editor.getByLabel('Workout day name').fill('Revised day')
 await editor.getByLabel('Fixed lb').fill('125')
 const review=editor.getByRole('checkbox')
 await review.check()
 await editor.getByLabel('Fixed lb').fill('130')
 await expect(review).not.toBeChecked()
 await review.check()
 await editor.getByRole('button',{name:'Save program changes'}).click()
 await expect(preview.getByRole('heading',{name:'Corrected program',exact:true})).toBeVisible()
 await expect(editor).toHaveCount(0)
 expect(writes).toHaveLength(1)
 expect(writes[0].method).toBe('PATCH')
 expect(writes[0].patch.plan.weeks[0].days[0].title).toBe('Revised day')
 expect(writes[0].patch.plan.weeks[0].days[0].exercises[0].imported.weight).toBe(130)
 const scheduled=[]
 await page.route(/\/rest\/v1\/planned_workouts(?:\?|$)/,async route=>{
  const req=route.request(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(req.method()==='POST'){scheduled.push(req.postDataJSON());return route.fulfill({status:201,headers,contentType:'application/json',body:'[]'})}
  return route.fulfill({status:200,headers,contentType:'application/json',body:'[]'})
 })
 await preview.getByRole('button',{name:'Schedule this workout day'}).click()
 const form=preview.getByRole('form',{name:'Schedule imported workout day'})
 await form.getByLabel('Workout date').fill('2027-02-03')
 await form.getByRole('button',{name:'Add to schedule',exact:true}).click()
 await expect(form.getByRole('button',{name:'Added to schedule',exact:true})).toBeDisabled()
 expect(scheduled).toHaveLength(1)
 const plan=Array.isArray(scheduled[0])?scheduled[0][0]:scheduled[0]
 expect(plan.user_id).toBe(userId)
 expect(plan.title).toBe('Revised day')
 expect(plan.scheduled_date).toBe('2027-02-03')
 expect(plan.status).toBe('planned')
 expect(plan.workout.scheduled_explicitly).toBe(true)
 expect(plan.workout.started_explicitly).toBe(false)
 expect(plan.workout.exercises[0].setProgress[0].weight).toBe(130)
 expect(writes).toHaveLength(1)
 expect(errors).toEqual([])
})


test('Manage imports edits only the existing private workout and preserves the unrelated scan draft',async({page})=>{
 await signedIn(page)
 const id='00000000-0000-4000-8000-000000000813',created='2026-12-31T12:00:00Z'
 let row={id,user_id:userId,title:'Private workout',format:'AMRAP',minutes:8,steps:['10 squats'],status:'private',created_at:created,reviewed_at:null}
 const pending={...row,id:'00000000-0000-4000-8000-000000000814',title:'Submitted workout',status:'pending'}
 const writes=[],errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route(/\/rest\/v1\/workset_wod_templates(?:\?|$)/,async route=>{
  const req=route.request(),params=new URL(req.url()).searchParams
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(req.method()!=='GET')writes.push({method:req.method()})
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify([row,pending])})
 })
 await page.route(/\/rest\/v1\/rpc\/workset_update_private_workout(?:\?|$)/,async route=>{
  const req=route.request(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,prefer,x-client-info'}
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  expect(req.method()).toBe('POST')
  const body=req.postDataJSON()
  expect(body.p_id).toBe(id)
  expect(body.p_original_title).toBe(row.title)
  expect(body.p_original_format).toBe(row.format)
  expect(body.p_original_minutes).toBe(row.minutes)
  expect(body.p_original_steps).toEqual(row.steps)
  const patch={title:body.p_title,format:body.p_format,minutes:body.p_minutes,steps:body.p_steps}
  writes.push({method:'RPC',patch});row={...row,...patch}
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(row)})
 })
 await page.getByRole('button',{name:'Board',exact:true}).click()
 await page.getByRole('button',{name:'Workouts',exact:true}).click()
 const studio=page.getByRole('region',{name:'Whiteboard workouts',exact:true})
 await studio.getByLabel('Workout name').fill('Unrelated scan draft')
 await studio.getByLabel('Workout instructions').fill('20 rows')
 await page.getByRole('button',{name:'Me',exact:true}).click()
 await page.getByRole('button',{name:/Settings & Account/}).click()
 await page.locator('[data-settings-destination="settings-import"]').click()
 await page.getByRole('region',{name:'Import options'}).getByRole('button',{name:/^Saved workouts & whiteboard scans/}).click()
 await expect(studio.getByRole('button',{name:'Edit saved workout',exact:true})).toHaveCount(1)
 await studio.getByRole('button',{name:'Edit saved workout',exact:true}).click()
 await expect(studio.getByRole('heading',{name:'Edit saved workout'})).toBeVisible()
 const save=studio.getByRole('button',{name:'Save workout changes'})
 const review=studio.getByRole('checkbox',{name:/I checked the workout/})
 await expect(studio.getByLabel('Workout instructions')).toHaveValue('10 squats')
 await expect(studio.getByRole('button',{name:'Submit for public review'})).toHaveCount(0)
 await expect(studio.getByRole('button',{name:'Start reviewed workout'})).toHaveCount(0)
 await expect(save).toBeDisabled()
 await studio.getByLabel('Workout name').fill('Corrected workout')
 await review.check()
 await studio.getByLabel('Workout instructions').fill('12 squats')
 await expect(save).toBeDisabled()
 await review.check();await save.click()
 await expect(studio.getByRole('status')).toContainText('Workout updated')
 await expect(save).toBeDisabled()
 await studio.getByRole('button',{name:'← My workouts'}).click()
 await expect(studio.getByText('Corrected workout',{exact:true})).toBeVisible()
 await expect(studio.getByText('Submitted workout',{exact:true})).toBeVisible()
 await studio.getByRole('button',{name:'Scan / Create',exact:true}).click()
 await expect(studio.getByLabel('Workout name')).toHaveValue('Unrelated scan draft')
 await expect(studio.getByLabel('Workout instructions')).toHaveValue('20 rows')
 expect(writes).toEqual([{method:'RPC',patch:{title:'Corrected workout',format:'AMRAP',minutes:8,steps:['12 squats']}}])
 expect(errors).toEqual([])
})
