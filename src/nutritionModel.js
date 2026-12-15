import {isDeviceNutrition} from './deviceNutrition.js';
export const NUTRITION_DEFAULTS = Object.freeze({
  mode:'calories', calorie_goal:2000, protein_goal:150, carbs_goal:200,
  fat_goal:65, water_goal_oz:64,
  // Empty until the user opts into personalized estimates.
  height_cm:null,age_years:null,sex_for_estimate:null,
  activity_level:'light',weight_goal:'maintain',
  estimate_weight_lb:null,goal_source:'manual'
});
export const MEALS = ['Breakfast','Lunch','Dinner','Snacks'];
export const nutrientFields = ['calories','protein_g','carbs_g','fat_g'];
export const round1 = value => Math.round((Number(value)||0)*10)/10;
export const nonnegative = value => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0);
export function dateKey(value=new Date()){
  const date=value instanceof Date ? value : new Date(value);
  if(Number.isNaN(date.getTime()))return '';
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function nutrientSum(items=[]){
  return items.reduce((totals,row)=>{
    for(const field of nutrientFields)totals[field]+=nonnegative(row[field]);
    return totals;
  },{calories:0,protein_g:0,carbs_g:0,fat_g:0});
}
export function multipliedNutrients(food,servings=1){
  const count=Number(servings);
  if(!Number.isFinite(count)||count<=0||count>1000)throw new Error('Choose a valid serving amount (up to 1,000).');
  return Object.fromEntries(nutrientFields.map(field=>[field,round1(nonnegative(food[field])*count)]));
}
export function makeFoodEntry(food,{id,userId,date,meal,servings=1,now=new Date().toISOString()}){
  if(food?.can_log===false||needsNutritionReview(food))throw new Error('Verify the nutrition label before logging this food.');
  if(!id||!userId||!date||!MEALS.includes(meal)||!String(food?.name||'').trim())
    throw new Error('Enter a food, date and meal.');
  return {
    id,user_id:userId,entry_date:date,meal,
    name:String(food.name).trim().slice(0,180),brand:String(food.brand||'').slice(0,120),
    serving_label:String(food.serving_label||'1 serving').slice(0,120),
    quantity:Number(servings),...multipliedNutrients(food,servings),
    ...(isDeviceNutrition(food)?{device_only:true,serving_id:food.serving_id||null,serving_grams:food.serving_grams??null}:{}),
    food_id:food.id||null,source:String(food.source||'manual').slice(0,36),
    source_id:String(food.source_id||'').slice(0,100),created_at:now,updated_at:now,deleted_at:null
  };
}
export function makeWaterEntry({id,userId,date,oz,now=new Date().toISOString()}){
  const amount=Number(oz);
  if(!id||!userId||!date||!Number.isFinite(amount)||amount<=0||amount>256)
    throw new Error('Enter an amount between 0 and 256 oz.');
  return {id,user_id:userId,entry_date:date,amount_oz:round1(amount),
    created_at:now,updated_at:now,deleted_at:null};
}
export function summarizeDay(foodEntries=[],waterEntries=[],date=dateKey(),otherDeviceDays=[]){
  const foods=foodEntries.filter(row=>row.entry_date===date&&!row.deleted_at);
  const water=waterEntries.filter(row=>row.entry_date===date&&!row.deleted_at);
  const remote=otherDeviceDays.filter(row=>row.entry_date===date);
  const totals=nutrientSum([...foods,...remote]);
  return { ...totals,water_oz:round1(water.reduce((total,row)=>total+nonnegative(row.amount_oz),0)),
    meals:foods.length+remote.reduce((n,row)=>n+nonnegative(row.entry_count),0),water_entries:water.length };
}
export function nutritionHistory(foodEntries=[],waterEntries=[],end=dateKey(),days=30,otherDeviceDays=[]){
  const endDate=new Date(end+'T12:00:00');
  return Array.from({length:days},(_,i)=>{
    const date=new Date(endDate); date.setDate(date.getDate()-(days-1-i));
    const key=dateKey(date);
    return {date:key,...summarizeDay(foodEntries,waterEntries,key,otherDeviceDays)};
  });
}
const safeNutrient=value=>(value===null||value===undefined||String(value).trim()===''||typeof value==='boolean')?null:
  (Number.isFinite(Number(value))&&Number(value)>=0?Number(value):null);
// OFF's _100g field means 100 g, or 100 ml for liquids. Never use a
// per-serving value as a 100 g value when the serving quantity is absent.
export function normalizeOpenFoodFacts(product){
  if(!product||typeof product!=='object')return null;
  const n=product.nutriments||{};
  const serving=Number(product.serving_quantity);
  const label=String(product.serving_size||'').trim();
  const unit=String(product.serving_quantity_unit||'').trim().toLowerCase();
  const labelVolume=/\b(?:ml|milliliters?|millilitres?|fl\.?\s*oz|fluid ounces?)\b/i.test(label);
  const fluid=unit==='ml'||labelVolume;
  // Compare explicit metric portions only. Never guess the mass of a cup,
  // slice or fluid ounce, or combine grams and milliliters.
  const metric=Array.from(label.matchAll(/(?:^|[\s(])(\d+(?:\.\d+)?)\s*(g|grams?|ml|milliliters?|millilitres?)\b/gi),m=>({amount:Number(m[1]),unit:/^m/i.test(m[2])?'ml':'g'}));
  const labelMetric=metric.length===1?metric[0]:null;
  const quantityConflict=Number.isFinite(serving)&&serving>0&&labelMetric&&
    ((unit&&['g','ml'].includes(unit)&&unit!==labelMetric.unit)||
    (!unit||['g','ml'].includes(unit))&&Math.abs(serving-labelMetric.amount)>Math.max(.5,labelMetric.amount*.03));
  const hasServing=Number.isFinite(serving)&&serving>0&&(!unit||unit==='g'||unit==='ml');
  const fields=['energy-kcal','energy-kj','energy','proteins','carbohydrates','fat'];
  const hasReference=fields.some(field=>safeNutrient(n[field+'_100g'])!==null);
  const basis=hasServing?'serving':hasReference?'reference':'serving-only';
  const perBasis=field=>{
    const perServing=safeNutrient(n[field+'_serving']);
    const per100=safeNutrient(n[field+'_100g']);
    if(basis==='reference')return per100;
    if(basis==='serving-only')return perServing;
    return perServing??(per100===null?null:per100*serving/100);
  };
  const cal=perBasis('energy-kcal');
  const energy=perBasis('energy-kj')??perBasis('energy');
  const calorie=cal!==null?cal:energy!==null?energy/4.184:null;
  const protein=perBasis('proteins'),carbs=perBasis('carbohydrates'),fat=perBasis('fat');
  const name=String(product.product_name||product.product_name_en||'').trim();
  if(!name||[calorie,protein,carbs,fat].every(value=>value===null))return null;
  const incomplete=[calorie,protein,carbs,fat].some(value=>value===null);
  const unspecified=basis==='serving-only'&&!label;
  const food={name:name.slice(0,180),brand:String(product.brands||'').slice(0,120),
    source:'openfoodfacts',source_id:String(product.code||''),
    barcode:String(product.code||''),
    serving_label:basis==='reference'?(fluid?'100 ml':'100 g'):(label||(hasServing?serving+(fluid?' ml':' g'):'1 serving (size unspecified)')),
    serving_grams:fluid||basis==='serving-only'?null:hasServing?serving:100,
    calories:round1(calorie),protein_g:round1(protein),carbs_g:round1(carbs),fat_g:round1(fat),
    incomplete};
  if(quantityConflict)return {...food,can_log:false,validation_warning:'The serving size and recorded serving quantity disagree. Verify the original package label before logging.'};
  if(incomplete||unspecified)return {...food,can_log:false,validation_warning:unspecified?'The serving size is unspecified. Verify the package label before logging.':'Some calories or macros are missing from the product record. Verify the original nutrition label or enter a custom food.'};
  return needsNutritionReview(food)?{...food,can_log:false,validation_warning:'The listed nutrients exceed the stated serving weight. Verify the original nutrition label or choose another result.'}:food;
}
export function recipePerServing(ingredients=[],servings=1){
  if(!ingredients.length)throw new Error('Add ingredients first.');
  const count=Number(servings);
  if(!Number.isInteger(count)||count<1||count>100)throw new Error('Recipe servings must be 1–100.');
  const totals=nutrientSum(ingredients);
  return Object.fromEntries(nutrientFields.map(field=>[field,round1(totals[field]/count)]));
}


/** Explicitly label 100 g reference weights; they are NOT counts of menu items. */
export function servingAmountLabel(food){
  const label=String(food?.serving_label||'').trim()
  if(food?.source==='openfoodfacts'&&/^100\s*ml$/i.test(label))return 'Amount (100 ml portions)';
  if(['usda','openfoodfacts'].includes(food?.source)&&/^100\s*(?:g|grams?)$/i.test(label))
    return 'Amount (100 g portions)'
  return 'Amount'
}

/** Gram-weight changes affect nutrient values per original serving, never labels alone. */
export function foodForPortion(food,portion){
  if(!food||!portion)return food;
  const original=Number(food.serving_grams);
  const grams=Number(portion.grams);
  if(!Number.isFinite(original)||original<=0||!Number.isFinite(grams)||grams<=0||grams>1500)
    throw new Error('Choose a valid portion weight.');
  return {...food,serving_label:String(portion.label||grams+' g'),
    serving_grams:grams,...Object.fromEntries(nutrientFields.map(key=>
      [key,round1(nonnegative(food[key])*grams/original)]))};
}
/** Public catalog entries may be wrong. Check known mass, never guess a serving. */
export function needsNutritionReview(entry){
  if(!['usda','openfoodfacts','fatsecret'].includes(entry?.source))return false;
  if(entry.incomplete===true)return true;
  const kcal=Number(entry?.calories),p=Number(entry?.protein_g),
    c=Number(entry?.carbs_g),f=Number(entry?.fat_g);
  if(entry.source==='fatsecret'&&entry.can_log===false)return true;
  if(entry.source==='fatsecret'&&nutrientFields.some(k=>entry[k]===null||entry[k]===undefined||entry[k]===''))return true;
  if(![kcal,p,c,f].every(Number.isFinite)||[kcal,p,c,f].some(n=>n<0))return entry.source==='fatsecret';
  const quantity=Number(entry.quantity??1);
  const grams=servingMassGrams(entry)*quantity;
  // Small label rounding allowance; protein/carbs/fat cannot exceed total mass.
  if(Number.isFinite(grams)&&grams>0&&p+c+f>grams+Math.max(2,grams*.05))return true;
  if(entry.source!=='usda')return false;
  const expected=4*p+4*c+9*f;
  return expected>40&&(kcal>Math.max(80,expected*1.85)||kcal<expected*.38);
}
/** Optional broader search, with no assumptions about the user's preferred food. */
export function broaderFoodSearch(query){
  const raw=String(query||'').trim();
  if(!raw)return '';
  const words=raw.split(/\s+/);
  const last=words[words.length-1]?.toLowerCase();
  if(words.length>1&&['breakfast','lunch','dinner','menu','food','foods','items'].includes(last))
    return words.slice(0,-1).join(' ');
  return '';
}

// Household measures must come from a food's own verified portion record.
// Ounces and pounds are exact mass conversions, not fluid ounces.
export function servingChoices(food){
  const original=servingMassGrams(food)
  if(!food||!original||original>1500)return []
  const choices=[]
  const add=(label,grams)=>{
    const name=String(label||'').trim(),weight=Number(grams)
    if(!name||!Number.isFinite(weight)||weight<=0||weight>1500)return
    if(name===food.serving_label&&Math.abs(weight-original)<.01)return
    if(!choices.some(x=>x.label===name))choices.push({label:name,grams:weight})
  }
  for(const option of food.serving_options||[])add(option.label,option.grams)
  add('1 oz (weight)',28.349523125)
  add('4 oz (weight)',113.3980925)
  add('1 lb (weight)',453.59237)
  add('100 g',100)
  return choices
}
export function servingMassGrams(food){
  const label=String(food?.serving_label||'').trim()
  if(/\b(?:ml|milliliters?|millilitres?|fl\.?\s*oz|fluid ounces?)\b/i.test(label))return 0
  const original=Number(food?.serving_grams)
  if(Number.isFinite(original)&&original>0)return original
  // Diary entries store the serving label; recover an explicitly recorded
  // mass for subsequent edits, never infer a slice or cup's weight.
  const g=/(?:^|\(|\s)(\d+(?:\.\d+)?)\s*(?:g|grams?)(?:\)|$)/i.exec(label)
  if(g)return Number(g[1])
  const weight=/^(\d+(?:\.\d+)?)\s*(oz|lb)\s*\(weight\)$/i.exec(label)
  return weight?Number(weight[1])*(weight[2].toLowerCase()==='oz'?28.349523125:453.59237):0
}
export function hasMassServing(food){return servingMassGrams(food)>0}
export function preferredServing(food){
  if(!/^\d+(?:\.\d+)?\s*(?:g|grams?)$/i.test(String(food?.serving_label||'').trim()))return 'default'
  const choices=servingChoices(food)
  const index=choices.findIndex(x=>/\b(?:slice|slices|cup|cups|piece|pieces|egg|eggs|tbsp|tsp|tablespoon|teaspoon|container|package|sandwich|serving|item|bar|biscuit|roll|muffin|patty|patties|medium|large|small|unit|units)\b/i.test(x.label)&&!/^\d+(?:\.\d+)?\s*g$/i.test(x.label))
  return index<0?'default':String(index)
}

// Copy a previously logged meal without rounding or guessing its nutrition again.
export function repeatMealEntries(entries,{userId,fromDate,toDate,meal,uuid,now=new Date().toISOString()}){
 if(!userId||!fromDate||!toDate||fromDate===toDate||!MEALS.includes(meal)||typeof uuid!=='function')return []
 const owned=(entries||[]).filter(row=>row?.user_id===userId&&!row.deleted_at&&row.meal===meal)
 if(owned.some(row=>row.entry_date===toDate))return []
 return owned.filter(row=>row.entry_date===fromDate).map(row=>({id:uuid(),user_id:userId,entry_date:toDate,meal,name:row.name,brand:row.brand||'',serving_label:row.serving_label,quantity:row.quantity,...Object.fromEntries(nutrientFields.map(field=>[field,row[field]])),food_id:row.food_id||null,source:row.source||'manual',source_id:row.source_id||'',...(isDeviceNutrition(row)?{device_only:true,serving_id:row.serving_id||null,serving_grams:row.serving_grams??null}:{}),created_at:now,updated_at:now,deleted_at:null}))
}

// A whole-day copy fills only empty meal slots. Existing destination meals, hydration and other accounts are never changed.
export function repeatDayFoodEntries(entries,options){
 return MEALS.flatMap(meal=>repeatMealEntries(entries,{...options,meal}))
}

// Preserve owned pending edits (including soft deletions) when an older
// server read finishes during replay. Stable IDs prevent duplicate totals.
export function mergeNutritionRows(userId,serverRows=[],pendingRows=[]){
 const owned=row=>row?.id&&row.user_id===userId
 const rows=new Map(serverRows.filter(owned).map(row=>[row.id,row]))
 for(const row of pendingRows.filter(owned)){
  const current=rows.get(row.id)
  const newer=current&&Date.parse(current.updated_at||'')>Date.parse(row.updated_at||'')
  if(!newer)rows.set(row.id,row)
 }
 return [...rows.values()]
}
