import {pendingWorkoutSet} from './workoutSetActions.js'
const groupOf=item=>typeof item?.supersetGroupId==='string'&&item.supersetGroupId.trim()?item.supersetGroupId:null
export const supersetEligible=item=>Boolean(item?.setProgress?.length)
export function supersetPair(items,index){
 const group=groupOf(items[index])
 if(!group)return null
 const indices=items.flatMap((item,i)=>groupOf(item)===group?[i]:[])
 if(indices.length!==2||indices.some(i=>!supersetEligible(items[i])))return null
 const groups=[...new Set(items.map(groupOf).filter(Boolean))]
 let number=groups.indexOf(group)+1,letter=''
 while(number>0){number--;letter=String.fromCharCode(65+number%26)+letter;number=Math.floor(number/26)}
 return {group,partnerIndex:indices.find(i=>i!==index),badge:letter+(indices.indexOf(index)+1)}
}
export function linkSuperset(items,a,b,group){
 if(a===b||!supersetEligible(items[a])||!supersetEligible(items[b])||groupOf(items[a])||groupOf(items[b])||!group||items.some(item=>groupOf(item)===group))return items
 return items.map((item,i)=>i===a||i===b?{...item,supersetGroupId:group}:item)
}
export function unlinkSuperset(items,index){
 const group=groupOf(items[index])
 if(!group)return items
 return items.map(item=>{
  if(groupOf(item)!==group)return item
  const {supersetGroupId,...rest}=item
  return rest
 })
}
export function supersetNextTarget(items,index){
 const pair=supersetPair(items,index)
 if(!pair)return null
 const partner=items[pair.partnerIndex]
 const setIndex=partner.setProgress.findIndex(pendingWorkoutSet)
 return setIndex<0?null:{index:pair.partnerIndex,setIndex}
}
