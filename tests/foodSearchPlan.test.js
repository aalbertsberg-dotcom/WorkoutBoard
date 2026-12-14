import test from 'node:test';
import assert from 'node:assert/strict';
import {planFoodSearch,normalizeFoodText,rankFoodMatch,restaurantMatches,fatSecretSearchUrl} from '../supabase/functions/nutrition-search/foodSearchPlan.js';
import {mergeFoodResults,searchAllFoodCatalog} from '../src/nutritionMultiSearch.js';

test('ordinary egg search ranks USDA common eggs above Snickers chocolate eggs',()=>{
  const query=planFoodSearch('Egg');
  assert.equal(query.common,true);
  const results=mergeFoodResults({
    usda:[
      {name:'SNICKERS Easter Chocolate Egg',brand:'Snickers',source:'usda',data_type:'Branded',can_log:true},
      {name:'Egg, whole, raw',brand:'',source:'usda',data_type:'Foundation',can_log:true},
      {name:'Eggs, scrambled',brand:'',source:'usda',data_type:'Survey (FNDDS)',can_log:true}
    ],
    openfoodfacts:[{name:'Cadbury Creme Egg',brand:'Cadbury',source:'openfoodfacts'}],
    fatsecret:[]
  },'egg');
  assert.equal(results[0].name,'Egg, whole, raw');
  assert.equal(results[1].name,'Eggs, scrambled');
  assert.ok(results.some(x=>x.brand==='Cadbury'));
  assert.ok(results.some(x=>x.brand==='Snickers'));
  assert.ok(rankFoodMatch({name:'Eggplant',source:'usda',data_type:'Foundation'},'egg')<0);
});
test('restaurant aliases are exact enough to exclude San Marcos products',()=>{
  const plan=planFoodSearch("Marcos");
  assert.equal(plan.restaurant,"Marco's Pizza");
  assert.equal(plan.providerQuery,"Marco's Pizza");
  const names=mergeFoodResults({
    usda:[{name:'San Marcos Tomato Salsa',source:'usda',data_type:'Branded'},
      {name:"Marco's Pizza Pepperoni Large",source:'usda',data_type:'Branded'}],
    fatsecret:[{name:'Bacon Pizza',brand:"Marco's Pizza",source:'fatsecret',source_id:'901',can_log:false}]
  },'marcos');
  assert.equal(names.length,2);
  assert.ok(names.some(x=>x.source==='usda'));
  assert.ok(names.some(x=>x.source==='fatsecret'));
  assert.ok(names.every(x=>!x.name.includes('San Marcos')));
  assert.equal(restaurantMatches({name:'San Marcos Chicken',brand:'San Marcos'},plan),false);
});
test('Chick-fil-A breakfast and Waffle House bowl fall back without claiming an exact item',()=>{
  const chick=planFoodSearch('Chick-fil-A breakfast');
  const waffle=planFoodSearch('Waffle House bowl');
  assert.equal(chick.restaurant,'Chick-fil-A');
  assert.deepEqual(chick.itemTerms,['breakfast']);
  assert.equal(chick.broadened,true);
  assert.equal(waffle.providerQuery,'Waffle House bowl');
  const records=mergeFoodResults({
    fatsecret:[
      {name:'Breakfast Biscuit',brand:'Chick-fil-A',source:'fatsecret',source_id:'1',can_log:false},
      {name:'Chocolate Waffle',brand:'Waffle House',source:'fatsecret',source_id:'2',can_log:false},
      {name:'Breakfast Burrito',brand:'Other Cafe',source:'fatsecret',source_id:'3',can_log:false}
    ]
  },'Chick-fil-A breakfast');
  assert.equal(records.length,1);
  assert.equal(records[0].name,'Breakfast Biscuit');
  assert.ok(rankFoodMatch({name:'Breakfast Bowl',brand:'Waffle House',source:'fatsecret'},waffle)>
    rankFoodMatch({name:'Waffle',brand:'Waffle House',source:'fatsecret'},waffle));
});
test('FatSecret status reaches UI even when USDA and packaged food searches succeed',async()=>{
  const seen=[];
  const result=await searchAllFoodCatalog('Waffle House bowl',{
    supabaseClient:{functions:{invoke:async()=>({data:{
      usda:[],fatsecret:[],
      providers:{usda:'ok',fatsecret:'authentication_failed'}
    },error:null})}},
    searchPackaged:async()=>[],
    onDiagnostics:d=>seen.push(d)
  });
  assert.deepEqual(result,[]);
  assert.equal(seen[0].fatsecret,'authentication_failed');
  assert.equal(seen[0].restaurant,'Waffle House');
});
test('Marcos search returns only the proper restaurant when food providers differ',async()=>{
 const found=await searchAllFoodCatalog('marcos',{
    supabaseClient:{functions:{invoke:async()=>({data:{
      usda:[{name:'San Marcos Tortilla Chips',source:'usda',data_type:'Branded',can_log:true}],
      fatsecret:[{name:'Pepperoni Pizza',brand:"Marco's Pizza",source:'fatsecret',source_id:'991',can_log:false}],
      providers:{usda:'ok',fatsecret:'ok'}
    },error:null})}},
    searchPackaged:async()=>[{name:'San Marcos Brown Rice',source:'openfoodfacts'}]
  });
  assert.equal(found.length,1);
  assert.equal(found[0].brand,"Marco's Pizza");
});
test('normalization keeps restaurant apostrophes and hyphenated names equivalent',()=>{
  assert.equal(normalizeFoodText("Marco’s Pizza"),'marcos pizza');
  assert.equal(normalizeFoodText("Chick-fil-A"),'chick fil a');
});


