// Calendar dates, not elapsed 24-hour intervals: DST and timezone changes
// must not split a training week. Monday is the first day.
const DAY=86400000;
export function calendarDay(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const t=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value?t:null;
}
const monday=t=>t-((new Date(t).getUTCDay()+6)%7)*DAY;
export function weeklyConsistency(dates,today,{goal=3}={}){
 const now=calendarDay(today);
 if(now===null||!Number.isInteger(goal)||goal<1||goal>7)throw Error('Invalid consistency calendar');
 const week=monday(now),counts=new Map();
 for(const t of new Set((dates||[]).map(calendarDay).filter(t=>t!==null&&t<=now))){
  const key=monday(t);counts.set(key,(counts.get(key)||0)+1);
 }
 const currentDays=counts.get(week)||0;
 const run=threshold=>{
  let cursor=week;
  // The week in progress is not a failure until it ends.
  if((counts.get(cursor)||0)<threshold)cursor-=7*DAY;
  let current=0;
  while((counts.get(cursor)||0)>=threshold){current++;cursor-=7*DAY;}
  let best=0,length=0,previous=null;
  for(const k of [...counts.keys()].sort((a,b)=>a-b)){
   if(counts.get(k)<threshold){length=0;previous=null;continue;}
   length=previous!==null&&k-previous===7*DAY?length+1:1;
   best=Math.max(best,length);previous=k;
  }
  return {current,best};
 };
 return {goal,currentDays,activeWeeks:run(1),goalWeeks:run(goal)};
}
