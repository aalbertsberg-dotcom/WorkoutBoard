// Browser history for a single exercise-help panel. All subviews share a
// guard entry so Back cannot reach the underlying active workout prematurely.
export function installExerciseHelpHistory(host,{onBack,onClose}){
 const key='worksetExerciseHelp'
 const token=String(Date.now())+'-'+Math.random().toString(36).slice(2)
 const history=host.history
 const original={...(history.state||{})}
 delete original[key]
 const guard={...original,[key]:token}
 let closing=false,disposed=false
 const ownsEntry=()=>history.state?.[key]===token
 history.pushState(guard,'',host.location.href)
 const pop=event=>{
  if(disposed)return
  if(event.state?.[key]===token)return
  // This navigation belongs to the modal, not the active workout.
  event.stopImmediatePropagation()
  if(closing){onClose();return}
  if(onBack()){
   history.pushState(guard,'',host.location.href)
  }else onClose()
 }
 host.addEventListener('popstate',pop,true)
 return {
  close(){
   if(closing||disposed)return
   closing=true
   if(ownsEntry())history.back()
   else onClose()
  },
  dispose(){
   if(disposed)return
   disposed=true
   host.removeEventListener('popstate',pop,true)
   // An external unmount must not navigate away from the workout.
   if(ownsEntry())history.replaceState(original,'',host.location.href)
  }
 }
}
