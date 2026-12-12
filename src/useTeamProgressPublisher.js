import {useEffect,useRef} from 'react'
import {supabase} from './supabase'
import {teamStatusSnapshot,teamStatusMatches} from './teamProgress.js'

// Publishing only UPDATEs rows that already exist (explicit opt-in).
// A revoked preference cannot be silently recreated by an old request.
export function useTeamProgressPublisher({userId,ready,tracks,planned}){
  const current=useRef(userId);current.current=userId
  const state=useRef({tracks,planned});state.current={tracks,planned}
  const refresh=useRef(null)
  useEffect(()=>{
    if(!ready||!userId)return
    let stopped=false,busy=false,again=false
    const valid=()=>!stopped&&current.current===userId&&navigator.onLine!==false
    const sync=async()=>{
      if(!valid())return
      if(busy){again=true;return}
      busy=true
      try{
        const own=await supabase.from('program_group_member_status').select('*').eq('user_id',userId)
        if(!valid()||own.error||!own.data?.length)return
        const ids=own.data.map(row=>row.group_id)
        const groups=await supabase.from('program_groups').select('id,program_name').in('id',ids)
        if(!valid()||groups.error)return
        for(const row of own.data){
          if(row.user_id!==userId)continue
          if(!valid())return
          const group=(groups.data||[]).find(g=>g.id===row.group_id)
          if(!group)continue
          const snapshot=teamStatusSnapshot(userId,group.program_name,state.current.tracks,state.current.planned)
          if(!snapshot||teamStatusMatches(row,snapshot))continue
          await supabase.from('program_group_member_status').update({...snapshot,updated_at:new Date().toISOString()})
            .eq('group_id',row.group_id).eq('user_id',userId).eq('updated_at',row.updated_at)
        }
      }catch{/* Group status must never prevent saving a workout. */}
      finally{busy=false;if(again){again=false;void sync()}}
    }
    refresh.current=sync
    sync()
    window.addEventListener('online',sync);window.addEventListener('focus',sync)
    window.addEventListener('workset:team-sharing-updated',sync)
    return()=>{stopped=true;refresh.current=null;window.removeEventListener('online',sync);window.removeEventListener('focus',sync);window.removeEventListener('workset:team-sharing-updated',sync)}
  },[userId,ready])
  // Changes during a read coalesce into one follow-up instead of creating
  // overlapping publisher lifecycles on every workout state update.
  useEffect(()=>{refresh.current?.()},[tracks,planned])
}
