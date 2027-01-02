// Import is a contextual entry to existing records and editors, not a new
// library. Keep route descriptors bounded and free of user data.
const routes=Object.freeze({
 'program-upload':{tab:'program',plan:'upload'},
 'program-manage':{tab:'program',plan:'manage'},
 'whiteboard-create':{tab:'whiteboard',whiteboard:'create'},
 'whiteboard-mine':{tab:'whiteboard',whiteboard:'mine'},
 'history':{tab:'history'},
 'options':{tab:'me',meView:'settings-import'}
})
export function importRouteFor(state,owner){
 const route=state?.worksetImportRoute
 if(!owner||route?.owner!==owner||!Object.hasOwn(routes,route?.target))return null
 const target=routes[route.target]
 return target.tab===state.tab?route.target:null
}
export function importNavigationState(state,owner,target){
 if(!owner||!Object.hasOwn(routes,target))throw Error('Invalid import destination.')
 const destination=routes[target]
 const {worksetFreeWorkout,worksetFreeRoute,planPreviewKey,worksetImportRoute,worksetWorkout,todayOverlay,worksetExerciseHelp,...rest}=state||{}
 return {...rest,worksetApp:true,tab:destination.tab,progressSection:'Overview',
  worksetDepth:Math.max(0,Number(rest.worksetDepth)||0)+1,
  meView:destination.meView||'home',meTrack:null,meParent:false,meSettingsParent:false,meUpdatesParent:false,meFromProgress:false,meInbox:null,
  historyView:null,historyDetailParent:false,workoutId:null,historyReview:false,historyFromCompletion:false,historyFromProgress:false,historyOrigin:null,
  worksetImportRoute:{owner,target}}
}
