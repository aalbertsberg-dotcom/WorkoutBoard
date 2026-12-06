// These metadata values control UI only, never authorization.
export const WELCOME_TOUR_VERSION=1
export function signupTourMetadata(){return {workset_welcome_tour:WELCOME_TOUR_VERSION}}
export function tourPending(user){
  return Boolean(user?.id&&user.email_confirmed_at&&user.user_metadata?.workset_welcome_tour===WELCOME_TOUR_VERSION&&user.user_metadata?.workset_welcome_completed!==WELCOME_TOUR_VERSION)
}
export function tourStorageKey(id){return 'workset:welcome-tour:v1:'+id}
export const tourPages=[
 {name:'Today',icon:'●',title:'Your workout starts here',description:'Choose a workout that fits your day: strength, walking, running, cycling or free training. Resume where you left off.',tip:'No program needed to start. See your workout summary when you finish.'},
 {name:'Together',icon:'⇄',title:'Train with friends',description:'Invite friends to live workouts, join My Team to follow a shared program, or see shared Community achievements.',tip:'Everyone logs their own workouts. Team progress sharing is optional.'},
 {name:'Plan',icon:'▦',title:'Find your training program',description:'Browse, import or track a program. Preview days and see whether prescribed weights use a training max or your full 1RM.',tip:'Save your full actual or estimated 1RM in Me. WorkSet calculates the training max when required.'},
 {name:'Board',icon:'□',title:'Your training whiteboard',description:'Open Board for your training whiteboard and workout information.',tip:'The five main tabs are always your starting points.'},
 {name:'Me',icon:'○',title:'Make WorkSet yours',description:'Find your workout history, progress, food and water, personal numbers and settings. Use Quick actions for everyday tracking.',tip:'Start on Today or explore Plan. Help & Tips is always available in Me.'}
]
export const helpTips=[
 ['Install on iPhone or iPad','Open WorkSet in Safari. Tap Share (open the page menu first if needed), select Add to Home Screen, turn on Open as Web App if offered, then tap Add. Open the new WorkSet icon and sign in if needed. If Add to Home Screen is missing, look under Edit Actions.'],
 ['Getting started','Open Plan to choose and track a program, or use Today to start a free workout. Me contains history, progress and personal settings.'],
 ['Training max vs. 1RM','Save your full actual or estimated 1RM in Me → Training & Goals. A program using 85% TM calculates 0.85 × your saved 1RM first, then applies the prescribed set percentage. Full-1RM programs skip that reduction. Check the program preview for its own rules.'],
 ['Friends and teams','Together → Friends & Live is for live sessions. My Team is for members following the same program on their own schedules. Choose which progress to share with your team. Community sharing is separate.'],
 ['GPS, steps and Pocket Mode','Start your outdoor workout before locking the screen. Allow location and, on supported Android phones, Physical activity for native steps. Pocket Mode prevents accidental touches. Missing GPS fixes or sensor permissions can affect recorded metrics.'],
 ['Offline workouts and synchronization','Keep logging when the connection drops. WorkSet saves supported changes on the device and syncs when online. Watch the sync status and use Retry if needed. Do not clear app data while changes are pending.'],
 ['Food and water','Open Food & Water from Today or Me. Choose calories or macros, set your goals and log meals and water. Check serving sizes before saving.']
]
