import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dateKey,makeFoodEntry,makeWaterEntry,summarizeDay,multipliedNutrients,
  normalizeOpenFoodFacts,recipePerServing,nutritionHistory,foodForPortion,needsNutritionReview,broaderFoodSearch,servingAmountLabel,repeatDayFoodEntries,mergeNutritionRows
} from '../src/nutritionModel.js';

const userId='11111111-1111-4111-8111-111111111111', id='22222222-2222-4222-8222-222222222222';
test('food serving multiplication stores calories and all macros',()=>{
  const food={name:'Example',calories:100,protein_g:8,carbs_g:12,fat_g:2};
  const entry=makeFoodEntry(food,{id,userId,date:'2026-11-24',meal:'Lunch',servings:2.5});
  assert.equal(entry.calories,250);assert.equal(entry.protein_g,20);
  assert.equal(entry.carbs_g,30);assert.equal(entry.fat_g,5);
  assert.equal(entry.user_id,userId);
});
test('invalid quantities and hydration amounts never save',()=>{
  assert.throws(()=>multipliedNutrients({calories:5},0));
  assert.throws(()=>makeWaterEntry({id,userId,date:'2026-11-24',oz:-4}));
  assert.throws(()=>makeFoodEntry({name:'Bad'}, {id,userId,date:'2026-11-24',meal:'Unknown'}));
});
test('soft-deleted records are not counted; hydration is independent',()=>{
  const food=makeFoodEntry({name:'Apple',calories:50,carbs_g:14},{id,userId,date:'2026-11-24',meal:'Snacks'});
  const water=makeWaterEntry({id,userId,date:'2026-11-24',oz:16});
  assert.equal(summarizeDay([food],[water],'2026-11-24').water_oz,16);
  assert.equal(summarizeDay([{...food,deleted_at:'2026-11-24T00:00:00Z'}],[], '2026-11-24').calories,0);
});
test('OFF normalization uses serving quantity and prevents fabricated nutrients',()=>{
  const p={product_name:'Rice',code:'12345678',serving_quantity:50,serving_size:'50 g',
    nutriments:{'energy-kcal_100g':200,'proteins_100g':4,'carbohydrates_100g':45,'fat_100g':1}};
  const n=normalizeOpenFoodFacts(p);
  assert.equal(n.calories,100);assert.equal(n.carbs_g,22.5);assert.equal(n.serving_grams,50);
  assert.equal(normalizeOpenFoodFacts({product_name:'Blank',nutriments:{}}),null);
});
test('recipes split ingredient nutrients by the chosen servings',()=>{
  assert.deepEqual(recipePerServing([{calories:400,protein_g:20},{calories:200,protein_g:10}],3),
    {calories:200,protein_g:10,carbs_g:0,fat_g:0});
});
test('history uses local calendar days and keeps days with zero entries',()=>{
  assert.equal(dateKey(new Date(2026,10,24,13)), '2026-11-24');
  const data=nutritionHistory([],[],'2026-11-24',7);
  assert.equal(data.length,7);assert.equal(data.at(-1).date,'2026-11-24');
  assert.equal(data[0].water_oz,0);
});


test('missing nutrition values are flagged instead of treated as measured zeroes',()=>{
  const p={product_name:'Sample',code:'1234567890',serving_quantity:100,
    nutriments:{'energy-kcal_100g':200}};
  const food=normalizeOpenFoodFacts(p);
  assert.equal(food.calories,200);
  assert.equal(food.incomplete,true);
  assert.equal(food.can_log,false);
  assert.equal(food.protein_g,0);
  assert.throws(()=>makeFoodEntry(food,{id,userId,date:'2026-12-11',meal:'Lunch'}),/Verify the nutrition label/);
  const complete={...p,nutriments:{...p.nutriments,'proteins_100g':0,'carbohydrates_100g':0,'fat_100g':0}};
  assert.equal(normalizeOpenFoodFacts(complete).incomplete,false);
});

