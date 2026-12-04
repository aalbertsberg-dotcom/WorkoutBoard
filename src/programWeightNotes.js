import {partnerSetTarget} from './programSetTargets.js'

// Describe the actual formula. A prescribed TM increase is already included.
// Manual +5/+10 adjustments are separate, one-set-only actions.
const pounds=value=>Number(value).toLocaleString('en-US',{maximumFractionDigits:2})
export function explainProgramSetWeight(maxes,set,{programId='',week=null}={}){
  if(!set?.weight_lift||set.pct==null||!['tm','e1rm'].includes(set.weight_basis))return null
  const oneRm=Number(maxes?.[set.weight_lift]||0)
  const pct=Number(set.pct)
  const basis=set.weight_basis
  const offset=basis==='tm'?Number(set.tm_offset||0):0
  const reTest=programId==='531-original-challenge'&&Number(week)>=7
  const offsetLabel=offset>0?('+'+pounds(offset)+' lb already added to training max'):
    offset<0?(pounds(offset)+' lb adjustment already applied'):'No automatic cycle increase this week'
  const source=reTest?'Week 6 estimated 1RM':'saved 1RM'
  const basisLabel=basis==='tm'?'85% training max (TM)':'100% of 1RM'
  const target=partnerSetTarget(maxes,set)
  const formula=oneRm>0&&Number.isFinite(pct)
    ? basis==='tm'
      ? '('+pounds(oneRm)+' lb '+source+' × 85%'+(offset>0?' + '+pounds(offset)+' lb':offset<0?' − '+pounds(-offset)+' lb':'')+') × '+pounds(pct)+'% = '+target
      : pounds(oneRm)+' lb '+source+' × '+pounds(pct)+'% = '+target
    : ''
  return {basisLabel,offsetLabel,formula,target,offset,source,percent:pct,
    isProgramIncrease:offset!==0}
}

export function adjustedManualSetWeight(current,increment){
  const base=Number(current)
  const change=Number(increment)
  if(!Number.isFinite(base)||base<=0||![5,10].includes(change))return null
  const value=base+change
  return Number.isFinite(value)&&value<=2000?String(Number(value.toFixed(2))):null
}

export function programWeightNotes(preview){
  if(preview?.kind==='custom'&&preview?.reviewed){
    return {
      heading:'Imported program · checked weight rules',
      summary:'Each percentage uses the TM or 1RM basis confirmed during import. TM means 85% of your saved 1RM.',
      detail:'Any explicit training-max adjustment from the spreadsheet is applied before calculating each set. If no saved max is available, WorkSet asks for it rather than inventing a weight. Fixed weights remain editable, and unsupported workbook formulas were not imported.'
    }
  }
  if(preview?.id==='531-original-challenge')return {
    heading:'531 Original Challenge · weight calculations',
    summary:'85% training max. Programmed +5/+10 lb increases are calculated automatically.',
    detail:'Weeks 4–6 and 10–12: +5 lb to Bench/Press TM and +10 lb to Squat/Deadlift TM. Week 6 actual test reps establish new estimated maxes used for Weeks 7–12. Set weights use the program percentages and round to the nearest 5 lb. Automatic increases are already included; optional +5/+10 buttons only adjust an individual set.'
  }
  if(preview?.kind==='classic'&&['andy-531-original-6','new-531-leader-anchor-11','andy-bbb-jokers-11','andy-hybrid-12'].includes(preview.id))return {
    heading:'5/3/1 weight progression',
    summary:'Sets use the 85% training max. +5 lb upper / +10 lb lower increases are applied automatically at new cycles.',
    detail:'Your current week determines the planned training max. Adjusting a workout set manually changes that set only.'
  }
  if(preview?.kind==='classic'&&preview?.weightBasis==='tm')return {
    heading:'How this program calculates weights',
    summary:'Set percentages use 85% of the saved 1RM (training max).',
    detail:'Only adjustments explicitly prescribed by this program are automatic. Optional +5/+10 buttons in the workout change only the selected set.'
  }
  if(preview?.kind==='classic'&&preview?.weightBasis==='e1rm')return {
    heading:'How this program calculates weights',
    summary:'Set percentages use the saved 1RM, not an 85% training max.',
    detail:'Only adjustments explicitly prescribed by this program are automatic. Optional +5/+10 buttons in the workout change only the selected set.'
  }
  return null
}

// Summarize the actual executable set metadata, not the program's title or
// marketing description. Archive builders are injected by the caller so the
// same rules used when scheduling are used for classification.
export function programCalculationBasis(program,buildArchive){
  const result=(kind,label,description)=>({kind,label,description})
  const unknown=()=>result('unknown','Not confirmed','The calculation basis is not confirmed for this program. Check the original prescription before selecting weights.')
  const manual=()=>result('manual','Manual / fixed weights','WorkSet does not automatically calculate percentage-based loads for this program. Follow its prescribed weights, effort or other targets.')
  if(!program)return unknown()
  if(program.kind==='classic'){
    if(program.weightBasis==='tm')return result('tm','Training max (85% of 1RM)','Percentage-based sets use 85% of your saved 1RM, plus any prescribed training-max adjustments.')
    if(program.weightBasis==='e1rm')return result('e1rm','Full saved 1RM (100%)','Percentage-based sets use your full saved actual or estimated 1RM, not a reduced training max.')
    return unknown()
  }
  // Shared snapshots are not directly runnable with the original formula
  // engine until imported as a reviewed program.
  if(program.kind==='shared'||!program.getWeek||!Number.isInteger(Number(program.weeksCount))||Number(program.weeksCount)<1)return unknown()
  if(program.kind==='custom'&&!program.reviewed)return unknown()
  const bases=new Set()
  try{
    for(let week=1;week<=Number(program.weeksCount);week++){
      const days=program.getWeek(week)
      if(!Array.isArray(days))return unknown()
      for(let i=0;i<days.length;i++){
        if(program.kind==='custom'){
          for(const exercise of days[i].exercises||[]){
            const a=exercise.imported
            if(a?.pct!=null&&a.pct!==''){
              if(!['tm','e1rm'].includes(a.basis))return unknown()
              bases.add(a.basis)
            }
          }
        }else if(program.kind==='archive'&&buildArchive){
          const workout=buildArchive(program,week,i,'2000-01-01',{}).workout
          for(const exercise of workout.exercises||[]){
            for(const set of exercise.setProgress||[]){
              if(set.pct==null)continue
              if(!['tm','e1rm'].includes(set.weight_basis))return unknown()
              bases.add(set.weight_basis)
            }
          }
        }else return unknown()
      }
    }
  }catch{return unknown()}
  if(bases.size===2)return result('mixed','Mixed TM + full 1RM','Some percentage-based sets use 85% training max and others use your full saved 1RM. Follow the basis shown for each set.')
  if(bases.has('tm'))return result('tm','Training max (85% of 1RM)','Percentage-based sets use 85% of your saved 1RM, plus any prescribed training-max adjustments.')
  if(bases.has('e1rm'))return result('e1rm','Full saved 1RM (100%)','Percentage-based sets use your full saved actual or estimated 1RM, not a reduced training max.')
  return manual()
}
