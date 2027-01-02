// App navigation has two levels: root destinations and drill-in screens.
// Root switches and sibling tabs do not accumulate browser Back entries.
const ROOT_TABS=new Set(['today','together','program','whiteboard','me'])

export function navigationTransition({
  fromTab='today',toTab='today',
  currentSection='Overview',targetSection='Overview',
  depth=0,replace=false,
}={}){
  const safeDepth=Math.max(0,Number(depth)||0)
  if(fromTab===toTab){
    if(fromTab==='progress' && currentSection!==targetSection)
      return {action:'replace',depth:safeDepth}
    return {action:'none',depth:safeDepth}
  }
  if(replace || ROOT_TABS.has(toTab))
    return {action:'replace',depth:0}
  return {action:'push',depth:safeDepth+1}
}

// Session-scoped fallback for browsers that discard state on document reload.
// Native history remains authoritative, and the mirror never restores a
// different account, URL, fresh navigation, or browser Back/Forward entry.
const NAV_KEY='workset:navigation-reload-v1'
const VALID_TABS=new Set([...ROOT_TABS,'progress','history','nutrition','mobility','admin'])
const NAV_FIELDS=['worksetApp','tab','worksetDepth','progressSection','meView','meTrack','meParent','meFromProgress','meUpdatesParent','meSettingsParent','meInbox','historyView','historyDetailParent','historyScrollY','workoutId','historyReview','historyFromCompletion','historyFromProgress','historyOrigin','nutritionFrom','nutritionStartView','todayView','todayOverlay','worksetWorkout','worksetImportRoute']
export function navigationReloadSnapshot(state,owner,url){
 if(!owner||!state?.worksetApp||!VALID_TABS.has(state.tab))return null
 const safe=Object.fromEntries(NAV_FIELDS.filter(k=>k in state).map(k=>[k,state[k]]))
 return {owner,url,state:safe}
}
export function navigationReloadFallback(value,{owner,url,reload,nativeState}){
 if(nativeState?.worksetApp||!reload||!owner||value?.owner!==owner||value?.url!==url)return null
 return navigationReloadSnapshot(value.state,owner,url)?.state||null
}
export function clearNavigationMirror(){try{sessionStorage.removeItem(NAV_KEY)}catch{}}
export function installNavigationMirror({owner=()=>null}={}){
 const h=window.history
 const push=h.pushState.bind(h),replace=h.replaceState.bind(h)
 const remember=()=>{
  try{const snapshot=navigationReloadSnapshot(h.state,owner(),location.href);if(snapshot){const encoded=JSON.stringify(snapshot);if(encoded.length<=8192)sessionStorage.setItem(NAV_KEY,encoded)}}catch{}
 }
 try{
  const type=performance.getEntriesByType?.('navigation')?.[0]?.type
  const reload=type==='reload'||(!type&&performance.navigation?.type===1)
  const saved=JSON.parse(sessionStorage.getItem(NAV_KEY)||'null')
  const restored=navigationReloadFallback(saved,{owner:owner(),url:location.href,reload,nativeState:h.state})
  if(restored)replace(restored,'',location.href)
 }catch{}
 // Record successful changes immediately, not just at unload (mobile OSes
 // can suspend/kill a browser before pagehide). Do not change browser URLs.
 h.pushState=(...args)=>{const result=push(...args);remember();return result}
 h.replaceState=(...args)=>{const result=replace(...args);remember();return result}
 window.addEventListener('popstate',remember)
 window.addEventListener('pagehide',remember)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()})
}
