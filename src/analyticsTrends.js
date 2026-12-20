// Read-only analytics over the existing completed-session data.
// Calendar weeks are local Monday–Sunday, including an explicitly partial current week.
export function analyticsDay(value){
 if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
  const [y,m,d]=value.split('-').map(Number),date=new Date(y,m-1,d)
  return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d?date:null
 }
 if(value==null||value==='')return null
 const date=new Date(value)
 return Number.isFinite(date.getTime())?date:null
}
export function analyticsDateKey(value){
 const d=analyticsDay(value)
 return d?String(d.getFullYear())+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'):''
}
function monday(value){
 const date=analyticsDay(value)
 date.setHours(0,0,0,0);date.setDate(date.getDate()-((date.getDay()+6)%7))
 return date
}
const plusDays=(date,days)=>{const d=new Date(date);d.setDate(d.getDate()+days);return d}
const nonnegative=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0
export function weeklyTrend(rows,fields,{weeks=8,now=new Date()}={}){
 const today=analyticsDay(now)
 if(!today)return []
 const current=monday(today)
 const count=Math.min(26,Math.max(2,Math.trunc(Number(weeks)||8)))
 const buckets=Array.from({length:count},(_,index)=>{
  const start=plusDays(current,(index-count+1)*7)
  return {key:analyticsDateKey(start),start,end:plusDays(start,7),partial:index===count-1,days:new Set(),workouts:0,...Object.fromEntries(fields.map(field=>[field,0]))}
 })
 for(const row of rows||[]){
  const date=analyticsDay(row.date)
  if(!date||date>today)continue
  const bucket=buckets.find(b=>date>=b.start&&date<b.end)
  if(!bucket)continue
  bucket.days.add(analyticsDateKey(date));bucket.workouts++
  for(const field of fields)bucket[field]+=nonnegative(row[field])
 }
 return buckets.map(({days,start,end,...row})=>({...row,activeDays:days.size,start:analyticsDateKey(start),end:analyticsDateKey(plusDays(end,-1))}))
}
export function completedWeekComparison(buckets,metric){
 const complete=buckets.filter(b=>!b.partial)
 if(complete.length<2)return null
 const latest=nonnegative(complete.at(-1)[metric]),previous=nonnegative(complete.at(-2)[metric])
 if(!latest&&!previous)return null
 return {latest,previous,delta:latest-previous,percent:previous?Math.round((latest-previous)/previous*100):null}
}
export function strengthSummary(points){
 const valid=(points||[]).map(point=>({...point,time:analyticsDay(point.date)?.getTime(),value:Number(point.value)})).filter(point=>Number.isFinite(point.time)&&Number.isFinite(point.value)&&point.value>0).sort((a,b)=>a.time-b.time)
 if(!valid.length)return null
 return {first:valid[0].value,latest:valid.at(-1).value,best:Math.max(...valid.map(p=>p.value)),delta:valid.at(-1).value-valid[0].value,count:valid.length}
}
