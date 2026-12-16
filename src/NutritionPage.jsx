import {diaryBaseRevision} from './offlineDiaryRevision.js';
import {useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from './supabase';
import {confirmWorkset,promptWorkset} from './worksetDialogs';
import {readOfflineState,writeOfflineState,upsertOfflineFirst,offlineUuid,syncOfflineQueue,getPendingOfflineCount,isOnline,queueUpserts,pendingUpsertsForTable,refreshOfflineQueue,readOwnedRecoveryQueue,inspectDiaryConflict,resolveDiaryConflict} from './offline';
import {NUTRITION_DEFAULTS,MEALS,dateKey,round1,nonnegative,multipliedNutrients,makeFoodEntry,makeWaterEntry,summarizeDay,nutrientSum,nutritionHistory,recipePerServing,foodForPortion,needsNutritionReview,broaderFoodSearch,servingAmountLabel,servingChoices,hasMassServing,servingMassGrams,preferredServing,repeatMealEntries,repeatDayFoodEntries,mergeNutritionRows} from './nutritionModel';
import {lookupFoodBarcode} from './nutritionCatalog';
import {isDeviceNutrition,deviceNutritionDailyPending,saveDeviceNutrition,withDeviceNutrition,withoutDeviceNutrition} from './deviceNutrition.js';
import {cachedOtherDeviceNutrition,syncDeviceNutrition} from './deviceNutritionSync.js';
import {normalizeFatSecretBarcode,expandUpce} from '../supabase/functions/nutrition-search/fatSecretPremier.js';
import {mergeTodayIntoDiary,nutritionDayConfirmed} from './todayDashboard.js';
import {searchAllFoodCatalog,foodSourceLabel,matchingPersonalFoods} from './nutritionMultiSearch';
import {planFoodSearch} from '../supabase/functions/nutrition-search/foodSearchPlan.js';
import {ACTIVITY_LABELS,WEIGHT_GOALS,cmToHeight,heightFeetInchesToCm,estimateNutritionTargets} from './nutritionCalculator.js';
import './nutrition.css';

const makeState=()=>({preferences:{...NUTRITION_DEFAULTS},foods:[],entries:[],water:[]});
const CACHE_KEY='nutrition-hydration-v1';
const buckets={preferences:'preferences',foods:'foods',entries:'entries',water:'water'};
const tables={preferences:'nutrition_preferences',foods:'nutrition_foods',entries:'nutrition_entries',water:'hydration_entries'};
const fmt=value=>round1(value).toLocaleString(undefined,{maximumFractionDigits:1});
const validNumber=(value,max=100000)=>Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=max;
const dayShift=(date,days)=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+days);return dateKey(d)};
const cacheFor=id=>{if(!id)return makeState();const cached=readOfflineState(id,CACHE_KEY,null);const full={...makeState(),partial:!cached,...cached};return withDeviceNutrition(mergePendingNutrition(mergeTodayIntoDiary(full,readOfflineState(id,'today-nutrition-summary-v1',null),dateKey()),id),id)};
const updated=(rows,row)=>[row,...(rows||[]).filter(item=>item.id!==row.id)];
function mergePendingNutrition(state,userId){
  if(!userId)return state
  let next=state
  for(const [bucket,table] of Object.entries(tables)){
    const queued=pendingUpsertsForTable(userId,table)
    if(!queued.length)continue
    next={...next,[bucket]:bucket==='preferences'?{...next.preferences,...queued.at(-1)}:queued.reduce((rows,row)=>updated(rows,row),next[bucket])}
  }
  return next
}
const emptyFields=()=>({name:'',brand:'',serving_label:'1 serving',calories:'',protein_g:'',carbs_g:'',fat_g:''});
const cleanFood=(food,userId,id=offlineUuid())=>({
  id,user_id:userId,name:String(food.name||'').trim().slice(0,180),brand:String(food.brand||'').slice(0,120),
  serving_label:String(food.serving_label||'1 serving').slice(0,120),serving_grams:food.serving_grams||null,
  barcode:String(food.barcode||''),source:String(food.source||'manual').slice(0,36),
  source_id:String(food.source_id||'').slice(0,100),
  calories:round1(food.calories),protein_g:round1(food.protein_g),carbs_g:round1(food.carbs_g),fat_g:round1(food.fat_g),
  ...(isDeviceNutrition(food)?{device_only:true,serving_id:food.serving_id||null}:{}),
  is_recipe:Boolean(food.is_recipe),is_favorite:true,ingredients:food.ingredients||[],
  deleted_at:null,created_at:new Date().toISOString(),updated_at:new Date().toISOString()
});
const asFood=row=>({...row,quantity:1,can_log:!needsNutritionReview(row),validation_warning:needsNutritionReview(row)?'Previously logged nutrition values are inconsistent; verify against a reliable source.':'',...Object.fromEntries(['calories','protein_g','carbs_g','fat_g'].map(field=>[field,nonnegative(row[field])/Math.max(0.001,Number(row.quantity)||1)]))});
const describeConflict=(row,table)=>!row?'Record is missing':[
  row.deleted_at?'Removed entry':null,row.entry_date||null,row.meal||null,
  table==='hydration_entries'?fmt(row.amount_oz)+' oz water':row.name||'Food',
  table==='hydration_entries'?null:fmt(row.calories)+' kcal · P '+fmt(row.protein_g)+' / C '+fmt(row.carbs_g)+' / F '+fmt(row.fat_g)+' g',
  row.serving_label||null,row.updated_at?'Updated '+new Date(row.updated_at).toLocaleString():null
].filter(Boolean).join(' · ');
const validCustom=fields=>String(fields.name||'').trim()&&['calories','protein_g','carbs_g','fat_g'].every(key=>validNumber(fields[key],50000));

function ProgressMetric({label,value,goal,unit='',primary=false,unknown=false}){
  const limit=Math.max(0,Number(goal)||0);
  const pct=!unknown&&limit>0?Math.min(100,Math.round(nonnegative(value)/limit*100)):0;
  return <div className={'nutrient-meter'+(primary?' is-emphasized':'')}>
    <div className="nutrient-meter-label"><span>{label}</span><strong>{unknown?'—':fmt(value)} <small>/ {fmt(goal)}{unit?' '+unit:''}</small></strong></div>
    <div className="nutrient-meter-track" role="progressbar" aria-label={label} aria-valuemin="0" aria-valuemax={Math.max(1,limit)} aria-valuenow={unknown?undefined:Math.min(nonnegative(value),Math.max(1,limit))} aria-valuetext={unknown?'Total not available':undefined}>
      <div style={{width:pct+'%'}}/>
    </div>
  </div>;
}
export function NutritionTodayCard({session,onOpen}){
  const userId=session?.user?.id;
  const [today,setToday]=useState(()=>summarizeDay(cacheFor(userId).entries,cacheFor(userId).water,dateKey(),cachedOtherDeviceNutrition(userId)));
  const [prefs,setPrefs]=useState(()=>cacheFor(userId).preferences);
  useEffect(()=>{
    const refresh=()=>{
      const data=cacheFor(userId);
      setToday(summarizeDay(data.entries,data.water,dateKey(),cachedOtherDeviceNutrition(userId)));
      setPrefs(data.preferences||NUTRITION_DEFAULTS);
    };
    refresh();
    window.addEventListener('workset:nutrition-change',refresh);
    return ()=>window.removeEventListener('workset:nutrition-change',refresh);
  },[userId]);
  if(!userId)return null;
  const mode=prefs.mode||'calories';
  return <button type="button" className="nutrition-today-card" onClick={onOpen}>
    <span className="nutrition-today-copy"><small>NUTRITION & HYDRATION</small><strong>Food & water</strong>
      <span>{mode==='macros'?'Protein '+fmt(today.protein_g)+' g · Carbs '+fmt(today.carbs_g)+' g · Fat '+fmt(today.fat_g)+' g'
        :fmt(today.calories)+' / '+fmt(prefs.calorie_goal)+' kcal'}<br/>Water {fmt(today.water_oz)} / {fmt(prefs.water_goal_oz)} oz</span>
    </span><span className="nutrition-card-chevron" aria-hidden="true">›</span>
  </button>;
}
async function readAll(table,userId,order){
  const rows=[];
  for(let offset=0;offset<10000;offset+=500){
    const reply=await supabase.from(table).select('*').eq('user_id',userId)
      .order(order,{ascending:false}).range(offset,offset+499);
    if(reply.error)throw reply.error;
    rows.push(...(reply.data||[]));
    if((reply.data||[]).length<500)return rows;
  }
  throw new Error('Food history is too large to load in one view. Contact support.');
}