test('egg and eggs use the identical USDA lookup and equivalent source ranking',()=>{
 const single=planFoodSearch('Egg'),plural=planFoodSearch('eggs');
 assert.equal(single.normalized,'egg');
 assert.equal(plural.normalized,'egg');
 assert.equal(single.providerQuery,'egg');
 assert.equal(plural.providerQuery,'egg');
 assert.deepEqual(single.usdaQueries,['egg','eggs','egg, raw']);
 assert.deepEqual(single.usdaQueries,plural.usdaQueries);
 const foods={
   usda:[
     {name:'Egg burrito',source:'usda',data_type:'Survey (FNDDS)',source_id:'1001',can_log:true},
     {name:'Egg omelet or scrambled egg',source:'usda',data_type:'Survey (FNDDS)',source_id:'1002',can_log:true},
     {name:'Egg, whole, raw, fresh',source:'usda',data_type:'SR Legacy',source_id:'1003',can_log:true},
     {name:'Eggs, Grade A, large',source:'usda',data_type:'Foundation',source_id:'1004',can_log:true},
     {name:'Chocolate Egg',source:'openfoodfacts',brand:'Cadbury'}
   ]
 };
 const once=mergeFoodResults(foods,'egg');
 const twice=mergeFoodResults(foods,'eggs');
 assert.deepEqual(once,twice);
 assert.ok(/whole|grade/i.test(once[0].name));
 assert.ok(/whole|grade/i.test(once[1].name));
 assert.ok(once.findIndex(x=>x.name==='Egg burrito')>1);
 assert.equal(once.length,5);
});
test('egg and eggs normalize packaged lookup equally without changing chicken searches',async()=>{
 const calls=[];
 const source=async term=>{
   calls.push(term);
   return [{name:'Egg, whole, raw',source:'openfoodfacts',brand:'',serving_label:'100 g'}];
 };
 const backend={functions:{invoke:async()=>({data:{
   usda:[{name:'Eggs, Grade A, large',source:'usda',data_type:'Foundation',can_log:true}],
   fatsecret:[],providers:{usda:'ok',fatsecret:'not_configured'}
 },error:null})}};
 const egg=await searchAllFoodCatalog('egg',{supabaseClient:backend,searchPackaged:source});
 const eggs=await searchAllFoodCatalog('eggs',{supabaseClient:backend,searchPackaged:source});
 assert.deepEqual(egg,eggs);
 assert.deepEqual(calls,['egg','egg']);
});