test('Selected verified USDA gram portion scales all four nutrients, no label-only changes',()=>{
 const source={name:'Egg',source:'usda',serving_label:'100 g',serving_grams:100,
   calories:143,protein_g:12.6,carbs_g:0.7,fat_g:9.5};
 const portion=foodForPortion(source,{label:'1 large egg (50 g)',grams:50});
 assert.deepEqual([portion.calories,portion.protein_g,portion.carbs_g,portion.fat_g],[71.5,6.3,0.4,4.8]);
 assert.equal(portion.serving_label,'1 large egg (50 g)');
 assert.equal(source.calories,143);
 assert.throws(()=>foodForPortion(source,{label:'Bad',grams:0}),/valid portion/);
});
test('Past USDA anomalies are flagged for review without overwriting history',()=>{
 assert.equal(needsNutritionReview({source:'usda',calories:1026,protein_g:26,carbs_g:1.4,fat_g:19}),true);
 assert.equal(needsNutritionReview({source:'usda',calories:286,protein_g:26,carbs_g:1.4,fat_g:19}),false);
});
test('Restaurant breakfast query offers shorter, clearer search',()=>{
 assert.equal(broaderFoodSearch('Chick-fil-A breakfast'),'Chick-fil-A');
 assert.equal(broaderFoodSearch("Marco's Pizza"),'');
});

test('100g USDA records explicitly disclose weight portions, not food item count',()=>{
 assert.equal(servingAmountLabel({source:'usda',serving_label:'100 g'}),'Amount (100 g portions)');
 assert.equal(servingAmountLabel({source:'usda',serving_label:'100g'}),'Amount (100 g portions)');
 assert.equal(servingAmountLabel({source:'usda',serving_label:'6 nuggets'}),'Amount');
 assert.equal(servingAmountLabel({source:'manual',serving_label:'100 g'}),'Amount');
})


test('US serving choices preserve grams, exact weight conversions and verified household portions',async()=>{
 const {servingChoices,preferredServing,foodForPortion}=await import('../src/nutritionModel.js')
 const food={name:'Bread',serving_label:'100 g',serving_grams:100,calories:250,protein_g:10,carbs_g:45,fat_g:4,serving_options:[{label:'1 slice (40 g)',grams:40}]}
 const options=servingChoices(food)
 assert.equal(options[Number(preferredServing(food))].label,'1 slice (40 g)')
 assert.equal(foodForPortion(food,options[0]).calories,100)
 assert.equal(foodForPortion(food,options.find(x=>x.label==='1 oz (weight)')).calories,70.9)
 assert.equal(servingChoices({...food,serving_options:[]}).some(x=>x.label.includes('slice')),false)
 assert.equal(preferredServing({...food,serving_options:[]}),'default')
 assert.deepEqual(servingChoices({name:'Meal',serving_label:'1 serving'}),[])
})


test('fluid servings cannot be silently converted to mass, and saved weight labels remain editable',async()=>{
 const {servingChoices,servingMassGrams}=await import('../src/nutritionModel.js')
 const drink=normalizeOpenFoodFacts({product_name:'Juice',serving_size:'240 ml',serving_quantity:240,nutriments:{'energy-kcal_serving':100}})
 assert.equal(drink.serving_label,'240 ml')
 assert.equal(drink.serving_grams,null)
 assert.deepEqual(servingChoices(drink),[])
 assert.equal(servingMassGrams({serving_label:'1 slice (40 g)'}),40)
 assert.equal(servingMassGrams({serving_label:'4 oz (weight)'}),113.3980925)
 assert.equal(servingMassGrams({serving_label:'1 cup'}),0)
})


test('public catalog weight contradicting macros is preview only, without changing prior diary rows',()=>{
 const food=normalizeOpenFoodFacts({product_name:'Burrito',nutriments:{'energy-kcal_100g':682,'proteins_100g':35,'carbohydrates_100g':50,'fat_100g':38}})
 assert.equal(food.can_log,false)
 assert.equal(needsNutritionReview(food),true)
 const row={source:'openfoodfacts',serving_label:'100g',quantity:1,calories:682,protein_g:35,carbs_g:50,fat_g:38}
 assert.equal(needsNutritionReview(row),true)
 assert.equal(needsNutritionReview({...row,serving_label:'1 burrito'}),false)
 assert.equal(needsNutritionReview({...row,quantity:2}),false)
 assert.equal(needsNutritionReview({...row,serving_label:'240 ml'}),false)
 assert.equal(servingAmountLabel(food),'Amount (100 g portions)')
})

test('repeat day fills only empty meal slots for the same account',()=>{
 const prev='2026-12-04',next='2026-12-05';let n=0;
 const row=(meal,entry_date,user=userId)=>({id:String(++n),user_id:user,entry_date,meal,name:meal,quantity:1,serving_label:'1 cup',calories:123.4,protein_g:5,carbs_g:15,fat_g:2});
 const rows=[row('Breakfast',prev),row('Lunch',prev),row('Lunch',next),row('Dinner',prev,'another'),{...row('Snacks',prev),deleted_at:'now'}];
 const result=repeatDayFoodEntries(rows,{userId,fromDate:prev,toDate:next,uuid:()=>String(++n)});
 assert.equal(result.length,1);assert.equal(result[0].meal,'Breakfast');assert.equal(result[0].calories,123.4);
 assert.equal(repeatDayFoodEntries([...rows,...result],{userId,fromDate:prev,toDate:next,uuid:()=>String(++n)}).length,0);
});

