import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeFatSecretFood,normalizeFatSecretBarcode,normalizeFatSecretSuggestions,expandUpce} from '../supabase/functions/nutrition-search/fatSecretPremier.js';
import {signFatSecretUrl} from '../supabase/functions/nutrition-search/fatSecretOAuth.js';
import {isDeviceNutrition,assertCloudNutrition,saveDeviceNutrition,readDeviceNutrition,withDeviceNutrition,withoutDeviceNutrition} from '../src/deviceNutrition.js';
import {makeFoodEntry,repeatMealEntries,summarizeDay,needsNutritionReview} from '../src/nutritionModel.js';
import {mergeAccountBackup} from '../src/accountBackup.js';
import {queueUpserts,upsertOfflineFirst} from '../src/offline.js';
const owner='owner',date='2026-12-15';
const fakeStorage=()=>{const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)}};
const providerFood={food_id:'123',food_name:'Example breakfast bowl',brand_name:'Example Restaurant',servings:{serving:[
 {serving_id:'42',serving_description:'1 bowl',metric_serving_amount:'200',metric_serving_unit:'g',number_of_units:'1',calories:'400',protein:'20',carbohydrate:'35',fat:'20',is_default:'1'},
 {serving_id:'0',serving_description:'100 g',metric_serving_amount:'100',metric_serving_unit:'g',number_of_units:'100',calories:'200',protein:'10',carbohydrate:'17.5',fat:'10'},
 {serving_id:'99',serving_description:'Unknown',calories:'300',protein:'',carbohydrate:'15',fat:'2'}
]}};
const verified=()=>normalizeFatSecretFood({food:providerFood},'123');
const entry=()=>makeFoodEntry(verified(),{id:'entry-1',userId:owner,date,meal:'Lunch',servings:1.5});
test('Premier details keep actual serving nutrition and reject absent or mismatched records',()=>{
 const food=verified();
 assert.equal(food.serving_id,'42');assert.equal(food.calories,400);assert.equal(food.provider_servings.length,2);
 assert.equal(food.provider_servings[1].calories,200);
 assert.equal(food.device_only,true);assert.equal(food.can_log,true);
 assert.equal(normalizeFatSecretFood({food:providerFood},'999'),null);
 assert.equal(normalizeFatSecretFood({food:{...providerFood,servings:{serving:providerFood.servings.serving[2]}}}),null);
 assert.equal(needsNutritionReview({source:'fatsecret',can_log:true,calories:10}),true);
});
test('barcode normalization and autocomplete validate provider response shapes',()=>{
 assert.equal(normalizeFatSecretBarcode('12345678'),'0000012345678');
 assert.equal(normalizeFatSecretBarcode('123456789012'),'0123456789012');
 assert.equal(normalizeFatSecretBarcode('11234567890123'),'');
 assert.equal(expandUpce('04252614'),'042100005264');
 assert.equal(expandUpce('04252615'),'');
 assert.deepEqual(normalizeFatSecretSuggestions({suggestions:{suggestion:['rice','rice',null,'rice bowl']}}),['rice','rice bowl']);
});
test('OAuth signing applies to the documented endpoint and rejects an unrelated host',async()=>{
 const credentials={consumerKey:'test-key',consumerSecret:'test-secret',nonce:'nonce',timestamp:123456};
 const url=new URL(await signFatSecretUrl('https://platform.fatsecret.com/rest/food/v6?food_id=123&format=json',credentials));
 assert.equal(url.searchParams.get('food_id'),'123');assert.ok(url.searchParams.get('oauth_signature'));
 assert.equal(url.searchParams.has('test-secret'),false);
 await assert.rejects(signFatSecretUrl('https://example.com/rest/food/v6',credentials),/Invalid provider endpoint/);
});
test('device-only diary saves exact amounts, remains account isolated, and survives cloud refresh',()=>{
 const store=fakeStorage(),row=entry();
 assert.equal(row.calories,600);assert.equal(row.protein_g,30);assert.equal(row.serving_id,'42');
 saveDeviceNutrition(owner,[{bucket:'entries',row}],store);
 assert.deepEqual(readDeviceNutrition('other',store).entries,[]);
 const state=withDeviceNutrition({entries:[{id:'usda',user_id:owner,entry_date:date,calories:100}],foods:[]},owner,store);
 assert.equal(summarizeDay(state.entries,[],date).calories,700);
 assert.equal(withoutDeviceNutrition(state).entries.length,1);
 saveDeviceNutrition(owner,[{bucket:'entries',row:{...row,deleted_at:'2026-12-15T12:00:00Z'}}],store);
 assert.equal(summarizeDay(withDeviceNutrition({entries:[],foods:[]},owner,store).entries,[],date).calories,0);
 assert.throws(()=>saveDeviceNutrition('other',[{bucket:'entries',row}],store),/Invalid/);
});
test('device storage failure never acknowledges a saved diary',()=>{
 const store={getItem:()=>null,setItem:()=>{throw Error('quota')}};
 assert.throws(()=>saveDeviceNutrition(owner,[{bucket:'entries',row:entry()}],store),/quota/);
});
test('repeated meals and nested recipes retain restricted provenance',()=>{
 const rows=repeatMealEntries([entry()],{userId:owner,fromDate:date,toDate:'2026-12-16',meal:'Lunch',uuid:()=> 'next'});
 assert.equal(rows.length,1);assert.equal(rows[0].device_only,true);assert.equal(rows[0].calories,600);
 assert.throws(()=>assertCloudNutrition('nutrition_entries',rows[0]),/device-only/);
 const recipe={source:'recipe',ingredients:[{source:'fatsecret',calories:400}]};
 assert.equal(isDeviceNutrition(recipe),true);
 assert.throws(()=>assertCloudNutrition('nutrition_foods',recipe),/device-only/);
});
test('direct upserts, queue insertion and account backup restore reject restricted rows before network writes',async()=>{
 const row=entry();let writes=0;
 const client={from:()=>{writes++;throw Error('Unexpected network request')}};
 const result=await upsertOfflineFirst(client,{userId:owner,table:'nutrition_entries',payload:row});
 assert.match(result.error.message,/device-only/);
 await assert.rejects(queueUpserts([{userId:owner,table:'nutrition_entries',payload:row}]),/device-only/);
 await assert.rejects(mergeAccountBackup(client,{format:'WorkoutBoard Backup',version:3,tables:{nutrition_entries:[row]}},{userId:owner}),/device-only/);
 assert.equal(writes,0);
});