test('a general singular/plural strategy applies beyond the tested examples',()=>{
 const pairs=[
   ['apple','apples'],['egg','eggs'],['grape','grapes'],
   ['berry','berries'],['strawberry','strawberries'],
   ['sandwich','sandwiches'],['tomato','tomatoes'],
   ['potato','potatoes'],['cookie','cookies'],
   ['chicken breast','chicken breasts'],
   ['waffle house bowl','waffle house bowls']
 ];
 for(const [singular,plural] of pairs){
   const a=planFoodSearch(singular),b=planFoodSearch(plural);
   assert.equal(a.normalized,b.normalized,plural);
   assert.equal(a.providerQuery,b.providerQuery,plural);
   assert.deepEqual(a.usdaQueries,b.usdaQueries,plural);
 }
});
test('apple and apples retrieve identical records, with whole raw fruit ahead of cider',async()=>{
 const foods=[
   {name:'Apple cider',source:'usda',source_id:'cider',data_type:'Survey (FNDDS)',can_log:true},
   {name:'Apples, raw, with skin',source:'usda',source_id:'raw',data_type:'Foundation',can_log:true},
   {name:'Apple juice concentrate',source:'usda',source_id:'juice',data_type:'Survey (FNDDS)',can_log:true},
   {name:'Apple pie',source:'usda',source_id:'pie',data_type:'Survey (FNDDS)',can_log:true},
   {name:'Apple puree',source:'usda',source_id:'puree',data_type:'SR Legacy',can_log:true}
 ];
 const calls=[];
 const backend={functions:{invoke:async(_name,{body})=>{
   calls.push(body.query);
   return {data:{usda:foods,fatsecret:[],providers:{usda:'ok',fatsecret:'not_configured'}},error:null};
 }}};
 const packaged=async query=>{calls.push('packaged:'+query);return [];};
 const apple=await searchAllFoodCatalog('apple',{supabaseClient:backend,searchPackaged:packaged});
 const apples=await searchAllFoodCatalog('apples',{supabaseClient:backend,searchPackaged:packaged});
 assert.deepEqual(apple,apples);
 assert.equal(apple[0].source_id,'raw');
 assert.ok(apple.findIndex(x=>x.source_id==='cider')>0);
 assert.deepEqual(calls,['apple','packaged:apple','apples','packaged:apple']);
});
test('restaurant dish intent requires the dish term, not just a matching restaurant name',()=>{
 const raw=[
   {name:'Original Sweet Cream Waffle Mix',brand:'Waffle House',source:'usda',data_type:'Branded',can_log:true},
   {name:'Waffle House Original Sweet Cream Waffle Mix',source:'usda',data_type:'Branded',can_log:true},
   {name:'Hashbrown Bowl',brand:'Waffle House',source:'fatsecret',source_id:'334',can_log:false},
   {name:'Breakfast Waffle',brand:'Waffle House',source:'fatsecret',source_id:'335',can_log:false}
 ];
 const onlyBowl=mergeFoodResults({usda:raw.slice(0,2),fatsecret:raw.slice(2)},'Waffle House bowl');
 assert.equal(onlyBowl.length,1);
 assert.equal(onlyBowl[0].name,'Hashbrown Bowl');
 assert.deepEqual(mergeFoodResults({usda:raw.slice(0,2),fatsecret:[raw[3]]},'Waffle House bowl'),[]);
});
test('restaurant searches never fabricate a matching menu entry from a broadly returned provider item',async()=>{
 const result=await searchAllFoodCatalog('Waffle House bowl',{
  supabaseClient:{functions:{invoke:async()=>({data:{
   usda:[{name:'Waffle House Waffle Mix',source:'usda',data_type:'Branded',can_log:true}],
   fatsecret:[{name:'Waffles',brand:'Waffle House',source:'fatsecret',source_id:'foo',can_log:false}],
   providers:{usda:'ok',fatsecret:'ok'}
  },error:null})}},
  searchPackaged:async()=>[]
 });
 assert.equal(result.length,0);
});


