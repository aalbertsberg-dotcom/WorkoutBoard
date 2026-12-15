import {useEffect,useState} from 'react'
export function libraryElapsed(timer,now=Date.now()){
 const accumulated=Math.max(0,Number(timer?.elapsed_seconds)||0)
 const started=Date.parse(timer?.started_at||'')
 return accumulated+(Number.isFinite(started)?Math.max(0,Math.floor((now-started)/1000)):0)
}
export default function LibraryWorkoutTimer({value,onChange,disabled=false}){
 const [clock,setClock]=useState(Date.now)
 const running=Boolean(value?.started_at)
 useEffect(()=>{setClock(Date.now());if(!running)return;const interval=setInterval(()=>setClock(Date.now()),250);return()=>clearInterval(interval)},[running,value?.started_at])
 const elapsed=libraryElapsed(value,clock)
 const formatted=Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0')
 const toggle=()=>{const now=Date.now();onChange(running?{started_at:null,elapsed_seconds:libraryElapsed(value,now)}:{started_at:new Date(now).toISOString(),elapsed_seconds:libraryElapsed(value,now)});setClock(now)}
 return <section className="simple-card" aria-label="Workout timer"><span className="card-label">WORKOUT TIMER</span><h3 aria-label="Elapsed workout time">{formatted}</h3><button type="button" className="secondary-action" disabled={disabled} onClick={toggle}>{running?'Pause timer':elapsed?'Resume timer':'Start timer'}</button><p className="helper-text">Elapsed time is saved with the workout. Log rounds or finish time in Conditioning.</p></section>
}