test('nutrition replay reconciliation preserves deletions, newer server edits and account isolation',()=>{
 const a={id:'water-a',user_id:userId,entry_date:'2026-12-11',amount_oz:8,updated_at:'2026-12-11T10:00:00Z'}
 const edited={...a,amount_oz:12,updated_at:'2026-12-11T11:00:00Z'}
 const removed={...edited,deleted_at:'2026-12-11T12:00:00Z',updated_at:'2026-12-11T12:00:00Z'}
 assert.deepEqual(mergeNutritionRows(userId,[a],[edited]),[edited])
 assert.deepEqual(mergeNutritionRows(userId,[],[edited]),[edited])
 assert.deepEqual(mergeNutritionRows(userId,[edited],[a]),[edited])
 assert.deepEqual(mergeNutritionRows(userId,[a],[edited,removed]),[removed])
 assert.equal(summarizeDay([],mergeNutritionRows(userId,[a],[removed]),a.entry_date).water_oz,0)
 assert.deepEqual(mergeNutritionRows('another-account',[a],[edited]),[])
})

test('OFF serving-only nutrition never masquerades as 100 g and mixed bases are not combined',()=>{
 const complete={'energy-kcal_serving':120,proteins_serving:4,carbohydrates_serving:20,fat_serving:2}
 const serving=normalizeOpenFoodFacts({product_name:'Crackers',serving_size:'5 crackers',nutriments:complete})
 assert.equal(serving.serving_label,'5 crackers')
 assert.equal(serving.serving_grams,null)
 assert.equal(serving.calories,120)
 assert.equal(serving.incomplete,false)
 const mixed=normalizeOpenFoodFacts({product_name:'Mixed',serving_size:'5 crackers',nutriments:{...complete,'energy-kcal_100g':400}})
 assert.equal(mixed.serving_label,'100 g')
 assert.equal(mixed.calories,400)
 assert.equal(mixed.can_log,false)
 const unknown=normalizeOpenFoodFacts({product_name:'Unknown portion',nutriments:complete})
 assert.equal(unknown.can_log,false)
 assert.equal(unknown.serving_grams,null)
})
test('OFF explicit liquid units preserve volume and known zero differs from missing nutrients',()=>{
 const nutrients={'energy-kcal_100g':50,proteins_100g:0,carbohydrates_100g:12,fat_100g:0}
 const juice=normalizeOpenFoodFacts({product_name:'Juice',serving_quantity:240,serving_quantity_unit:'ml',nutriments:nutrients})
 assert.equal(juice.serving_label,'240 ml')
 assert.equal(juice.serving_grams,null)
 assert.equal(juice.calories,120)
 assert.equal(juice.carbs_g,28.8)
 assert.equal(juice.incomplete,false)
 const reference=normalizeOpenFoodFacts({product_name:'Juice',serving_size:'1 glass (240 ml)',nutriments:nutrients})
 assert.equal(reference.serving_label,'100 ml')
 assert.equal(servingAmountLabel(reference),'Amount (100 ml portions)')
 assert.equal(normalizeOpenFoodFacts({product_name:'Bad',nutriments:{...nutrients,fat_100g:-2}}).can_log,false)
})

test('inconsistent explicit packaged serving weights are not loggable',()=>{
 const nutrients={'energy-kcal_100g':200,proteins_100g:10,carbohydrates_100g:30,fat_100g:4};
 const base={product_name:'Crackers',serving_size:'5 crackers (30 g)',serving_quantity_unit:'g',nutriments:nutrients};
 const bad=normalizeOpenFoodFacts({...base,serving_quantity:100});
 assert.equal(bad.can_log,false);
 assert.match(bad.validation_warning,/disagree/);
 assert.throws(()=>makeFoodEntry(bad,{id,userId,date:'2026-12-14',meal:'Lunch'}),/Verify/);
 const good=normalizeOpenFoodFacts({...base,serving_quantity:30});
 assert.notEqual(good.can_log,false);
 assert.equal(good.calories,60);
 assert.notEqual(normalizeOpenFoodFacts({...base,serving_quantity:30.2}).can_log,false);
 const units=normalizeOpenFoodFacts({...base,serving_quantity:30,serving_quantity_unit:'ml'});
 assert.equal(units.can_log,false);
});