test('word boundaries prevent grape/grapefruit and egg/eggplant false positives',()=>{
 assert.equal(rankFoodMatch({name:'Grapefruit',source:'usda',data_type:'Foundation'},'grape'),-1);
 assert.equal(rankFoodMatch({name:'Pineapple, raw',source:'usda',data_type:'Foundation'},'apple'),-1);
 assert.equal(rankFoodMatch({name:'Eggplant',source:'usda',data_type:'Foundation'},'eggs'),-1);
 assert.ok(rankFoodMatch({name:'Grapes, red, raw',source:'usda',data_type:'Foundation'},'grape')>0);
 assert.ok(rankFoodMatch({name:'Blueberry',source:'usda',data_type:'Foundation'},'blueberries')>0);
});

test('FatSecret uses documented Basic v1 URL, with valid paging and expression',()=>{
 const url=new URL(fatSecretSearchUrl('Waffle House bowl',1));
 assert.equal(url.origin,'https://platform.fatsecret.com');
 assert.equal(url.pathname,'/rest/foods/search/v1');
 assert.equal(url.searchParams.get('search_expression'),'Waffle House bowl');
 assert.equal(url.searchParams.get('max_results'),'50');
 assert.equal(url.searchParams.get('page_number'),'1');
 assert.equal(url.searchParams.get('format'),'json');
});


test('fresh whole ingredients outrank industrial forms without blocking explicitly requested processing',()=>{
 const foods=[
  {name:'Egg, whole, frozen, pasteurized',source:'usda',data_type:'Foundation',can_log:true},
  {name:'Egg, whole, raw, fresh',source:'usda',data_type:'SR Legacy',can_log:true},
  {name:'Egg, whole, dried',source:'usda',data_type:'Foundation',can_log:true},
  {name:'Egg, white, liquid',source:'usda',data_type:'Foundation',can_log:true}
 ];
 for(const query of ['egg','eggs'])assert.equal(mergeFoodResults({usda:foods},query)[0].name,foods[1].name);
 assert.equal(mergeFoodResults({usda:foods},'frozen eggs')[0].name,foods[0].name);
 const fruit=[{name:'Strawberry, frozen, sweetened',source:'usda',data_type:'Foundation'},{name:'Strawberries, raw',source:'usda',data_type:'SR Legacy'}];
 assert.equal(mergeFoodResults({usda:fruit},'strawberries')[0].name,fruit[1].name);
 assert.equal(mergeFoodResults({usda:fruit},'frozen strawberries')[0].name,fruit[0].name);
});
test('restaurant brand search excludes obvious retail mixes unless explicitly requested',()=>{
 const foods=[
  {name:'Waffle House Original Sweet Cream Waffle Mix',source:'usda',data_type:'Branded',can_log:true},
  {name:'Hashbrown Bowl',brand:'Waffle House',source:'fatsecret',source_id:'1',can_log:false},
  {name:'Waffle House Cold Brew Coffee Concentrate',source:'usda',data_type:'Branded',can_log:true}
 ];
 assert.deepEqual(mergeFoodResults({usda:[foods[0],foods[2]],fatsecret:[foods[1]]},'Waffle House').map(f=>f.name),['Hashbrown Bowl']);
 assert.deepEqual(mergeFoodResults({usda:[foods[0]]},'Waffle House waffle mix').map(f=>f.name),[foods[0].name]);
});

