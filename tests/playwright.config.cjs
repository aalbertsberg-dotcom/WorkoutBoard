const {defineConfig}=require('@playwright/test')

module.exports=defineConfig({
  testDir:'.',
  testMatch:['mobile-smoke.spec.cjs','history-buttons.spec.cjs','me-page.spec.cjs','progress-navigation.spec.cjs','gps-reliability.spec.cjs','signed-in-navigation.spec.cjs','nutrition.spec.cjs','cardio-completion.spec.cjs','inbox-isolation.spec.cjs','priority3-blocking-medium.spec.cjs','priority3-combined.spec.cjs','free-workout-hub.spec.cjs','whiteboard-ocr-engine.spec.cjs','account-access-startup.spec.cjs'],
  timeout:25000,
  expect:{timeout:6000},
  retries:process.env.CI?1:0,
  use:{
    baseURL:'http://127.0.0.1:4173',
    trace:'retain-on-failure'
  },
  // All engines exercise the same real signed-in fixture; no production account data.
  projects:[
    {name:'android-sized',grepInvert:/Production offline shell/,use:{browserName:'chromium',viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}},
    {name:'desktop',grepInvert:/Production offline shell/,use:{browserName:'chromium',viewport:{width:1200,height:800}}},
    {name:'iphone-webkit',grep:/Account startup:|Explicit account switch|Pre-release session remains stored|Combined offline account access|Reporting and blocking a member|Admin moderation queue|P3.4–P3.6|Privacy policy|Verified account erasure|Account deletion recovery choices|Account deletion preview|FatSecret Premier logs verified servings|Free Workout hub|Random selection does not change daily WOD|Startup network failure|Primary destinations do not accumulate|Back in Settings returns|Today opens immediately|browser Back unwinds exercise help|native Back and panel controls|all exercise illustrations render|iPhone regression|Real signed-in WorkSet navigates|Real signed-in History and Progress|Five equal navigation|Food & Water opened from Me|Settings survives refresh|Shared screen layout|Finishing an untracked strength workout|My Team shows|Existing accounts never get auto tour|Live map follows frequent walking fixes|Android zero-speed fixes|Poor 90m GPS signal|GPS error displays permission guidance|Route map permits page scrolling|Offline water entries persist|Conflicting water edits|Custom food logs macros|Public food search matches query|USDA nutrition is loggable|Marco’s Pizza only shows|Waffle House bowl excludes|Incomplete packaged food is preview-only|Mobile results have one scroller|P3.3 corrective: remote block with failed reconnect|Conversation scroll stays on older messages|Startup stalled read restores|Resuming an active Walk|a started Walk from yesterday|Nutrition loading does not present/,use:{browserName:'webkit',baseURL:'http://127.0.0.1:4174',serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3}},
    // Playwright's default Firefox fission preference breaks reload/history state (microsoft/playwright#22640).
    // No cross-process iframes in these fixtures; use normal isolation for real reload semantics.
    {name:'firefox-desktop',grep:/Account startup:|Explicit account switch|Pre-release session remains stored|Combined offline account access|Reporting and blocking a member|Admin moderation queue|P3.4–P3.6|Privacy policy|Verified account erasure|Account deletion recovery choices|Account deletion preview|FatSecret Premier logs verified servings|Free Workout hub|Random selection does not change daily WOD|Startup network failure|Primary destinations do not accumulate|Back in Settings returns|Today opens immediately|browser Back unwinds exercise help|native Back and panel controls|all exercise illustrations render|iPhone regression|Real signed-in WorkSet navigates|Real signed-in History and Progress|Food & Water opened from Me|Settings survives refresh|Shared screen layout|Finishing an untracked strength workout|My Team shows|Existing accounts never get auto tour|Live map follows frequent walking fixes|Android zero-speed fixes|Poor 90m GPS signal|GPS error displays permission guidance|Route map permits page scrolling/,use:{browserName:'firefox',launchOptions:{firefoxUserPrefs:{'fission.webContentIsolationStrategy':1}},baseURL:'http://127.0.0.1:4174',serviceWorkers:'block',viewport:{width:1200,height:800}}},
    {name:'production-offline',grep:/Production offline shell/,use:{browserName:'chromium',baseURL:'http://127.0.0.1:4175',viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'allow'}}
  ],
  webServer:[{
    command:'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    // GitHub Actions builds use /WorkoutBoard/, but the local Vite smoke
    // fixture must be served at root so the browser test can find it.
    env:{...process.env,GITHUB_ACTIONS:''},
    url:'http://127.0.0.1:4173/tests/fixtures/smoke.html',
    timeout:60000,
    reuseExistingServer:!process.env.CI
  },{
    command:'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
    // Same-origin API mocks isolate Safari engine tests from cross-origin DNS/preflight.
    env:{...process.env,GITHUB_ACTIONS:'',VITE_SUPABASE_URL:'http://127.0.0.1:4174',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_workset_smoke_test_only'},
    url:'http://127.0.0.1:4174/tests/fixtures/smoke.html',
    timeout:60000,
    reuseExistingServer:false
  },{
    command:'npm run build && npm run preview -- --host 127.0.0.1 --port 4175 --strictPort',
    env:{...process.env,GITHUB_ACTIONS:'',VITE_SUPABASE_URL:'http://127.0.0.1:4175',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_workset_smoke_test_only'},
    url:'http://127.0.0.1:4175/',timeout:120000,reuseExistingServer:false
  }]
})
