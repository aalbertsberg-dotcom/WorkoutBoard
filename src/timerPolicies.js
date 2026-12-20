export const WORK_TIMER_MODES=['AMRAP','EMOM','Intervals','Metcon','Stopwatch']
// All header timer modes minimize on start; active state is independent of the panel.
export function keepTimerPanelVisible(){
  return false
}
export function canSwitchTimerMode({running=false,beatsRunning=false,elapsed=0}={}){
  return !running&&!beatsRunning&&Number(elapsed)<=0
}
export function timerIsActive({running=false,beatsRunning=false,mode='Rest'}={}){
  return Boolean(running||(mode==='Beats'&&beatsRunning))
}

// Explicit zero means no automatic rest; absent/invalid values inherit.
export function resolveRestSeconds(...values){
  for(const value of values){
    if(value===null||value===undefined||value===''||typeof value==='boolean')continue
    const seconds=Number(value)
    if(Number.isFinite(seconds)&&seconds>=0)return seconds
  }
  return 90
}