test('food spelling and spacing variations match without unrelated ingredient substitutions',()=>{
 for(const [a,b] of [['hash browns','hashbrowns'],['yoghurt','yogurt'],['omelettes','omelet'],['BBQ chicken','barbecue chicken'],['mac and cheese','macaroni & cheese'],['garbanzo beans','chickpeas'],['oat','oats']]){
   assert.equal(planFoodSearch(a).normalized,planFoodSearch(b).normalized,a);
   assert.ok(rankFoodMatch({name:b,source:'usda'},a)>0,a);
 }
 assert.equal(planFoodSearch('molasses').normalized,'molasses');
 assert.equal(rankFoodMatch({name:'Pineapple'},'apple'),-1);
 assert.equal(rankFoodMatch({name:'Chocolate milk'},'almond milk'),-1);
});
test('expanded restaurant aliases require both restaurant identity and requested dish',()=>{
 for(const [query,brand,item] of [['Dominos pepperoni pizza',"Domino's Pizza",'Pepperoni Pizza'],['Popeyes chicken sandwich','Popeyes Louisiana Kitchen','Chicken Sandwich'],['IHOP hash browns','IHOP','Hashbrowns'],["Raising Cane's chicken fingers","Raising Cane's",'Chicken Fingers'],['Pizza Hut pepperoni pizza','Pizza Hut','Pepperoni Pizza']]){
   const plan=planFoodSearch(query);
   assert.ok(plan.restaurant,query);
   assert.ok(rankFoodMatch({name:item,brand,source:'usda',can_log:true},plan)>0,query);
   assert.equal(rankFoodMatch({name:item,brand:'Other Restaurant',source:'usda'},plan),-1);
   assert.equal(rankFoodMatch({name:'Chocolate Cake',brand,source:'usda'},plan),-1);
 }
});
test('restaurant exact dishes rank above longer matches while retaining relevant variants',()=>{
 const foods=[{name:'Double Cheeseburger',brand:'Burger King',source:'usda',can_log:true},{name:'Cheeseburger',brand:'Burger King',source:'usda',can_log:true},{name:'Cheeseburger with Bacon',brand:'Burger King',source:'usda',can_log:true}];
 const matches=mergeFoodResults({usda:foods},'Burger King cheeseburger');
 assert.equal(matches.length,3);
 assert.equal(matches[0].name,'Cheeseburger');
});


test('changing a food query cancels both providers, even if a provider ignores cancellation',async()=>{
 const controller=new AbortController(),signals=[],callbacks=[];
 const stall=signal=>{signals.push(signal);return new Promise(()=>{})};
 const pending=searchAllFoodCatalog('egg',{
  supabaseClient:{functions:{invoke:(_name,{signal})=>stall(signal)}},
  searchPackaged:(_term,{signal})=>stall(signal),
  signal:controller.signal,backendTimeoutMs:30000,packagedTimeoutMs:30000,
  onResults:rows=>callbacks.push(rows),onDiagnostics:info=>callbacks.push(info)
 });
 await Promise.resolve();
 assert.equal(signals.length,2);
 controller.abort();
 await assert.rejects(pending,/cancelled/i);
 assert.ok(signals.every(signal=>signal.aborted));
 assert.deepEqual(callbacks,[]);
});
test('a cancelled search cannot contact providers or publish late results',async()=>{
 const controller=new AbortController();controller.abort();
 let called=0;
 await assert.rejects(searchAllFoodCatalog('egg',{
  signal:controller.signal,
  supabaseClient:{functions:{invoke:async()=>{called++;return {}}}},
  searchPackaged:async()=>{called++;return []},
  onResults:()=>called++,onDiagnostics:()=>called++
 }),/cancelled/i);
 assert.equal(called,0);
});
test('a new search succeeds after an earlier search is cancelled',async()=>{
 const controller=new AbortController();
 const old=searchAllFoodCatalog('egg',{signal:controller.signal,searchPackaged:()=>new Promise(()=>{})});
 controller.abort();
 await assert.rejects(old,/cancelled/i);
 const fresh=await searchAllFoodCatalog('banana',{searchPackaged:async()=>[{name:'Banana',source:'openfoodfacts',source_id:'new',can_log:true}]});
 assert.equal(fresh[0].name,'Banana');
});
