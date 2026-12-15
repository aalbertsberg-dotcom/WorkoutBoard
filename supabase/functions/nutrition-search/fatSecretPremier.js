// FatSecret v6 food details / v3 barcode response. Values are for the
// stated serving, NOT per 100 g or per number_of_units.
const finite=value=>value!==null&&value!==undefined&&String(value).trim()!==''&&typeof value!=='boolean'&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):null;
const id=value=>/^[0-9]{1,18}$/.test(String(value??''))?String(value):'';
const text=(value,length=180)=>String(value??'').trim().slice(0,length);
export function normalizeFatSecretFood(reply,expectedId=''){
 const food=reply?.food;
 const foodId=id(food?.food_id);
 if(!foodId||(expectedId&&foodId!==String(expectedId))||!text(food.food_name))return null;
 const raw=food.servings?.serving;
 const servings=(Array.isArray(raw)?raw:raw?[raw]:[]).map(s=>{
  const servingId=id(s?.serving_id),label=text(s?.serving_description,120);
  const calories=finite(s?.calories),protein_g=finite(s?.protein),carbs_g=finite(s?.carbohydrate),fat_g=finite(s?.fat);
  if(!servingId||!label||[calories,protein_g,carbs_g,fat_g].some(v=>v===null))return null;
  const metric=finite(s.metric_serving_amount),unit=text(s.metric_serving_unit,10).toLowerCase();
  if(unit==='g'&&metric>0&&protein_g+carbs_g+fat_g>metric+Math.max(2,metric*.05))return null;
  return {serving_id:servingId,serving_label:label,serving_grams:unit==='g'&&metric>0?metric:null,
   calories,protein_g,carbs_g,fat_g,default_serving:s.is_default===true||String(s.is_default)==='1'||String(s.is_default)==='true'};
 }).filter(Boolean);
 if(!servings.length)return null;
 const selected=servings.find(s=>s.default_serving)||servings.find(s=>!/^100\s*(?:g|ml)$/i.test(s.serving_label))||servings[0];
 return {name:text(food.food_name),brand:text(food.brand_name,120),source:'fatsecret',source_id:foodId,
  source_url:String(food.food_url||'').startsWith('https://foods.fatsecret.com/')?text(food.food_url,400):'',
  device_only:true,can_log:true,...selected,provider_servings:servings};
}
export function normalizeFatSecretBarcode(code){
 // API expects GTIN-13. 8-digit UPC-E is ambiguous with EAN-8, so callers
 // should expand UPC-E using scanner format before calling this endpoint.
 const raw=String(code||'').trim();
 if(!/^(?:\d{8}|\d{12}|\d{13}|0\d{13})$/.test(raw))return '';
 return raw.length===14?raw.slice(1):raw.padStart(13,'0');
}
export function normalizeFatSecretSuggestions(reply){
 const s=reply?.suggestions?.suggestion;
 return [...new Set((Array.isArray(s)?s:typeof s==='string'?[s]:[]).filter(x=>typeof x==='string').map(x=>text(x,80)).filter(Boolean))].slice(0,4);
}

// UPC-E compresses the manufacturer/product portions of UPC-A. Preserve the
// supplied check digit and validate it before using the expanded barcode.
export function expandUpce(value){
 const raw=String(value||'');
 if(!/^[01][0-9]{7}$/.test(raw))return '';
 const [system,a,b,c,d,e,f,check]=raw;
 const body=f<='2'?system+a+b+f+'0000'+c+d+e:
  f==='3'?system+a+b+c+'00000'+d+e:
  f==='4'?system+a+b+c+d+'00000'+e:system+a+b+c+d+e+'0000'+f;
 const sum=[...body].reduce((n,digit,index)=>n+Number(digit)*(index%2===0?3:1),0);
 return (10-sum%10)%10===Number(check)?body+check:'';
}
