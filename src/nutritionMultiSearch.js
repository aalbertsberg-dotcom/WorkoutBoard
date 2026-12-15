import {searchFoodCatalog} from './nutritionCatalog.js';
import {needsNutritionReview} from './nutritionModel.js';
import {normalizeFoodText,planFoodSearch,rankFoodMatch} from '../supabase/functions/nutrition-search/foodSearchPlan.js';

const keyFor=food=>food?.source==='fatsecret'
  ?'fatsecret:'+food.source_id
  :normalizeFoodText(food?.name)+'|'+normalizeFoodText(food?.brand)+'|'+String(food?.serving_label||'');
const sourceRank={usda:0,openfoodfacts:1,fatsecret:2};
export const foodSourceLabel=food=>{
  switch(food?.source){
    case 'usda':return food.can_log===false?'USDA · Needs verification':food.data_type==='Branded'?'USDA · Branded food':'USDA · Common food';
    case 'fatsecret':return food.can_log===false?'Restaurant/brand details':'Saved on this device';
    case 'openfoodfacts':return food.can_log===false?'Open Food Facts · Needs verification':'Open Food Facts · Packaged food';
    default:return food?.source||'Custom food';
  }
};
export const foodRelevance=(food,query)=>rankFoodMatch(food,query);
// Personal records are searched independently of public providers. Keep their
// original portions and do not turn unavailable or invalid data into a match.
export function matchingPersonalFoods(saved,recent,query){
 const plan=planFoodSearch(query),seen=new Set(),matches=[];
 if(plan.normalized.length<2)return [];
 for(const food of [...(saved||[]),...(recent||[])]){
  if(!food?.name||food.deleted_at||food.can_log===false||needsNutritionReview(food))continue;
  const rank=rankFoodMatch(food,plan);
  if(rank<0)continue;
  const key=normalizeFoodText(food.name)+'|'+normalizeFoodText(food.brand)+'|'+String(food.serving_label||'');
  if(seen.has(key))continue;seen.add(key);matches.push({food,rank});
 }
 return matches.sort((a,b)=>b.rank-a.rank).slice(0,12).map(x=>x.food);
}

export function mergeFoodResults(groups,query=''){
  const seen=new Map(),found=[];
  const plan=planFoodSearch(query);
  for(const source of ['usda','openfoodfacts','fatsecret']){
    for(const food of groups[source]||[]){
      if(!food?.name)continue;
      const key=keyFor(food);
      const rank=query?rankFoodMatch(food,plan):0;
      if(rank<0)continue;
      const normalized=needsNutritionReview(food)?{...food,can_log:false,validation_warning:food.validation_warning||'Nutrition values are incomplete or inconsistent. Verify the original label.'}:food;
      const existing=seen.get(key);
      if(existing!==undefined){
        // A preview-only match must not hide an otherwise loggable match.
        if(found[existing].food.can_log===false&&normalized.can_log!==false)found[existing]={food:normalized,rank};
        continue;
      }
      seen.set(key,found.length);
      found.push({food:normalized,rank});
    }
  }
  if(query)found.sort((a,b)=>b.rank-a.rank
    ||(sourceRank[a.food.source]??3)-(sourceRank[b.food.source]??3)
    ||a.food.name.localeCompare(b.food.name));
  return found.slice(0,70).map(x=>x.food);
}
// Keep the final ranked list stable, but do not let a stalled provider
// prevent another provider's useful results from appearing indefinitely.
function withSearchDeadline(run,ms,signal){
 if(signal?.aborted)return Promise.reject(Error('Food search cancelled.'));
 const controller=new AbortController();
 let timer,cancel;
 const expired=new Promise((_,reject)=>{
  cancel=()=>{controller.abort();reject(Error('Food search cancelled.'));};
  signal?.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>{controller.abort();reject(Error('Food source took too long to respond.'));},ms);
 });
 return Promise.race([Promise.resolve().then(()=>{if(controller.signal.aborted)throw Error('Food search cancelled.');return run(controller.signal)}),expired])
  .finally(()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel)});
}
export async function searchAllFoodCatalog(query,{
  supabaseClient,searchPackaged=searchFoodCatalog,onResults,onDiagnostics,backendTimeoutMs=18000,packagedTimeoutMs=12000,signal
}={}){
  const value=String(query||'').trim();
  if(signal?.aborted)throw Error('Food search cancelled.');
  if(value.length<2)throw new Error('Enter at least two characters.');
  const groups={usda:[],openfoodfacts:[],fatsecret:[]};
  const states={usda:'not_configured',fatsecret:'not_configured',packaged:'unavailable'};
  let successes=0;
  const errors=[];
  const backend=async signal=>{
    if(!supabaseClient||typeof navigator!=='undefined'&&navigator.onLine===false)return;
    const {data,error}=await supabaseClient.functions.invoke('nutrition-search',{body:{query:value},signal});
    if(signal.aborted)return;
    if(error)throw error;
    if(!data||typeof data!=='object'||!data.providers)throw Error('Nutrition search service response invalid.');
    groups.usda=Array.isArray(data.usda)?data.usda.filter(food=>food?.source==='usda'&&typeof food.can_log==='boolean'):[];
    // Search results remain previews until complete serving details are loaded.
    // Device-only logging is enforced separately from provider search.
    groups.fatsecret=Array.isArray(data.fatsecret)
      ?data.fatsecret.filter(food=>food.source==='fatsecret'&&food.can_log===false):[];
    states.usda=String(data.providers.usda||'unavailable');
    states.fatsecret=String(data.providers.fatsecret||'unavailable');
    if(states.usda==='ok'||states.fatsecret==='ok')successes++;
  };
  const packaged=async signal=>{
    const foods=await searchPackaged(planFoodSearch(value).providerQuery,{signal});
    if(signal.aborted)return;
    groups.openfoodfacts=Array.isArray(foods)?foods:[];
    states.packaged='ok';
    successes++;
  };
  // A single sorted batch protects users from moving cards under their finger.
  const settled=await Promise.allSettled([withSearchDeadline(backend,backendTimeoutMs,signal),withSearchDeadline(packaged,packagedTimeoutMs,signal)]);
  if(signal?.aborted)throw Error('Food search cancelled.');
  if(settled[0].status==='rejected'){errors.push(settled[0].reason);states.usda='unavailable';states.fatsecret='unavailable';}
  if(settled[1].status==='rejected'){errors.push(settled[1].reason);states.packaged='unavailable';}
  const foods=mergeFoodResults(groups,value);
  const plan=planFoodSearch(value);
  const itemMatches=plan.restaurant&&plan.itemTerms.length>0
    ?foods.some(food=>plan.itemTerms.every(term=>rankFoodMatch(food,{
      ...plan,restaurant:'',normalized:term
    })>=0)):false;
  const diagnostic={
    ...states,restaurant:plan.restaurant,broadened:Boolean(plan.broadened&&!itemMatches),
    hasMatches:foods.length>0,
  };
  if(typeof onDiagnostics==='function')onDiagnostics(diagnostic);
  if(foods.length||successes){
    if(typeof onResults==='function')onResults(foods);
    return foods;
  }
  throw new Error(errors[0]?.message||'Food search unavailable. Saved and custom foods still work.');
}
