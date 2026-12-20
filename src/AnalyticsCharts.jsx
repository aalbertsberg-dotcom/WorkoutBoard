import {useState} from 'react'
import {analyticsDay,completedWeekComparison} from './analyticsTrends.js'
const shortDate=date=>analyticsDay(date)?.toLocaleDateString(undefined,{month:'short',day:'numeric'})||''
export function AnalyticsRange({value,onChange}){
 return <div className="analytics-range" role="group" aria-label="Chart time range">{[8,12,26].map(n=><button type="button" key={n} aria-pressed={value===n} className={value===n?'active':''} onClick={()=>onChange(n)}>{n===26?'6 months':n+' weeks'}</button>)}</div>
}
export function WeeklyTrendChart({title,description,buckets,metric,unit='',digits=0,emptyText,comparison=true}){
 const [selected,setSelected]=useState(null)
 const values=buckets.map(b=>Number(b[metric])||0)
 const peak=Math.max(1,...values)
 const active=buckets.find(b=>b.key===selected)||buckets.at(-1)
 const fmt=value=>Number(value||0).toLocaleString(undefined,{maximumFractionDigits:digits})
 const display=value=>fmt(value)+(unit?' '+(unit==='days'&&Number(value)===1?'day':unit==='steps'&&Number(value)===1?'step':unit):'')
 const total=values.reduce((a,b)=>a+b,0)
 const change=completedWeekComparison(buckets,metric)
 return <section className={'simple-card analytics-chart-card batch-g-chart trend-'+metric} aria-label={title}>
  <div className="analytics-chart-heading"><div><h3>{title}</h3><p>{description}</p></div><strong>{display(total)}</strong></div>
  {!values.some(v=>v>0)?<div className="empty-state action-empty"><strong>No recorded data in this range.</strong><span>{emptyText}</span></div>:<>
   <div className="weekly-trend-scroll"><div className={'weekly-trend-plot'+(buckets.length>12?' long-range':'')} style={{'--trend-columns':buckets.length}} role="group" aria-label={title+' weekly values'}>
    {buckets.map((bucket,i)=><button type="button" key={bucket.key} className={'weekly-trend-column'+(bucket.partial?' partial':'')+(active?.key===bucket.key?' selected':'')} aria-pressed={active?.key===bucket.key} aria-label={shortDate(bucket.start)+' to '+shortDate(bucket.end)+': '+display(values[i])+(bucket.partial?', current week in progress':'')} onClick={()=>setSelected(bucket.key)}>
     <span className="weekly-trend-track"><span style={{height:(values[i]/peak*100)+'%'}}/></span>
     <small>{shortDate(bucket.start)}</small>
    </button>)}
   </div></div>
   <div className="weekly-trend-selection" aria-live="polite"><span>{active?.partial?'This week (in progress)':shortDate(active?.start)+' – '+shortDate(active?.end)}</span><strong>{display(active?.[metric])}</strong></div>
  </>}
  {comparison&&change&&<p className="analytics-comparison">Last full week: <strong>{display(change.latest)}</strong> vs {display(change.previous)} the week before{change.percent===null?' · no prior baseline':' · '+(change.percent>0?'+':'')+change.percent+'%'}.</p>}
  <small className="helper-text">Monday–Sunday · current week is incomplete. Totals reflect loaded history.</small>
 </section>
}
export function StrengthTrendSnapshot({summary,formatWeight}){
 if(!summary)return null
 return <div className="analytics-strength-snapshot">
  <div><span>Latest estimate</span><strong>{formatWeight(summary.latest)} lb</strong></div>
  <div><span>Best estimate</span><strong>{formatWeight(summary.best)} lb</strong></div>
  <div><span>Since first logged</span><strong>{summary.count<2?'—':(summary.delta>0?'+':'')+formatWeight(summary.delta)+' lb'}</strong></div>
 </div>
}