export default function NutritionPage(props){
  // Mount fresh state before effects can read or write a different account's cache.
  return <AccountNutritionPage key={props.session?.user?.id||'signed-out'} {...props}/>;
}
function AccountNutritionPage({session,onBack,initialView='log'}){
  const userId=session?.user?.id||null;
  const activeUser=useRef(userId);activeUser.current=userId;
  useEffect(()=>{activeUser.current=userId;return()=>{activeUser.current=null}},[userId]);
  const [data,setData]=useState(()=>cacheFor(userId));
  const [remoteDeviceDays,setRemoteDeviceDays]=useState(()=>cachedOtherDeviceNutrition(userId));
  const [deviceSyncNotice,setDeviceSyncNotice]=useState('');
  useEffect(()=>{
    if(!userId)return;
    let live=true;
    const refresh=async()=>{
      const result=await syncDeviceNutrition(supabase,userId,{canWrite:()=>live&&activeUser.current===userId});
      if(!live||activeUser.current!==userId)return;
      setRemoteDeviceDays(result.remote||[]);
      let pending=false;try{pending=deviceNutritionDailyPending(userId).length>0}catch{pending=true}
      setDeviceSyncNotice(pending?(result.error?'Daily totals not synced. Individual history remains saved here.':'Daily totals waiting to sync.'):'');
    };
    refresh();
    for(const event of ['online','workset:device-nutrition-change'])window.addEventListener(event,refresh);
    return()=>{live=false;for(const event of ['online','workset:device-nutrition-change'])window.removeEventListener(event,refresh)};
  },[userId]);
  const dataRef=useRef(data);dataRef.current=data;
  const [goals,setGoals]=useState(()=>({...NUTRITION_DEFAULTS,...cacheFor(userId).preferences}));
  const [heightEntry,setHeightEntry]=useState(()=>cmToHeight(cacheFor(userId).preferences?.height_cm));
  const [weightForEstimate,setWeightForEstimate]=useState(()=>String(cacheFor(userId).preferences?.estimate_weight_lb||''));
  const [trackedWeight,setTrackedWeight]=useState(null);
  const [estimatePreview,setEstimatePreview]=useState(null);
  const [estimateError,setEstimateError]=useState('');
  const [date,setDate]=useState(()=>dateKey());
  const [notice,setNotice]=useState('');
  const [conflictOps,setConflictOps]=useState([]);
  const [conflictReview,setConflictReview]=useState(null);
  const [conflictBusy,setConflictBusy]=useState(false);
  useEffect(()=>{
    let live=true;
    setConflictOps([]);setConflictReview(null);setConflictBusy(false);
    const load=async()=>{
      try{
        const ops=await readOwnedRecoveryQueue(userId);
        if(live&&activeUser.current===userId)setConflictOps(ops.filter(op=>op.userId===userId&&op.needsReview&&['nutrition_entries','nutrition_foods','hydration_entries'].includes(op.table)));
      }catch{}
    };
    void load();
    window.addEventListener('workset:offline-change',load);
    return()=>{live=false;window.removeEventListener('workset:offline-change',load)};
  },[userId]);
  const openConflict=async id=>{
    setConflictBusy(true);setConflictReview(null);
    try{
      const review=await inspectDiaryConflict(supabase,userId,id);
      if(activeUser.current===userId)setConflictReview(review);
    }catch(error){if(activeUser.current===userId)setNotice(error.message)}
    finally{if(activeUser.current===userId)setConflictBusy(false)}
  };
  const chooseConflict=async choice=>{
    const review=conflictReview;
    if(!review||conflictBusy||activeUser.current!==userId)return;
    setConflictBusy(true);
    try{
      const outcome=await resolveDiaryConflict(supabase,{userId,review,choice,persistAccountVersion:({table,id,row})=>{
        if(activeUser.current!==userId)return false;
        const bucket=Object.keys(tables).find(key=>tables[key]===table);
        if(!bucket||bucket==='preferences')return false;
        const patch=rows=>row?updated(rows,row):(rows||[]).filter(item=>item.id!==id);
        const next={...dataRef.current,[bucket]:patch(dataRef.current[bucket])};
        // Update both nutrition caches before removing the pending operation.
        const daily=readOfflineState(userId,'today-nutrition-summary-v1',null);
        if(daily&&bucket!=='foods'){
          const nextDaily={...daily,[bucket]:patch(daily[bucket]).filter(item=>item.entry_date===daily.day)};
          if(!writeOfflineState(userId,'today-nutrition-summary-v1',nextDaily))return false;
        }
        if(!writeOfflineState(userId,CACHE_KEY,withoutDeviceNutrition(next)))return false;
        ++newest.current;dataRef.current=next;setData(next);return true;
      }});
      if(activeUser.current!==userId)return;
      setConflictReview(null);
      setNotice(outcome.queued?'Your device version is saved for conditional sync.':'Kept the account version.');
      window.dispatchEvent(new Event('workset:retry-offline-sync'));
      const syncResult=await syncOfflineQueue(supabase,userId);
      if(activeUser.current===userId&&syncResult.error?.code==='WORKSET_REPLAY_CONFLICT')setNotice('A version changed again. Review the remaining saved edits.');
      if(activeUser.current===userId)window.dispatchEvent(new Event('workset:offline-synced'));
    }catch(error){if(activeUser.current===userId){setConflictReview(null);setNotice(error.message)}}
    finally{if(activeUser.current===userId)setConflictBusy(false)}
  };

  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(()=>isOnline());
  const [view,setView]=useState(initialView==='goals'?'goals':'log');
  const [search,setSearch]=useState('');
  const [results,setResults]=useState([]);
  const [providerSuggestions,setProviderSuggestions]=useState([]);
  const lastOfflineSave=useRef(false);
  const [searching,setSearching]=useState(false);
  const [selectedFood,setSelectedFood]=useState(null);
  const [selectedMeal,setSelectedMeal]=useState(()=>{
    try{const remembered=localStorage.getItem('workset:nutrition:meal:'+userId);
      return MEALS.includes(remembered)?remembered:'Breakfast';}catch{return 'Breakfast'}
  });
  const [lastLoggedMeal,setLastLoggedMeal]=useState('');
  const [portionChoice,setPortionChoice]=useState('default');
  const [customGrams,setCustomGrams]=useState('100');
  const [servings,setServings]=useState('1');
  const [editEntry,setEditEntry]=useState(null);
  const [waterAmount,setWaterAmount]=useState('');
  const [editingWater,setEditingWater]=useState(null);
  const [barcode,setBarcode]=useState('');
  const [scanning,setScanning]=useState(false);
  const [custom,setCustom]=useState(emptyFields);
  const [recipeName,setRecipeName]=useState('');
  const [recipeServings,setRecipeServings]=useState('1');
  const [recipeIngredients,setRecipeIngredients]=useState([]);
  const [ingredient,setIngredient]=useState(emptyFields);
  const [ingredientQty,setIngredientQty]=useState('1');
  const videoRef=useRef(null);
  const newest=useRef(0);
  const searchRequest=useRef(0);
  const searchController=useRef(null);
  const cancelSearch=()=>{++searchRequest.current;searchController.current?.abort();searchController.current=null;};
  useEffect(()=>()=>{++searchRequest.current;searchController.current?.abort();},[]);
  const foodDetailsRequest=useRef(0);
  const [verifyingFood,setVerifyingFood]=useState(false);
  const searchInputRef=useRef(null);
  const selectionRef=useRef(null);
  const diaryRef=useRef(null);
  const goalsSectionRef=useRef(null);
  const [resultsQuery,setResultsQuery]=useState('');
  const [visibleResults,setVisibleResults]=useState(8);

  useEffect(()=>{
    const cached=cacheFor(userId);
    dataRef.current=cached;
    setData(cached);
    setGoals({...NUTRITION_DEFAULTS,...cached.preferences});
    setHeightEntry(cmToHeight(cached.preferences?.height_cm));
    setWeightForEstimate(String(cached.preferences?.estimate_weight_lb||''));
    setEstimatePreview(null);setEstimateError('');setTrackedWeight(null);
    cancelSearch();setSearching(false);
    try{const last=localStorage.getItem('workset:nutrition:meal:'+userId);
      setSelectedMeal(MEALS.includes(last)?last:'Breakfast')}catch{setSelectedMeal('Breakfast')}
    setLastLoggedMeal('');
    setNotice('');setSelectedFood(null);setEditEntry(null);setResults([]);setResultsQuery('');
  },[userId]);
  useEffect(()=>{
    if(!userId)return;
    writeOfflineState(userId,CACHE_KEY,withoutDeviceNutrition(data));
    try{window.dispatchEvent(new Event('workset:nutrition-change'))}catch{}
  },[data,userId]);
  useEffect(()=>{
    if(!userId)return;
    let cancelled=false;
    const sync=async()=>{
      await refreshOfflineQueue();
      if(cancelled||activeUser.current!==userId)return;
      const pending=mergePendingNutrition(dataRef.current,userId);
      if(pending!==dataRef.current){dataRef.current=pending;setData(pending);setGoals({...NUTRITION_DEFAULTS,...pending.preferences})}
      if(!isOnline()){setLoading(false);return;}
      const sequence=++newest.current;
      setLoading(true);
      try{
        const before=Object.fromEntries(Object.entries(tables).map(([bucket,table])=>[bucket,pendingUpsertsForTable(userId,table)]));
        if(getPendingOfflineCount(userId)>0){
          const flushed=await syncOfflineQueue(supabase,userId);
          if(flushed.pending>0)throw new Error('Some offline entries are still waiting to sync.');
        }
        const fetchedAt=Date.now();
        const [prefs,foods,entries,water]=await Promise.all([
          supabase.from(tables.preferences).select('*').eq('user_id',userId).maybeSingle(),
          readAll(tables.foods,userId,'updated_at'),
          readAll(tables.entries,userId,'entry_date'),
          readAll(tables.water,userId,'entry_date')
        ]);
        if(prefs.error)throw prefs.error;
        await refreshOfflineQueue();
        if(cancelled||sequence!==newest.current||activeUser.current!==userId)return;
        const pendingRows=bucket=>[...before[bucket],...pendingUpsertsForTable(userId,tables[bucket])];
        const pendingPref=pendingRows('preferences').at(-1);
        const remotePref=prefs.data?.user_id===userId?prefs.data:{...NUTRITION_DEFAULTS};
        const preferences=pendingPref&&!(Date.parse(remotePref.updated_at||'')>Date.parse(pendingPref.updated_at||''))?{...remotePref,...pendingPref}:remotePref;
        const merged=withDeviceNutrition({preferences,
          foods:mergeNutritionRows(userId,foods,pendingRows('foods')),
          entries:mergeNutritionRows(userId,entries,pendingRows('entries')),
          water:mergeNutritionRows(userId,water,pendingRows('water')),fetchedAt,partial:false},userId);
        dataRef.current=merged;
        setData(merged);setGoals({...NUTRITION_DEFAULTS,...merged.preferences});
        setHeightEntry(cmToHeight(merged.preferences?.height_cm));
        setWeightForEstimate(String(merged.preferences?.estimate_weight_lb||''));
        setNotice('');
      }catch(error){
        if(!cancelled&&activeUser.current===userId)
          setNotice('Saved records remain on this device. '+(error?.message||'Could not refresh right now.'));
      }finally{if(!cancelled&&activeUser.current===userId)setLoading(false)}
    };
    sync();
    window.addEventListener('online',sync);
    window.addEventListener('workset:offline-synced',sync);
    return ()=>{cancelled=true;window.removeEventListener('online',sync);
      window.removeEventListener('workset:offline-synced',sync)};
  },[userId]);

  // Reuse the most recent WorkSet bodyweight measurement; never infer weight
  // from strength sets or training history. The cached measurement works offline.
  useEffect(()=>{
    if(!userId)return;
    let cancelled=false;
    const fallback=readOfflineState(userId,'training-tools-data',null)?.measurements||[];
    const recent=fallback.filter(x=>Number(x.bodyweight)>0)
      .sort((a,b)=>String(b.measured_on).localeCompare(String(a.measured_on)))[0];
    if(recent)setTrackedWeight({value:Number(recent.bodyweight),date:recent.measured_on});
    if(isOnline()){
      supabase.from('body_measurements').select('bodyweight,measured_on')
        .eq('user_id',userId).not('bodyweight','is',null)
        .order('measured_on',{ascending:false}).limit(1).maybeSingle()
        .then(({data,error})=>{
          if(!cancelled&&!error&&Number(data?.bodyweight)>0)
            setTrackedWeight({value:Number(data.bodyweight),date:data.measured_on});
        }).catch(()=>{});
    }
    return ()=>{cancelled=true};
  },[userId]);
  useEffect(()=>{
    if(view!=='goals'||initialView!=='goals')return;
    const id=requestAnimationFrame(()=>goalsSectionRef.current?.scrollIntoView({block:'start'}));
    return ()=>cancelAnimationFrame(id);
  },[view,initialView]);

  const save=async(bucket,row,observedRow=null)=>{
    if(!userId)return false;
    // Invalidate server reads already in flight before an edit begins. A
    // late snapshot must not replace newer locally saved food or water.
    ++newest.current;
    const table=tables[bucket],id=bucket==='preferences'?'user_id':'id';
    const payload={...row,user_id:userId,updated_at:new Date().toISOString()};
    if(isDeviceNutrition(payload)){
      try{
        if(activeUser.current!==userId)throw Error('Account changed. Nothing was saved.');
        saveDeviceNutrition(userId,[{bucket,row:payload}]);
        ++newest.current;
        const next=withDeviceNutrition(dataRef.current,userId);
        dataRef.current=next;setData(next);
        lastOfflineSave.current=true;
        setNotice('✓ Saved on this device. Only daily totals and food IDs sync to your account.');
        return true;
      }catch(error){setNotice('Not saved: '+error.message);return false;}
    }
    const baseRevision=id==='id'?diaryBaseRevision(observedRow):null;
    const response=await upsertOfflineFirst(supabase,{userId,table,payload,onConflict:id,baseRevision,
      dedupeKey:'nutrition:'+table+':'+(payload.id||userId)});
    if(response.error){setNotice('Not saved: '+response.error.message);return false}
    lastOfflineSave.current=Boolean(response.offline);
    if(activeUser.current!==userId)return false;
    // A refresh may have started during the save; invalidate it too before
    // recording the latest confirmed or durably queued local edit.
    ++newest.current;
    // Persist the complete updated state synchronously before announcing
    // success: users can switch screens/reload immediately after saving.
    // This also protects all nutrition edits, not just profile settings.
    const previous=dataRef.current;
    const nextState={...previous,
      [bucket]:bucket==='preferences'?payload:updated(previous[bucket],payload)
    };
    dataRef.current=nextState;
    writeOfflineState(userId,CACHE_KEY,withoutDeviceNutrition(nextState));
    setData(nextState);
    setNotice(response.conflict?'Another device changed this entry. Your edit is preserved locally for review.':response.offline?'✓ Saved on this device. It will sync when you reconnect.':'✓ Saved to your account.');
    return true;
  };
  useEffect(()=>{
    if(!userId||!MEALS.includes(selectedMeal))return;
    try{localStorage.setItem('workset:nutrition:meal:'+userId,selectedMeal)}catch{}
  },[selectedMeal,userId]);
  useEffect(()=>{
    if(view!=='search'||selectedFood)return;
    const frame=requestAnimationFrame(()=>searchInputRef.current?.focus({preventScroll:true}));
    return ()=>cancelAnimationFrame(frame);
  },[view]);
  const prefs={...NUTRITION_DEFAULTS,...data.preferences};
  const today=useMemo(()=>summarizeDay(data.entries,data.water,date,remoteDeviceDays),[data.entries,data.water,date,remoteDeviceDays]);
  const dayFood=useMemo(()=>data.entries.filter(row=>row.entry_date===date&&!row.deleted_at)
    .sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))),[data.entries,date]);
  const dayWater=useMemo(()=>data.water.filter(row=>row.entry_date===date&&!row.deleted_at)
    .sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))),[data.water,date]);
  const dayConfirmed=nutritionDayConfirmed(data,date);
  // Do not label an unconfirmed empty diary as zero. Local entries remain
  // usable and visible, with an explicit partial-data note.
  const otherDayRows=remoteDeviceDays.filter(row=>row.entry_date===date);
  const otherDayCount=otherDayRows.reduce((n,row)=>n+Number(row.entry_count),0);
  const otherDayTotals=nutrientSum(otherDayRows);
  const unknownFood=isOnline()&&!dayConfirmed&&!dayFood.length&&!otherDayCount;
  const unknownWater=isOnline()&&!dayConfirmed&&!dayWater.length;
  const favoriteFoods=useMemo(()=>data.foods.filter(row=>!row.deleted_at&&row.is_favorite)
    .sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at))),[data.foods]);
  const recentFoods=useMemo(()=>{
    const seen=new Set();
    return [...data.entries].filter(row=>!row.deleted_at).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))
      .filter(row=>{const key=row.name+'|'+row.brand;if(seen.has(key))return false;seen.add(key);return true})
      .slice(0,12).map(row=>({...asFood({...row,id:row.food_id}),last_quantity:row.quantity,recent:true}));
  },[data.entries]);
  const personalSearchMatches=useMemo(()=>matchingPersonalFoods(data.foods,recentFoods,search),[data.foods,recentFoods,search]);
  const history=useMemo(()=>nutritionHistory(data.entries,data.water,date,30,remoteDeviceDays),[data.entries,data.water,date,remoteDeviceDays]);
  const history7=history.slice(-7),last30=history;
  const avg=rows=>rows.length?Math.round(rows.reduce((s,r)=>s+r.calories,0)/rows.length):0;
  const selectedOptions=servingChoices(selectedFood);
  const massServing=hasMassServing(selectedFood);
  const currentPortion=portionChoice==='custom'?{label:customGrams+' g',grams:Number(customGrams)}:
    portionChoice==='default'?{label:selectedFood?.serving_label,grams:selectedFood?.serving_grams}:
    selectedOptions.find((item,index)=>String(index)===portionChoice);
  const selectedForLog=useMemo(()=>{
    if(!selectedFood)return null;
    if(portionChoice==='default')return selectedFood;
    if(!massServing||!currentPortion?.grams)return null;
    try{return foodForPortion({...selectedFood,serving_grams:servingMassGrams(selectedFood)},currentPortion)}catch{return null}
  },[selectedFood,portionChoice,customGrams]);
  const selectedTotals=selectedForLog&&Number.isFinite(Number(servings))&&Number(servings)>0&&Number(servings)<=1000?
    multipliedNutrients(selectedForLog,servings):null;
  const broaderQuery=broaderFoodSearch(search);
  const restaurantPlan=planFoodSearch(resultsQuery||search);
  const searchRestaurantOnly=Boolean(resultsQuery&&!selectedFood&&!searching&&results.length===0&&restaurantPlan.restaurant&&restaurantPlan.itemTerms.length);
  const totalUsdaGrams=hasMassServing(selectedForLog)&&Number.isFinite(Number(servings))&&Number(servings)>0
    ?servingMassGrams(selectedForLog)*Number(servings):0;
  const selectFood=(food)=>{
    const token=++foodDetailsRequest.current;
    searchInputRef.current?.blur();
    setSelectedFood(needsNutritionReview(food)?{...food,can_log:false,validation_warning:food.validation_warning||'Nutrition values conflict with the listed portion. Verify the original label.'}:food);setEditEntry(null);setServings(food.recent?String(food.last_quantity||1):'1');
    setPortionChoice(food.recent?'default':preferredServing(food));setCustomGrams('100');setNotice('');
    const usdaId=String(food?.source_id||'');
    if(food?.source==='fatsecret'&&food.details_available===true&&food.can_log===false&&isOnline()){
      setVerifyingFood(true);
      supabase.functions.invoke('nutrition-search',{body:{action:'fatsecret_details',foodId:usdaId}})
        .then(({data,error})=>{
          if(token!==foodDetailsRequest.current||activeUser.current!==userId)return;
          if(!error&&data?.food?.source==='fatsecret'&&data.food.device_only===true&&data.food.can_log===true&&String(data.food.source_id)===usdaId&&!needsNutritionReview(data.food)){
            setSelectedFood(data.food);setPortionChoice('default');
          }else setNotice('Complete serving information is unavailable. Please try again or choose another food.');
        }).catch(()=>{if(token===foodDetailsRequest.current)setNotice('Food serving details could not load.')})
        .finally(()=>{if(token===foodDetailsRequest.current)setVerifyingFood(false)});
    }else if(!food.recent&&food?.source==='usda'&&/^[0-9]{1,12}$/.test(usdaId)&&isOnline()){
      setVerifyingFood(true);
      supabase.functions.invoke('nutrition-search',{body:{action:'details',fdcId:usdaId}})
        .then(({data,error})=>{
          if(token!==foodDetailsRequest.current||activeUser.current!==userId)return;
          if(!error&&data?.food?.source==='usda'&&String(data.food.source_id)===usdaId){
            setSelectedFood(data.food);
            setPortionChoice(preferredServing(data.food));
          }else setNotice('Using available USDA search information. Verify the serving label before logging.');
        })
        .catch(()=>{if(token===foodDetailsRequest.current)setNotice('USDA serving details could not load. Use the listed gram amount.')})
        .finally(()=>{if(token===foodDetailsRequest.current)setVerifyingFood(false)});
    }else setVerifyingFood(false);
    requestAnimationFrame(()=>selectionRef.current?.scrollIntoView({block:'nearest',behavior:'smooth'}));
  };
  useEffect(()=>{
    setProviderSuggestions([]);
    const query=search.trim();
    if(view!=='search'||selectedFood||searching||results.length||resultsQuery||query.length<3||query.length>80||!isOnline())return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const reply=await supabase.functions.invoke('nutrition-search',{body:{action:'fatsecret_autocomplete',query},signal:controller.signal});
        if(controller.signal.aborted||activeUser.current!==userId||reply.error)return;
        if(Array.isArray(reply.data?.suggestions))setProviderSuggestions(reply.data.suggestions.filter(item=>typeof item==='string'&&item.trim()&&item.length<=80).slice(0,4));
      }catch{}
    },700);
    return()=>{clearTimeout(timer);controller.abort()};
  },[userId,search,view,selectedFood,searching,results.length,resultsQuery]);
  const changeSearch=value=>{
    ++foodDetailsRequest.current;
    cancelSearch(); // abort and invalidate superseded searches
    setSearch(value);setResults([]);setResultsQuery('');setSelectedFood(null);
    setEditEntry(null);setVisibleResults(8);setSearching(false);setVerifyingFood(false);setNotice('');
  };
  const addFood=async()=>{
    if(!selectedForLog||selectedForLog.can_log===false||busy||verifyingFood)return;
    if(needsNutritionReview(selectedForLog)){
      setNotice('Nutrition values conflict with the listed portion or macros. Choose another result or enter a verified custom food.');
      return;
    }
    setBusy(true);
    try{
      const row=makeFoodEntry(selectedForLog,{id:editEntry?.id||offlineUuid(),userId,date,
        meal:selectedMeal,servings,now:editEntry?.created_at||new Date().toISOString()});
      const result=await save('entries',row,editEntry);
      if(result){
        ++foodDetailsRequest.current;setVerifyingFood(false);
        setSelectedFood(null);setEditEntry(null);setServings('1');setView('log');
        setLastLoggedMeal(selectedMeal);
        if(!lastOfflineSave.current)setNotice('');
        requestAnimationFrame(()=>diaryRef.current?.scrollIntoView({block:'start',behavior:'smooth'}));
      }
    }catch(error){setNotice(error.message)}finally{setBusy(false)}
  };
  const remove=async(bucket,row)=>{
    if(!await confirmWorkset('Remove this '+(bucket==='water'?'water entry':bucket==='foods'?'saved food':'food entry')+'?',
      {title:'Remove saved nutrition entry?',confirmLabel:'Remove',cancelLabel:'Keep'}))return;
    await save(bucket,{...row,deleted_at:new Date().toISOString()},row);
  };
  // Changing diary dates must not carry an edit into another day.
  const changeDate=next=>{setEditingWater(null);setWaterAmount('');setEditEntry(null);setSelectedFood(null);++foodDetailsRequest.current;setVerifyingFood(false);setDate(next)};
  const waterSaveLock=useRef(false);
  const saveWater=async(oz=waterAmount)=>{
    if(busy||waterSaveLock.current)return;
    waterSaveLock.current=true;setBusy(true);
    try{
      const row=makeWaterEntry({id:editingWater?.id||offlineUuid(),userId,date:editingWater?.entry_date||date,oz,
        now:editingWater?.created_at||new Date().toISOString()});
      const ok=await save('water',row,editingWater);
      if(ok){setWaterAmount('');setEditingWater(null)}
    }catch(error){setNotice(error.message)}finally{waterSaveLock.current=false;setBusy(false)}
  };
  const savePreferences=async(next=goals,fromEditor=false)=>{
    const keys=['calorie_goal','protein_goal','carbs_goal','fat_goal','water_goal_oz'];
    const maximum={calorie_goal:20000,protein_goal:2000,carbs_goal:3000,fat_goal:2000,water_goal_oz:1000};
    if(!keys.every(key=>validNumber(next[key],maximum[key]))||
      Number(next.calorie_goal)<=0||Number(next.water_goal_oz)<=0){
      setNotice('Goals must be valid positive values (macro targets can be zero).');return;
    }
    const hasHeight=fromEditor&&(heightEntry.feet!==''||heightEntry.inches!=='');
    const height=fromEditor?(hasHeight?heightFeetInchesToCm(heightEntry.feet,heightEntry.inches):null)
      :(next.height_cm??null);
    const age=(next.age_years===null||next.age_years===undefined||next.age_years==='')?null:Number(next.age_years);
    const weight=fromEditor?(weightForEstimate===''?null:Number(weightForEstimate))
      :(next.estimate_weight_lb??null);
    if((hasHeight&&height===null)||
       (height!==null&&(!Number.isFinite(Number(height))||height<90||height>260))||
       (age!==null&&(!Number.isInteger(age)||age<18||age>100))||
       (weight!==null&&(!Number.isFinite(Number(weight))||Number(weight)<45||Number(weight)>800))){
      setNotice('Check height, age and manual bodyweight values before saving.');return;
    }
    const payload={user_id:userId,mode:next.mode==='macros'?'macros':'calories',
      ...Object.fromEntries(keys.map(key=>[key,Number(next[key])])),
      height_cm:height,age_years:age,
      sex_for_estimate:['male','female'].includes(next.sex_for_estimate)?next.sex_for_estimate:null,
      activity_level:ACTIVITY_LABELS[next.activity_level]?next.activity_level:'light',
      weight_goal:WEIGHT_GOALS[next.weight_goal]?next.weight_goal:'maintain',
      estimate_weight_lb:weight,
      goal_source:next.goal_source==='estimate'?'estimate':'manual'};
    const ok=await save('preferences',payload);
    if(ok){setGoals(payload);setEstimatePreview(null)}
  };
  const previewEstimate=()=>{
    setEstimateError('');setEstimatePreview(null);
    const height=heightFeetInchesToCm(heightEntry.feet,heightEntry.inches);
    try{
      const preview=estimateNutritionTargets({
        height_cm:height,age_years:goals.age_years,sex_for_estimate:goals.sex_for_estimate,
        activity_level:goals.activity_level,weight_goal:goals.weight_goal,
        weight_lb:weightForEstimate!==''?Number(weightForEstimate):trackedWeight?.value
      });
      setEstimatePreview(preview);
    }catch(error){setEstimateError(error?.message||'Complete the optional profile to calculate targets.')}
  };
  const startAnother=()=>{
    cancelSearch();setSearching(false);
    ++foodDetailsRequest.current;setVerifyingFood(false);
    setLastLoggedMeal('');setSelectedFood(null);setEditEntry(null);
    setSearch('');setResults([]);setResultsQuery('');setNotice('');setView('search');
  };
  const lookup=async(mode='search',override='')=>{
    if(searching)return;
    cancelSearch();
    const token=searchRequest.current,controller=new AbortController();
    searchController.current=controller;
    const term=String(override||search).trim();
    ++foodDetailsRequest.current;setVerifyingFood(false);
    if(override&&mode==='search')setSearch(term);
    setResults([]);setResultsQuery('');setSelectedFood(null);setEditEntry(null);
    setVisibleResults(8);setSearching(true);setNotice('');
    searchInputRef.current?.blur();
    try{
      if(mode==='barcode'){
        let found;
        try{found=await lookupFoodBarcode(override||barcode,{signal:controller.signal})}
        catch(error){
          if(controller.signal.aborted||/does not match/i.test(error?.message||''))throw error;
          const code=normalizeFatSecretBarcode(override||barcode);
          if(!code||!isOnline())throw error;
          const reply=await supabase.functions.invoke('nutrition-search',{body:{action:'fatsecret_barcode',barcode:code},signal:controller.signal});
          if(reply.error||reply.data?.food?.source!=='fatsecret'||reply.data.food.device_only!==true||reply.data.food.can_log!==true||reply.data.food.barcode!==code||needsNutritionReview(reply.data.food))throw error;
          found=reply.data.food;
        }
        if(token!==searchRequest.current)return;
        setResults([found]);setResultsQuery('Barcode lookup');
        selectFood(found);setView('search');
      }else{
        let diagnostics=null;
        const found=await searchAllFoodCatalog(term,{supabaseClient:supabase,signal:controller.signal,onDiagnostics:value=>{diagnostics=value}});
        if(token!==searchRequest.current)return; // ignore stale responses
        setResults(found);setResultsQuery(term);
        if(found.length&&found[0].cached)setNotice('Showing previously found foods saved on this device. Verify package labels before logging.');
        else if(found.length&&diagnostics&&planFoodSearch(term).restaurant&&diagnostics.fatsecret!=='ok'){
          setNotice('Showing available matching foods. Some food sources are unavailable; restaurant results may be incomplete.');
        }
        else if(!found.length){
          const plan=planFoodSearch(term);
          const limited=diagnostics&&(diagnostics.usda!=='ok'||diagnostics.packaged!=='ok'||(plan.restaurant&&diagnostics.fatsecret!=='ok'));
          setNotice((plan.restaurant&&plan.itemTerms.length
            ?'No matching '+plan.itemTerms.join(' ')+' item found for '+plan.restaurant+'. You can search the restaurant menu more broadly or enter a custom food.'
            :'No closely matching foods found for "'+term+'". Try a simpler food name or enter a custom food.')+(limited?' Some food sources are unavailable; results may be incomplete.':''));
        }
      }
    }catch(error){
      if(token===searchRequest.current){setResults([]);setResultsQuery('');setNotice(error?.message||'Food search unavailable. Enter a custom food.')}
    }finally{if(token===searchRequest.current){searchController.current=null;setSearching(false)}}
  };
  const saveFavorite=async(food)=>{
    if(!food||!food.name||food.can_log===false||needsNutritionReview(food))return;
    const previous=data.foods.find(row=>!row.deleted_at&&row.name===food.name&&row.brand===(food.brand||'')&&
      row.source===String(food.source||'manual')&&row.source_id===String(food.source_id||'')&&row.serving_label===food.serving_label);
    if(previous){setNotice('This food is already in your favorites.');return}
    await save('foods',cleanFood(food,userId));
  };
  const saveCustom=async()=>{
    if(!validCustom(custom)){setNotice('Enter a food name and valid calories/macros.');return}
    const food=cleanFood({...custom,source:'manual'},userId);
    if(await save('foods',food)){setCustom(emptyFields());selectFood(food);setView('search')}
  };
  const addIngredient=(food,qty)=>{
    try{
      if(food?.can_log===false||needsNutritionReview(food))throw new Error('Verify the nutrition label before adding this ingredient.');
      const nutrition=multipliedNutrients(food,qty);
      setRecipeIngredients(items=>[...items,{id:offlineUuid(),name:food.name,quantity:Number(qty),...(isDeviceNutrition(food)?{device_only:true,source:food.source,source_id:food.source_id||'',serving_id:food.serving_id||null}:{}),...nutrition}]);
      setNotice('Ingredient added to recipe.');
    }catch(error){setNotice(error.message)}
  };
  const repeatLock=useRef(false)
  const repeatYesterday=async(meal)=>{
    if(!userId||repeatLock.current||busy)return
    repeatLock.current=true
    setBusy(true)
    try{
      const previousDate=dayShift(date,-1)
      const allMeals=meal===null
      const options={userId,fromDate:previousDate,toDate:date,meal,uuid:offlineUuid}
      const rows=allMeals?repeatDayFoodEntries(dataRef.current.entries,options):repeatMealEntries(dataRef.current.entries,options)
      if(!rows.length){setNotice('No meal to repeat, or this meal already contains food.');return}
      if(rows.some(needsNutritionReview)){setNotice('Review the original meal’s nutrition before repeating it.');return}
      const targetMeals=new Set(rows.map(row=>row.meal))
      if(!await confirmWorkset('Copy '+rows.length+' food '+(rows.length===1?'entry':'entries')+(allMeals?' from yesterday into empty meals? Existing meals and water will stay unchanged.':' from yesterday’s '+meal.toLowerCase()+'?'),{title:allMeals?'Repeat yesterday’s food?':'Repeat yesterday’s meal?',confirmLabel:allMeals?'Repeat food':'Repeat meal',cancelLabel:'Cancel'}))return
      if(activeUser.current!==userId||dataRef.current.entries.some(row=>row.user_id===userId&&row.entry_date===date&&targetMeals.has(row.meal)&&!row.deleted_at)){setNotice('The diary changed. Review it before repeating food.');return}
      ++newest.current
      const localRows=rows.filter(isDeviceNutrition),cloudRows=rows.filter(row=>!isDeviceNutrition(row));
      if(localRows.length){
        saveDeviceNutrition(userId,localRows.map(row=>({bucket:'entries',row})));
        const localState=withDeviceNutrition(dataRef.current,userId);dataRef.current=localState;setData(localState);
      }
      if(cloudRows.length)await queueUpserts(cloudRows.map(payload=>({userId,table:'nutrition_entries',payload,baseRevision:{kind:'insert'},dedupeKey:'nutrition:nutrition_entries:'+payload.id})))
      if(activeUser.current!==userId)return
      ++newest.current
      const next={...dataRef.current,entries:[...new Map([...dataRef.current.entries,...rows].map(row=>[row.id,row])).values()]}
      dataRef.current=next;writeOfflineState(userId,CACHE_KEY,withoutDeviceNutrition(next));setData(next)
      window.dispatchEvent(new Event('workset:nutrition-change'))
      setNotice(localRows.length?'FatSecret entries copied on this device. Other foods will sync.':(allMeals?'Food':'Meal')+' saved on this device. It will sync to your account.')
      if(isOnline()&&cloudRows.length){
        const result=await syncOfflineQueue(supabase,userId)
        if(activeUser.current===userId&&result.pending===0)setNotice(localRows.length?'FatSecret entries saved on this device; other foods synced.':(allMeals?'Food':'Meal')+' saved to your account.')
      }
    }catch(error){if(activeUser.current===userId)setNotice('Could not complete the meal copy. Check the diary before retrying.')}
    finally{repeatLock.current=false;setBusy(false)}
  };
  const saveMeal=async(meal)=>{
    const items=dayFood.filter(row=>row.meal===meal);
    if(!items.length)return;
    if(items.some(needsNutritionReview)){setNotice('Verify the meal’s nutrition before saving it as a reusable meal.');return;}
    const name=await promptWorkset('Name this reusable meal',meal+' meal');
    if(!String(name||'').trim())return;
    const food=cleanFood({...nutrientSum(items),name:String(name).trim(),serving_label:'1 meal',
      source:'meal',is_recipe:true,ingredients:items.map(row=>({
        name:row.name,quantity:row.quantity,...(isDeviceNutrition(row)?{device_only:true,source:row.source,source_id:row.source_id||'',serving_id:row.serving_id||null}:{}),calories:row.calories,
        protein_g:row.protein_g,carbs_g:row.carbs_g,fat_g:row.fat_g
      }))},userId);
    await save('foods',food);
  };
  const saveRecipe=async()=>{
    if(!String(recipeName).trim()){setNotice('Name the recipe.');return}
    try{
      const nutrition=recipePerServing(recipeIngredients,recipeServings);
      const food=cleanFood({name:recipeName,serving_label:'1 recipe serving',source:'recipe',
        is_recipe:true,ingredients:recipeIngredients,...nutrition},userId);
      if(await save('foods',food)){setRecipeName('');setRecipeIngredients([]);setRecipeServings('1');
        selectFood(food);setView('search')}
    }catch(error){setNotice(error.message)}
  };
  useEffect(()=>{
    if(!scanning)return;
    let cancelled=false,stream=null,timer=null;
    const start=async()=>{
      try{
        if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera scanning is not available here. Enter the barcode instead.');
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if(cancelled){stream.getTracks().forEach(track=>track.stop());return}
        const video=videoRef.current;
        if(!video)throw new Error('Camera preview is unavailable.');
        video.srcObject=stream;await video.play();
        const Detector=globalThis.BarcodeDetector||(await import('barcode-detector/ponyfill')).BarcodeDetector;
        if(cancelled)return;
        const detector=new Detector({formats:['ean_13','ean_8','upc_a','upc_e']});
        const scan=async()=>{
          if(cancelled)return;
          try{
            const codes=await detector.detect(video);
            const scanned=codes?.find(code=>/^[0-9]{8,14}$/.test(code.rawValue||''));
            const value=scanned?.format==='upc_e'?expandUpce(scanned.rawValue):scanned?.rawValue;
            if(value){
              if(cancelled)return;
              setBarcode(value);setScanning(false);
              await lookup('barcode',value);
              return;
            }
          }catch(error){if(error?.name==='NotSupportedError'){setNotice('Camera barcode detection is unavailable. Enter the code below.');setScanning(false);return}}
          timer=setTimeout(scan,220);
        };
        scan();
      }catch(error){if(cancelled)return;setNotice(error?.name==='NotAllowedError'||error?.name==='PermissionDeniedError'?'Camera permission is required. Allow Camera in your device or browser settings, or enter the barcode manually.':error?.message||'Camera could not open. Enter the barcode manually.');setScanning(false)}
    };
    start();
    return ()=>{cancelled=true;clearTimeout(timer);
      if(stream)stream.getTracks().forEach(track=>track.stop());
      if(videoRef.current)videoRef.current.srcObject=null};
  },[scanning]);

  if(!userId)return <section className="page-section">Sign in to track nutrition.</section>;
  return <section className="page-section nutrition-page" aria-label="Nutrition and hydration">
    <div className="nutrition-topline"><button type="button" className="secondary-action workset-back-control" onClick={onBack}>← Back</button>
      <span>{loading?'Syncing nutrition…':isOnline()?'Private to your account':'Offline logging available'}</span></div>
    {data.partial&&<p className="helper-text nutrition-cache-note" role="status">{loading?'Loading your diary. Saved entries remain available.':dayConfirmed?'Today’s totals are available; older history may be incomplete.':'Showing available saved entries. Reconnect to load the complete diary.'}</p>}
    {view==='search'?
      <div className="nutrition-search-intro">
        <div><span className="card-label">QUICK FOOD LOG</span><strong>Adding to {selectedMeal}</strong></div>
        <button type="button" onClick={()=>{cancelSearch();setSearching(false);setScanning(false);++foodDetailsRequest.current;setVerifyingFood(false);setSelectedFood(null);setEditEntry(null);setView('log')}}>← Diary</button>
      </div>
    :<>
    <div className="nutrition-hero"><span className="card-label">FOOD & WATER</span><h2>Nutrition & hydration</h2>
      <p>Log meals and water your way. Calories and macros are always saved, even when you change modes.</p>
    </div>
    <div className="nutrition-date-picker"><button type="button" onClick={()=>changeDate(dayShift(date,-1))} aria-label="Previous day">‹</button>
      <label>Tracking date<input type="date" value={date} onChange={e=>changeDate(e.target.value||dateKey())}/></label>
      <button type="button" onClick={()=>changeDate(dayShift(date,1))} aria-label="Next day">›</button>
      <button type="button" className="nutrition-today-jump" onClick={()=>changeDate(dateKey())}>Today</button>
    </div>
    <div className="nutrition-mode" aria-label="Tracking mode">
      <button type="button" className={prefs.mode==='calories'?'active':''} aria-pressed={prefs.mode==='calories'}
        onClick={()=>savePreferences({...prefs,mode:'calories'})}>Calories</button>
      <button type="button" className={prefs.mode==='macros'?'active':''} aria-pressed={prefs.mode==='macros'}
        onClick={()=>savePreferences({...prefs,mode:'macros'})}>Macros</button>
    </div>
    <div className="nutrition-summary">
      {prefs.mode==='calories'?<>
        <div className="nutrition-calorie-hero"><div><small>CALORIES LEFT</small><strong>{unknownFood?'—':fmt(Math.max(0,prefs.calorie_goal-today.calories))}</strong>
          <span>{unknownFood?'Food totals not available yet':fmt(today.calories)+' eaten'} · {fmt(prefs.calorie_goal)} goal</span></div>
          <span className="nutrition-energy-unit">kcal</span></div>
        <ProgressMetric label="Calories" value={today.calories} unknown={unknownFood} goal={prefs.calorie_goal} unit="kcal" primary/>
      </>:<div className="nutrition-calorie-compact">Calories from logged foods <strong>{unknownFood?'—':fmt(today.calories)} kcal</strong></div>}
      <div className="nutrition-macros">
        <ProgressMetric label="Protein" value={today.protein_g} unknown={unknownFood} goal={prefs.protein_goal} unit="g" primary={prefs.mode==='macros'}/>
        <ProgressMetric label="Carbs" value={today.carbs_g} unknown={unknownFood} goal={prefs.carbs_goal} unit="g" primary={prefs.mode==='macros'}/>
        <ProgressMetric label="Fat" value={today.fat_g} unknown={unknownFood} goal={prefs.fat_goal} unit="g" primary={prefs.mode==='macros'}/>
      </div>
    </div>
    <section className="nutrition-water-card"><div className="nutrition-card-heading"><div><span className="card-label">HYDRATION</span>
      <h3>Water <small>{unknownWater?'—':fmt(today.water_oz)} / {fmt(prefs.water_goal_oz)} oz</small></h3></div></div>
      <ProgressMetric label="Daily water" value={today.water_oz} unknown={unknownWater} goal={prefs.water_goal_oz} unit="oz"/>
      <div className="nutrition-water-actions">{[8,12,16,24].map(oz=><button type="button" key={oz} disabled={busy||Boolean(editingWater)}
        onClick={()=>saveWater(oz)}>+ {oz} oz</button>)}</div>
      <form className="nutrition-inline-form" onSubmit={e=>{e.preventDefault();saveWater()}}>
        <label>{editingWater?'Edit water amount':'Custom amount (oz)'}<input type="number" inputMode="decimal" step="0.1" min="0.1" max="256"
          value={waterAmount} onChange={e=>setWaterAmount(e.target.value)} placeholder="Amount in oz"/></label>
        <button type="submit" className="primary-action" disabled={busy}>{editingWater?'Save edit':'Add water'}</button>
        {editingWater&&<button type="button" onClick={()=>{setEditingWater(null);setWaterAmount('')}}>Cancel</button>}
      </form>
      {dayWater.length>0&&<details className="nutrition-water-entries"><summary>Water entries ({dayWater.length})</summary>
        {dayWater.map(row=><div key={row.id}><span>{fmt(row.amount_oz)} oz</span>
          <button type="button" onClick={()=>{setEditingWater(row);setWaterAmount(String(row.amount_oz))}}>Edit</button>
          <button type="button" onClick={()=>remove('water',row)}>Remove</button></div>)}</details>}
    </section>
    </>}

    <div className="nutrition-tabs" role="group" aria-label="Nutrition tools">
      {[['log','Food diary'],['search','Add food'],['saved','Saved'],['recipe','Recipes'],['history','History'],['goals','Goals']].map(([key,label])=>
        <button type="button" key={key} className={view===key?'active':''} aria-pressed={view===key} onClick={()=>{if(key!=='search'){cancelSearch();setSearching(false);setScanning(false);++foodDetailsRequest.current;setVerifyingFood(false)}setNotice('');setView(key)}}>{label}</button>)}
    </div>
    {notice&&<p className="nutrition-status" role="status">{notice}</p>}
    {conflictOps.some(op=>op.userId===userId)&&<section className="nutrition-review-alert" aria-label="Saved edits needing review">
      <strong>Saved edits needing review ({conflictOps.length})</strong>
      <p>Choose which version to keep. Keeping the account version discards this pending device edit; keeping the device version requests a conditional update. Nothing is overwritten automatically.</p>
      {conflictOps.filter(op=>op.userId===userId).map(op=><div key={op.id}>
        <button type="button" disabled={conflictBusy} onClick={()=>openConflict(op.id)}>Review {op.table==='hydration_entries'?fmt(op.payload.amount_oz)+' oz water':op.payload.name||'food entry'}</button>
      </div>)}
      {conflictReview?.local?.user_id===userId&&<div>
        <p><strong>Device version</strong></p>
        <p>{describeConflict(conflictReview.local,conflictReview.table)}</p>
        <p><strong>Account version</strong></p>
        <p>{describeConflict(conflictReview.server,conflictReview.table)}</p>
        {!conflictReview.server&&<p>To keep these details, create a new entry instead of restoring the missing record.</p>}
        <button type="button" disabled={conflictBusy||!conflictReview.server} onClick={()=>chooseConflict('device')}>Keep device version</button>
        <button type="button" disabled={conflictBusy} onClick={()=>chooseConflict('account')}>Keep account version</button>
        <button type="button" disabled={conflictBusy} onClick={()=>setConflictReview(null)}>Review later</button>
      </div>}
    </section>}


    {view==='log'&&<section ref={diaryRef} className="nutrition-food-diary">
      {lastLoggedMeal&&<div className="nutrition-added">
        <strong>✓ Added to {lastLoggedMeal}</strong>
        <div>
          <button type="button" onClick={startAnother}>Add another</button>
          <button type="button" onClick={()=>setLastLoggedMeal('')}>Done</button>
        </div>
      </div>}
      {deviceSyncNotice&&<p className="nutrition-help" role="status">{deviceSyncNotice}</p>}
      {otherDayCount>0&&<div className="nutrition-review-alert"><strong>Food logged on other devices</strong><p>{otherDayCount} entries · {fmt(otherDayTotals.calories)} kcal · P {fmt(otherDayTotals.protein_g)} / C {fmt(otherDayTotals.carbs_g)} / F {fmt(otherDayTotals.fat_g)} g</p><small>Included in daily totals. Original individual FatSecret records remain on the device where they were logged.</small></div>}
      {dayFood.some(isDeviceNutrition)&&<p className="nutrition-provider-attribution"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a> · Individual FatSecret entries are stored on this device.</p>}
      {dayFood.some(needsNutritionReview)&&<p className="nutrition-review-alert" role="status">
        Some earlier food entries have nutrition values that conflict with their listed portions or macros.
        Review them against a trusted source; WorkSet has not changed your recorded history.
      </p>}
      {MEALS.some(meal=>!dayFood.some(row=>row.meal===meal)&&data.entries.some(row=>row.user_id===userId&&!row.deleted_at&&row.meal===meal&&row.entry_date===dayShift(date,-1)))&&<div className="nutrition-copy-day"><button type="button" className="wide-button" disabled={busy} onClick={()=>repeatYesterday(null)}>Repeat yesterday’s food</button><small>Fills empty meals only. Keeps existing food and water.</small></div>}
      {MEALS.map(meal=>{
        const items=dayFood.filter(row=>row.meal===meal);
        return <div className="nutrition-meal" key={meal}><div className="nutrition-card-heading"><h3>{meal}</h3>
          <div className="nutrition-meal-actions">{!items.length&&data.entries.some(row=>row.user_id===userId&&!row.deleted_at&&row.meal===meal&&row.entry_date===dayShift(date,-1))&&<button type="button" disabled={busy} onClick={()=>repeatYesterday(meal)}>Repeat yesterday</button>}{items.length>0&&<button type="button" onClick={()=>saveMeal(meal)}>Save meal</button>}
          <button type="button" onClick={()=>{setSelectedMeal(meal);setLastLoggedMeal('');setSelectedFood(null);setNotice('');setView('search')}}>+ Add</button></div></div>
          {items.length?items.map(row=><div className="nutrition-entry" key={row.id}>
            <div><strong>{row.name}</strong>{isDeviceNutrition(row)&&<small>Saved on this device</small>}<small>{fmt(row.quantity)} × {row.serving_label} · P {fmt(row.protein_g)} / C {fmt(row.carbs_g)} / F {fmt(row.fat_g)} g</small>
            {needsNutritionReview(row)&&<small className="nutrition-review-tag">⚠ Verify nutrition</small>}</div>
            <div><b>{fmt(row.calories)} kcal</b><span><button type="button" onClick={()=>{
              setSelectedMeal(row.meal);setSelectedFood(asFood({...row,id:row.food_id}));
              setEditEntry(row);setServings(String(row.quantity));setPortionChoice('default');setCustomGrams('100');setView('search');
            }}>Edit</button><button type="button" onClick={()=>remove('entries',row)}>Remove</button></span></div>
          </div>):<p className="nutrition-empty">No food added yet.</p>}
        </div>
      })}
    </section>}

    {view==='search'&&<section className="nutrition-tool-card">
      <h3>Find a food</h3>
      <p className="nutrition-help nutrition-search-help">Common foods, restaurants and packaged products in one place.</p>
      <form className="nutrition-search" onSubmit={e=>{e.preventDefault();lookup()}}>
        <input ref={searchInputRef} type="search" value={search} onChange={e=>changeSearch(e.target.value)} placeholder="Search food or restaurant" aria-label="Food search" autoComplete="off" spellCheck={false}/>
        <button type="submit" className="primary-action" disabled={searching}>{searching?'Searching…':'Search'}</button>
      </form>
      {!selectedFood&&!searching&&!results.length&&providerSuggestions.length>0&&<div className="nutrition-suggestions" aria-label="Search autocomplete"><span>Suggested searches</span><div>{providerSuggestions.map(term=><button type="button" key={term} onClick={()=>lookup('search',term)}>{term}</button>)}</div><p className="nutrition-provider-attribution"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a></p></div>}
      <details className="nutrition-barcode-details"><summary>Scan barcode or enter a code</summary>
      <div className="nutrition-barcode"><input inputMode="numeric" value={barcode} onChange={e=>setBarcode(e.target.value)}
        placeholder="8–14 digit barcode" aria-label="Product barcode"/>
        <button type="button" disabled={searching} onClick={()=>lookup('barcode')}>Look up</button>
        <button type="button" disabled={searching} onClick={()=>{setNotice('');setScanning(s=>!s)}}>{scanning?'Stop camera':'Scan camera'}</button></div></details>
      {scanning&&<div className="nutrition-camera"><video ref={videoRef} autoPlay playsInline muted/><small>Center a product barcode in the camera. No photos are saved.</small></div>}
      {selectedFood&&<div className="nutrition-selection-panel" ref={selectionRef}>
        {verifyingFood&&<small className="nutrition-checking">Checking serving details…</small>}
        <div className="nutrition-selection-top">
          <strong>Selected food</strong>
          <button type="button" onClick={()=>{++foodDetailsRequest.current;setVerifyingFood(false);setSelectedFood(null);setEditEntry(null)}}>← Back to results</button>
        </div>
        {selectedFood?.can_log===false?<div className="nutrition-selection nutrition-provider-preview">
        <h4>{selectedFood.name}</h4>
         {selectedFood.brand&&<strong className="nutrition-result-brand">{selectedFood.brand}</strong>}
        <p>{selectedFood.description||selectedFood.validation_warning||'This entry cannot be logged without verified nutrition details.'}</p>
        <p className="nutrition-caution">{selectedFood.source==='fatsecret'
          ?(selectedFood.details_available?'Select a complete serving before logging. If details are unavailable, choose another result.':'Results are previews only until complete nutrition details are available. Choose another food or enter verified nutrition.')
          :'Nutrition values need verification. Try a different result or enter a custom food using a trusted nutrition label.'}</p>
        {selectedFood.source_url&&<a href={selectedFood.source_url} target="_blank" rel="noopener noreferrer">View nutrition source</a>}
         {selectedFood.source==='fatsecret'&&<p className="nutrition-provider-attribution"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a></p>}
        <button type="button" onClick={()=>setSelectedFood(null)}>Close preview</button>
      </div>:selectedFood&&<div className="nutrition-selection">
        <h4>{editEntry?'Edit food entry':'Log '+selectedFood.name}</h4>
        {selectedFood.brand&&<strong className="nutrition-result-brand">{selectedFood.brand}</strong>}
        {isDeviceNutrition(selectedFood)&&<><p className="nutrition-help">Individual nutrition history is saved on this device.</p><p className="nutrition-provider-attribution"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a></p></>}
        {selectedFood.provider_servings?.length>1&&<label>Provider serving<select aria-label="Provider serving" value={String(selectedFood.provider_servings.findIndex(item=>item.serving_id===selectedFood.serving_id&&item.serving_label===selectedFood.serving_label))} disabled={verifyingFood} onChange={e=>{const serving=selectedFood.provider_servings[Number(e.target.value)];if(serving){setSelectedFood({...selectedFood,...serving});setPortionChoice('default')}}}>{selectedFood.provider_servings.map((item,index)=><option key={index} value={String(index)}>{item.serving_label}</option>)}</select></label>}
        <p className="nutrition-live-totals">{selectedTotals?
          fmt(selectedTotals.calories)+' kcal · P '+fmt(selectedTotals.protein_g)+' / C '+fmt(selectedTotals.carbs_g)+' / F '+fmt(selectedTotals.fat_g)+' g':
          'Enter a valid portion and amount to see nutrition.'}</p>
        {selectedFood.incomplete&&<p className="nutrition-caution">Some nutrients are missing from the public food record. Verify the package label.</p>}
        {needsNutritionReview(selectedForLog||selectedFood)&&<p className="nutrition-caution" role="alert">Nutrition values for this entry are inconsistent. Choose another result or verify a manual food entry before logging.</p>}
        {totalUsdaGrams>0&&<p className="nutrition-weight-note">
          {fmt(servings)} × {selectedForLog?.serving_label||selectedFood.serving_label} = {fmt(totalUsdaGrams)} g total.
          {(selectedForLog?.serving_label||'').trim().toLowerCase()==='100 g'&&
            ' This is a weight-based amount, not a count of minis, slices, or pieces.'}
        </p>}
        {massServing&&<label className="nutrition-portion-label">Serving size
          <select aria-label="Serving size" disabled={verifyingFood} value={portionChoice} onChange={e=>setPortionChoice(e.target.value)}>
            <option value="default">{selectedFood.serving_label}</option>
            {selectedOptions.map((item,index)=>
              <option key={index} value={String(index)}>{item.label}</option>)}
            <option value="custom">Custom grams</option>
          </select>
        </label>}
        {massServing&&selectedOptions.every(item=>!(/\b(?:slice|cup|piece|egg|tbsp|tsp|serving|item|medium|large|small)\b/i.test(item.label)))&&/^\d+\s*g$/i.test(selectedFood.serving_label||'')&&<p className="nutrition-help">No verified household serving is available for this food. Choose ounces or grams, or use a package-label serving from another result.</p>}
        {portionChoice==='custom'&&<label>Grams
          <input type="number" inputMode="decimal" disabled={verifyingFood} min="1" max="1500" step="1"
            value={customGrams} onChange={e=>setCustomGrams(e.target.value)}/>
        </label>}
        <div className="nutrition-serving-fields"><label>Meal<select value={selectedMeal} onChange={e=>setSelectedMeal(e.target.value)}>
          {MEALS.map(meal=><option key={meal}>{meal}</option>)}</select></label>
          <label>{servingAmountLabel(selectedForLog||selectedFood)}
            <div className="nutrition-quantity">
              <button type="button" aria-label="Decrease servings" onClick={()=>setServings(old=>String(Math.max(.25,Number((Number(old)-.25).toFixed(2))||.25)))}>−</button>
              <input type="number" inputMode="decimal" min="0.01" max="1000" step="0.25" aria-label="Servings"
                value={servings} onChange={e=>setServings(e.target.value)}/>
              <button type="button" aria-label="Increase servings" onClick={()=>setServings(old=>String(Math.min(1000,Number((Number(old)+.25).toFixed(2))||1)))}>+</button>
            </div>
          </label></div>
        <div className="nutrition-choice-actions nutrition-log-primary">
          <button type="button" className="primary-action" disabled={busy||verifyingFood||!selectedTotals||needsNutritionReview(selectedForLog||selectedFood)} onClick={addFood}>{busy?'Saving…':editEntry?'Save changes':'Log food'}</button>
        </div>
        <details className="nutrition-secondary-actions"><summary>More options</summary>
          <div>
            <button type="button" onClick={()=>saveFavorite(selectedForLog||selectedFood)}>☆ Save favorite</button>
            <button type="button" onClick={()=>{addIngredient(selectedForLog||selectedFood,servings);setView('recipe')}}>+ Recipe ingredient</button>
          </div>
        </details>
      </div>}
      </div>}
      {!selectedFood&&broaderQuery&&<div className="nutrition-search-suggestion">
        <span>Looking for a restaurant or menu item?</span>
        <button type="button" onClick={()=>lookup('search',broaderQuery)}>
          Search “{broaderQuery}”
        </button>
      </div>}
      
            {searchRestaurantOnly&&<div className="nutrition-search-suggestion">
        <span>The specific item wasn't found in the connected food databases.</span>
        <button type="button" onClick={()=>lookup('search',restaurantPlan.restaurant)}>
          Search {restaurantPlan.restaurant} instead
        </button>
      </div>}
      {!selectedFood&&personalSearchMatches.length>0&&<div className="nutrition-suggestions" aria-label="Matching personal foods"><span>From your saved and recent foods</span><div>{personalSearchMatches.map((food,i)=><button type="button" key={food.id||i} onClick={()=>selectFood(food)}>{food.name}<small> · {food.serving_label}</small></button>)}</div></div>}
            {results.length>0&&!selectedFood&&<div className="nutrition-results-block">
        <div className="nutrition-results-top"><strong>Results for "{resultsQuery||search}"</strong><small>{results.length} matches</small></div>
        <div className="nutrition-results" aria-label="Food results">
          {results.slice(0,visibleResults).map((food,i)=>
            <button type="button" key={(food.source||'')+':'+(food.source_id||food.name)+i}
              onClick={()=>selectFood(food)}>
              <strong>{food.name}</strong>
              {food.brand&&<span className="nutrition-result-brand">{food.brand}</span>}
               <small>{food.source==='fatsecret'?(food.details_available?'View serving details':food.can_log===true?'View nutrition':'Preview only'):foodSourceLabel(food)+(food.can_log===false?' · Preview only':' · '+fmt(food.calories)+' kcal / '+food.serving_label)}{['usda','openfoodfacts'].includes(food.source)&&/^100\s*g$/i.test(food.serving_label?.trim()||'')?' (weight)':''}{food.incomplete?' · Check nutrition label':''}</small>
            </button>)}
        </div>
        {results.length>visibleResults&&<button type="button" className="nutrition-more-results"
          onClick={()=>setVisibleResults(value=>Math.min(value+8,results.length))}>
          Show more ({results.length-visibleResults} remaining)
        </button>}
        {results.some(food=>food.source==='fatsecret')&&
          <p className="nutrition-provider-attribution"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a></p>}
      </div>}
      {!selectedFood&&!search.trim()&&!results.length&&<div className="nutrition-suggestions nutrition-common-foods">
        <span>Common searches</span>
        <div>{['Egg','Chicken breast','Rice','Banana'].map(term=>
          <button type="button" key={term} onClick={()=>lookup('search',term)}>{term}</button>)}</div>
      </div>}
            {!selectedFood&&!search.trim()&&results.length===0&&recentFoods.length>0&&<div className="nutrition-suggestions"><span>Recently logged</span><div>{recentFoods.map((food,i)=>
        <button type="button" key={i} onClick={()=>selectFood(food)}>{food.name}<small> · {fmt(food.last_quantity||1)} × {food.serving_label}</small></button>)}</div></div>}
      {!selectedFood&&!search.trim()&&results.length===0&&favoriteFoods.length>0&&<div className="nutrition-suggestions"><span>Saved foods</span><div>{favoriteFoods.slice(0,12).map(food=>
        <button type="button" key={food.id} onClick={()=>selectFood(food)}>{food.name}</button>)}</div></div>}
      <details className="nutrition-custom"><summary>+ Create custom food</summary>
        <div className="nutrition-custom-fields">
          {Object.keys(custom).map(key=><label key={key}>{({name:'Food name',brand:'Brand (optional)',serving_label:'Serving description',
            calories:'Calories',protein_g:'Protein (g)',carbs_g:'Carbs (g)',fat_g:'Fat (g)'})[key]}
            <input type={['name','brand','serving_label'].includes(key)?'text':'number'} min="0" step="0.1" inputMode={['name','brand','serving_label'].includes(key)?'text':'decimal'}
              value={custom[key]} onChange={e=>setCustom(old=>({...old,[key]:e.target.value}))}/></label>)}
          <button type="button" className="primary-action" onClick={saveCustom}>Save custom food</button>
        </div>
      </details>
    </section>}

    {view==='saved'&&<section className="nutrition-tool-card"><h3>Favorite foods & meals</h3>
      <p className="nutrition-help">Your saved foods and recipes work without an internet connection.</p>
      {favoriteFoods.some(isDeviceNutrition)&&<p className="nutrition-provider-attribution"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a> · FatSecret favorites stay on this device.</p>}
      {favoriteFoods.length===0?<p className="nutrition-empty">No favorites yet. Add foods from the Search tab.</p>:
        favoriteFoods.map(food=><div className="nutrition-saved-row" key={food.id}>
          <div><strong>{food.name}</strong><small>{food.is_recipe?'Recipe · ':''}{fmt(food.calories)} kcal · {food.serving_label}</small></div>
          <div><button type="button" onClick={()=>{selectFood(food);setView('search')}}>Log</button>
            <button type="button" onClick={()=>remove('foods',food)}>Remove</button></div></div>)}
    </section>}

    {view==='recipe'&&<section className="nutrition-tool-card"><h3>Recipe builder</h3>
      <p className="nutrition-help">Add ingredients with their nutrition values. Save the recipe once and log it by servings.</p>
      <div className="nutrition-serving-fields"><label>Recipe name<input value={recipeName} onChange={e=>setRecipeName(e.target.value)}
        placeholder="Homemade chili"/></label><label>Number of servings<input type="number" inputMode="numeric" min="1" max="100" step="1"
        value={recipeServings} onChange={e=>setRecipeServings(e.target.value)}/></label></div>
      <div className="nutrition-recipe-ingredients">
        {recipeIngredients.map(row=><div key={row.id}><div><strong>{row.name}</strong><small>{fmt(row.calories)} kcal · P {fmt(row.protein_g)} / C {fmt(row.carbs_g)} / F {fmt(row.fat_g)}</small></div>
          <button type="button" onClick={()=>setRecipeIngredients(old=>old.filter(item=>item.id!==row.id))}>Remove</button></div>)}
      </div>
      <div className="nutrition-custom-fields">
        <h4>Add ingredient manually</h4>
        {Object.keys(ingredient).filter(key=>key!=='brand'&&key!=='serving_label').map(key=><label key={key}>
          {({name:'Ingredient name',calories:'Calories',protein_g:'Protein (g)',carbs_g:'Carbs (g)',fat_g:'Fat (g)'})[key]}
          <input type={key==='name'?'text':'number'} min="0" step="0.1" value={ingredient[key]}
            onChange={e=>setIngredient(old=>({...old,[key]:e.target.value}))}/></label>)}
        <label>Amount multiplier<input type="number" inputMode="decimal" min="0.01" step="0.01" value={ingredientQty}
          onChange={e=>setIngredientQty(e.target.value)}/></label>
        <button type="button" onClick={()=>{if(!validCustom(ingredient)){setNotice('Enter a name and valid nutrition values.');return}
          addIngredient(ingredient,ingredientQty);setIngredient(emptyFields());setIngredientQty('1')}}>+ Add ingredient</button>
      </div>
      {recipeIngredients.length>0&&<p className="nutrition-recipe-total">
        Total recipe: {fmt(recipeIngredients.reduce((sum,row)=>sum+row.calories,0))} kcal / {recipeServings||'1'} servings
      </p>}
      <button type="button" className="primary-action" disabled={!recipeName.trim()||!recipeIngredients.length} onClick={saveRecipe}>Save recipe to favorites</button>
    </section>}

    {view==='history'&&<section className="nutrition-tool-card"><h3>Nutrition history</h3>
      <div className="nutrition-history-summary"><div><small>7-day average</small><strong>{avg(history7)} kcal/day</strong></div>
        <div><small>30-day average</small><strong>{avg(last30)} kcal/day</strong></div></div>
      <div className="nutrition-history-list">{history.slice().reverse().map(row=><button type="button" key={row.date}
        onClick={()=>{changeDate(row.date);setView('log')}}>
        <strong>{row.date}</strong><span>{fmt(row.calories)} kcal · P {fmt(row.protein_g)} g · Water {fmt(row.water_oz)} oz</span>
      </button>)}</div>
      <p className="nutrition-help">Days without entries count as zero in these averages. Other-device FatSecret daily totals are included when available; individual entries remain on the original device. Select a date to review its logs.</p>
    </section>}

    {view==='goals'&&<section ref={goalsSectionRef} className="nutrition-tool-card nutrition-goals-page">
      <h3>Nutrition goals</h3>
      <p className="nutrition-help">Your numbers are yours to change. The 2,000 kcal starting goal is only a placeholder, not a personal recommendation.</p>
      <div className="nutrition-estimate-panel">
        <div className="nutrition-estimate-heading">
          <strong>Optional calorie & macro calculator</strong>
          <small>Mifflin-St Jeor estimate for adults — no goals change automatically.</small>
        </div>
        <div className="nutrition-estimate-grid">
          <label>Height — feet
            <input aria-label="Height feet" type="number" min="3" max="8" inputMode="numeric"
              value={heightEntry.feet} onChange={e=>{setHeightEntry(old=>({...old,feet:e.target.value}));setEstimatePreview(null)}}/>
          </label>
          <label>Height — inches
            <input aria-label="Height inches" type="number" min="0" max="11.9" step="0.1" inputMode="decimal"
              value={heightEntry.inches} onChange={e=>{setHeightEntry(old=>({...old,inches:e.target.value}));setEstimatePreview(null)}}/>
          </label>
          <label>Age (years)
            <input aria-label="Age years" type="number" min="18" max="100" inputMode="numeric"
              value={goals.age_years??''}
              onChange={e=>{setGoals(old=>({...old,age_years:e.target.value}));setEstimatePreview(null)}}/>
          </label>
          <label>Equation option
            <select aria-label="Equation option" value={goals.sex_for_estimate??''}
              onChange={e=>{setGoals(old=>({...old,sex_for_estimate:e.target.value||null}));setEstimatePreview(null)}}>
              <option value="">Choose</option>
              <option value="male">Male equation (+5)</option>
              <option value="female">Female equation (−161)</option>
            </select>
          </label>
          <label>Weight for estimate (lb)
            <input aria-label="Weight for estimate pounds" type="number" min="45" max="800" inputMode="decimal"
              value={weightForEstimate} placeholder={trackedWeight?String(trackedWeight.value):'e.g. 180'}
              onChange={e=>{setWeightForEstimate(e.target.value);setEstimatePreview(null)}}/>
          </label>
          <label>Activity level
            <select aria-label="Activity level" value={goals.activity_level||'light'}
              onChange={e=>{setGoals(old=>({...old,activity_level:e.target.value}));setEstimatePreview(null)}}>
              {Object.entries(ACTIVITY_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>Weight goal
            <select aria-label="Weight goal" value={goals.weight_goal||'maintain'}
              onChange={e=>{setGoals(old=>({...old,weight_goal:e.target.value}));setEstimatePreview(null)}}>
              {Object.entries(WEIGHT_GOALS).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
        {trackedWeight&&<p className="nutrition-weight-source">
          Most recent WorkSet bodyweight: <strong>{fmt(trackedWeight.value)} lb</strong>
          {trackedWeight.date?' · '+trackedWeight.date:''}.
          {weightForEstimate===''?' Used automatically for estimates.':' Manual weight overrides it.'}
          {weightForEstimate!==''&&<button type="button" onClick={()=>{setWeightForEstimate('');setEstimatePreview(null)}}>Use tracked weight</button>}
        </p>}
        {!trackedWeight&&<p className="nutrition-weight-source">No tracked bodyweight found. Enter weight above or add it under Me → Measurements.</p>}
        <button type="button" className="secondary-action" onClick={previewEstimate}>Calculate suggested goals</button>
        {estimateError&&<p role="status" className="nutrition-estimate-error">{estimateError}</p>}
        {estimatePreview&&<div className="nutrition-estimate-preview" aria-label="Suggested nutrition targets">
          <strong>Suggested daily targets</strong>
          <div className="nutrition-estimate-numbers">
            <span><b>{fmt(estimatePreview.calorie_goal)}</b> kcal</span>
            <span><b>{fmt(estimatePreview.protein_goal)} g</b> protein</span>
            <span><b>{fmt(estimatePreview.carbs_goal)} g</b> carbs</span>
            <span><b>{fmt(estimatePreview.fat_goal)} g</b> fat</span>
          </div>
          <small>Estimated resting needs: {fmt(estimatePreview.resting_kcal)} kcal · Maintenance: {fmt(estimatePreview.maintenance_kcal)} kcal/day. Actual needs vary.</small>
          <button type="button" className="primary-action" onClick={()=>{
            setGoals(old=>({...old,...Object.fromEntries(
              ['calorie_goal','protein_goal','carbs_goal','fat_goal'].map(key=>[key,estimatePreview[key]])),
              goal_source:'estimate'}));
            setEstimateError('Suggested targets filled in below. Tap Save daily goals to keep them.');
          }}>Use suggested targets</button>
        </div>}
        <p className="nutrition-help">Estimates depend on your chosen activity level and equation. For different physiology, pregnancy, medical needs or under age 18, use manual targets or professional guidance.</p>
      </div>
      <h4>Editable daily targets</h4>
      <div className="nutrition-goal-fields">{[['calorie_goal','Calories (kcal)'],['protein_goal','Protein (g)'],
        ['carbs_goal','Carbs (g)'],['fat_goal','Fat (g)'],['water_goal_oz','Water (oz)']].map(([key,label])=>
        <label key={key}>{label}<input type="number" inputMode="decimal" min="0" max="20000" step="0.1"
          value={goals[key]??''} onChange={e=>setGoals(current=>({...current,[key]:e.target.value,goal_source:'manual'}))}/></label>)}</div>
      <button type="button" className="primary-action" onClick={()=>savePreferences(goals,true)}>Save daily goals & profile</button>
      <p className="nutrition-help">Profile details are optional and only visible in your account. Goals, hydration and ordinary food entries sync as before. For FatSecret, individual history stays on this device; only daily totals and food IDs sync.</p>
    </section>}
  </section>;
}
