export function waitForWorkoutSave(save,timeoutMs=8000){
 let timer
 return Promise.race([
  Promise.resolve(save).catch(()=>{}),
  new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('The previous save is taking longer than expected. Your draft is kept; try cancelling again.')),timeoutMs)})
 ]).finally(()=>clearTimeout(timer))
}
