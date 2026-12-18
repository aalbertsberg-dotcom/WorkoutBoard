const {test,expect}=require('@playwright/test')

 // These search/UI tests exercise real client persistence against a disposable
 // PostgREST double, not the unresolvable smoke-test Supabase hostname.
 // Keep the online path enabled: the revision guard must read before inserting.
async function mockOnlineDiary(page){
  const tables=new Map(),reads=new Set(),writes=[];
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'*'};
  const reply=(route,status,body)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
  await page.route(/\/rest\/v1\//,async route=>{
    const req=route.request(),url=new URL(req.url()),table=url.pathname.split('/').at(-1);
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(!tables.has(table))tables.set(table,new Map());
    const rows=tables.get(table);
    const owner=url.searchParams.get('user_id')?.replace(/^eq\./,'');
    const id=url.searchParams.get('id')?.replace(/^eq\./,'');
    if(req.method()==='GET'){
      if(owner&&id)reads.add(table+':'+owner+':'+id);
      return reply(route,200,[...rows.values()].filter(row=>(!owner||row.user_id===owner)&&(!id||row.id===id)));
    }
    if(req.method()==='POST'){
      const row=req.postDataJSON();
      const guarded=['nutrition_entries','nutrition_foods','hydration_entries'].includes(table);
      if(guarded&&(!reads.has(table+':'+row.user_id+':'+row.id)||!req.headers().prefer?.includes('resolution=ignore-duplicates')))
        return reply(route,400,{message:'Expected owner-scoped read and insert-only replay'});
      const key=row.id||row.user_id;
      if(guarded&&rows.has(key))return reply(route,200,[]);
      rows.set(key,row);writes.push({table,row});
      return reply(route,201,[row]);
    }
    if(req.method()==='PATCH'){
      const row=req.postDataJSON(),previous=rows.get(id);
      const stamp=url.searchParams.get('updated_at')?.replace(/^eq\./,'');
      if(!owner||!id||!stamp||!reads.has(table+':'+owner+':'+id))return reply(route,400,{message:'Expected owner-scoped revision CAS'});
      if(!previous||previous.user_id!==owner||previous.updated_at!==stamp)return reply(route,200,[]);
      const merged={...previous,...row};rows.set(id,merged);writes.push({table,row:merged});
      return reply(route,200,[merged]);
    }
    return reply(route,405,{message:'Unexpected diary fixture method'});
  });
  return {writes,tables};
}

async function visitOffline(page){
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false})
  })
  await page.goto('/tests/fixtures/nutrition.html')
  await expect(page.getByRole('heading',{name:'Nutrition & hydration'})).toBeVisible()
}
test('Offline water entries persist after reload, with user-selectable macro mode',async({page})=>{
  await visitOffline(page)
  await page.getByRole('button',{name:'+ 8 oz'}).click()
  await expect(page.locator('.nutrition-water-card')).toContainText('8 / 64 oz')
  await page.getByRole('button',{name:'Macros',exact:true}).click()
  await expect(page.getByRole('button',{name:'Macros',exact:true})).toHaveAttribute('aria-pressed','true')
  await page.reload()
  await expect(page.locator('.nutrition-water-card')).toContainText('8 / 64 oz')
  await expect(page.getByRole('button',{name:'Macros',exact:true})).toHaveAttribute('aria-pressed','true')
})
test('Custom food logs macros and supports confirmation before deleting',async({page})=>{
  await visitOffline(page)
  await page.getByRole('button',{name:'Add food',exact:true}).click()
  await page.locator('.nutrition-custom summary').click()
  const inputs=page.locator('.nutrition-custom-fields input')
  await expect(inputs.nth(0)).toHaveAttribute('inputmode','text')
  await expect(inputs.nth(1)).toHaveAttribute('inputmode','text')
  await expect(inputs.nth(2)).toHaveAttribute('inputmode','text')
  await expect(inputs.nth(3)).toHaveAttribute('inputmode','decimal')
  await inputs.nth(0).fill('Test oats')
  await inputs.nth(3).fill('120')
  await inputs.nth(4).fill('6')
  await inputs.nth(5).fill('20')
  await inputs.nth(6).fill('3')
  await page.getByRole('button',{name:'Save custom food'}).click()
  await expect(page.getByRole('heading',{name:'Log Test oats'})).toBeVisible()
  await page.getByRole('button',{name:'Log food',exact:true}).click()
  await expect(page.locator('.nutrition-food-diary')).toContainText('Test oats')
  await expect(page.locator('.nutrition-food-diary')).toContainText('120 kcal')
  await page.getByRole('button',{name:'Save meal'}).click()
  const mealDialog=page.getByRole('alertdialog',{name:'Name this reusable meal'})
  await expect(mealDialog).toBeVisible()
  await mealDialog.getByRole('button',{name:'Save'}).click()
  await page.getByRole('button',{name:'Saved',exact:true}).click()
  await expect(page.locator('.nutrition-saved-row').filter({hasText:'Breakfast meal'})).toHaveCount(1)
  await page.getByRole('button',{name:'Food diary',exact:true}).click()
  await page.locator('.nutrition-entry').filter({hasText:'Test oats'}).getByRole('button',{name:'Remove'}).click()
  const dialog=page.getByRole('alertdialog',{name:'Remove saved nutrition entry?'})
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button',{name:'Keep'}).click()
  await expect(page.locator('.nutrition-food-diary')).toContainText('Test oats')
  await page.locator('.nutrition-entry').filter({hasText:'Test oats'}).getByRole('button',{name:'Remove'}).click()
  await page.getByRole('alertdialog').getByRole('button',{name:'Remove'}).click()
  await expect(page.locator('.nutrition-food-diary')).not.toContainText('Test oats')
})


test('Public food search matches query and empty calorie meter is not a green button',async({page})=>{
  const {writes:diaryWrites}=await mockOnlineDiary(page);
  const calls=[];
  await page.route('https://search.openfoodfacts.org/search**',async route=>{
    const url=new URL(route.request().url());
    calls.push(url);
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},
      body:JSON.stringify({count:2,hits:[
        {product_name:'Pepper Jack Cheese',code:'1234567890123',brands:'Test Dairy',
          serving_size:'30 g',serving_quantity:30,nutriments:{
            'energy-kcal_100g':300,'proteins_100g':20,
            'carbohydrates_100g':3,'fat_100g':25
          }},
        {product_name:'Fromage Blanc Nature',code:'8765432109876',
          serving_size:'100 g',serving_quantity:100,nutriments:{'energy-kcal_100g':80}}
      ]})});
  });
  await page.goto('/tests/fixtures/nutrition.html');
  await expect(page.getByRole('heading',{name:'Nutrition & hydration'})).toBeVisible();
  const meter=page.locator('.nutrition-summary .nutrient-meter.is-emphasized').first();
  await expect(meter).toBeVisible();
  await expect(meter).not.toHaveClass(/\bprimary\b/);
  const initial=await meter.evaluate(node=>({
    background:getComputedStyle(node).backgroundColor,
    fillWidth:node.querySelector('.nutrient-meter-track>div').getBoundingClientRect().width
  }));
  expect(initial.background).toBe('rgba(0, 0, 0, 0)');
  expect(initial.fillWidth).toBe(0);
  await page.getByRole('button',{name:'Add food',exact:true}).click();
  await page.getByRole('searchbox',{name:'Food search'}).fill('pepper jack');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.locator('.nutrition-results button')).toHaveCount(1);
  await expect(page.locator('.nutrition-results')).toContainText('Pepper Jack Cheese');
  expect(calls).toHaveLength(1);
  expect(calls[0].pathname).toBe('/search');
  expect(calls[0].searchParams.get('q')).toBe('pepper jack');
  await page.locator('.nutrition-results button').click();
  await page.getByRole('button',{name:'Log food',exact:true}).click();
  await expect(page.locator('.nutrition-food-diary')).toContainText('Pepper Jack Cheese');
  expect(diaryWrites.filter(({table})=>table==='nutrition_entries')).toHaveLength(1);
  expect(diaryWrites.find(({table})=>table==='nutrition_entries').row).toMatchObject({user_id:'00000000-0000-4000-8000-000000000087'});
  const after=await meter.evaluate(node=>{
    const track=node.querySelector('.nutrient-meter-track');
    const fill=track.firstElementChild;
    return {trackWidth:track.getBoundingClientRect().width,fillWidth:fill.getBoundingClientRect().width};
  });
  expect(after.fillWidth).toBeGreaterThan(0);
  expect(after.fillWidth).toBeLessThan(after.trackWidth);
});


test('Egg search falls back to product catalog and cached results remain available offline',async({page})=>{
  const requested=[];
  await page.route('https://search.openfoodfacts.org/search**',async route=>{
    requested.push('dedicated');
    await route.fulfill({status:503,contentType:'application/json',body:'{"error":"offline"}',
      headers:{'access-control-allow-origin':'*'}});
  });
  await page.route('https://world.openfoodfacts.org/cgi/search.pl**',async route=>{
    requested.push('legacy');
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},
      body:JSON.stringify({products:[{product_name:'Eggs large',code:'5599000011111',
        serving_size:'1 egg',serving_quantity:50,
        nutriments:{'energy-kcal_100g':140,'proteins_100g':13,
          'carbohydrates_100g':1,'fat_100g':9}}]})});
  });
  await page.goto('/tests/fixtures/nutrition.html');
  await page.getByRole('button',{name:'Add food',exact:true}).click();
  const field=page.getByRole('searchbox',{name:'Food search'});
  await field.fill('Eggs');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.locator('.nutrition-results')).toContainText('Eggs large');
  expect(requested).toEqual(['dedicated','legacy']);
  await page.reload();
  await page.getByRole('button',{name:'Add food',exact:true}).click();
  await field.fill('Eggs');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.locator('.nutrition-results')).toContainText('Eggs large');
  await expect(page.locator('.nutrition-status')).toContainText('previously found foods');
  expect(requested).toEqual(['dedicated','legacy']);
});


test('USDA nutrition is loggable while FatSecret restaurant data remains preview-only',async({page})=>{
  await mockOnlineDiary(page);
  await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>{
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization, apikey, content-type'},
      body:JSON.stringify({
        usda:[{name:'Beef burger patty',brand:'',source:'usda',source_id:'1099881',
          calories:250,protein_g:26,carbs_g:0,fat_g:18,serving_label:'100 g',can_log:true}],
        fatsecret:[{name:'Cheeseburger',brand:'Example Restaurant',source:'fatsecret',source_id:'120009',
          description:'Per 1 serving - Calories: 300kcal | Protein: 15g',can_log:false,
          source_url:'https://foods.fatsecret.com/calories-nutrition/example/cheeseburger'}],
        providers:{usda:'ok',fatsecret:'ok'}
      })
    });
  });
  await page.route('https://search.openfoodfacts.org/search**',async route=>{
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}'});});
  await page.route('https://world.openfoodfacts.org/cgi/search.pl**',async route=>{
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},body:'{"products":[]}'});});
  await page.route('https://us.openfoodfacts.org/cgi/search.pl**',async route=>{
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},body:'{"products":[]}'});});
  await page.goto('/tests/fixtures/nutrition.html');
  await page.getByRole('button',{name:'Add food',exact:true}).click();
  await page.getByRole('searchbox',{name:'Food search'}).fill('burger');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.locator('.nutrition-results')).toContainText('Beef burger patty');
  await expect(page.locator('.nutrition-results')).toContainText('Example Restaurant');
  const restaurantResult=page.locator('.nutrition-results button').filter({hasText:'Example Restaurant'});
  await expect(restaurantResult.locator('.nutrition-result-brand')).toHaveText('Example Restaurant');
  await expect(restaurantResult).not.toContainText('FatSecret');
  await expect(page.locator('.nutrition-provider-attribution a')).toHaveText('Powered by fatsecret Platform API');
  await restaurantResult.click();
  await expect(page.locator('.nutrition-provider-preview .nutrition-result-brand')).toHaveText('Example Restaurant');
  await expect(page.locator('.nutrition-provider-preview .nutrition-provider-attribution a')).toHaveText('Powered by fatsecret Platform API');
  await expect(page.locator('.nutrition-provider-preview')).toContainText('previews only');
  await expect(page.getByRole('button',{name:'Log food',exact:true})).toHaveCount(0);
  await page.locator('.nutrition-provider-preview').getByRole('button',{name:'Close preview'}).click();
  await page.locator('.nutrition-results button').filter({hasText:'USDA'}).click();
  await expect(page.getByRole('button',{name:'Log food',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Log food',exact:true}).click();
  await expect(page.locator('.nutrition-food-diary')).toContainText('Beef burger patty');
});


test('Mobile results have one scroller, non-overlapping cards, and compact log selection',async({page})=>{
  await mockOnlineDiary(page);
  const foods=Array.from({length:14},(_,i)=>({
    name:'Chicken breast '+(i+1),brand:'',source:'usda',source_id:'food-'+i,
    calories:165+i,protein_g:31,carbs_g:0,fat_g:4,serving_label:'100 g',can_log:true
  }));
  await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>{
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},
      body:JSON.stringify({usda:foods,fatsecret:[],providers:{usda:'ok',fatsecret:'not_configured'}})});
  });
  for(const domain of ['search.openfoodfacts.org/search','world.openfoodfacts.org/cgi/search.pl','us.openfoodfacts.org/cgi/search.pl']){
    await page.route('https://'+domain+'**',async route=>route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},
      body:JSON.stringify(domain.includes('openfoodfacts.org/search')?{hits:[]}:{products:[]})}));
  }
  await page.goto('/tests/fixtures/nutrition.html');
  await page.getByRole('button',{name:'Add food',exact:true}).click();
  await page.getByRole('searchbox',{name:'Food search'}).fill('Chicken breast');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.locator('.nutrition-results button')).toHaveCount(8);
  await expect(page.getByRole('button',{name:/Show more/})).toBeVisible();
  const layout=await page.locator('.nutrition-results').evaluate(el=>{
    const children=[...el.querySelectorAll('button')];
    const rects=children.map(node=>node.getBoundingClientRect());
    return {overflow:getComputedStyle(el).overflowY,
      collisions:rects.some((r,i)=>i>0&&r.top<rects[i-1].bottom-0.5),
      width:el.getBoundingClientRect().width,
      outside:rects.some(r=>r.right>el.getBoundingClientRect().right+1)};
  });
  expect(layout.overflow).toBe('visible');
  expect(layout.collisions).toBe(false);
  expect(layout.outside).toBe(false);
  await page.getByRole('button',{name:/Show more/}).click();
  await expect(page.locator('.nutrition-results button')).toHaveCount(14);
  await page.locator('.nutrition-results button').first().click();
  await expect(page.locator('.nutrition-results')).toHaveCount(0);
  await expect(page.locator('.nutrition-selection-panel')).toBeVisible();
  await expect(page.getByRole('button',{name:'Log food',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Log food',exact:true}).click();
  await expect(page.locator('.nutrition-food-diary')).toContainText('Chicken breast 1');
});
test('Marco’s Pizza only shows matching places and clears old results when query edited',async({page})=>{
  await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>{
    const query=route.request().postDataJSON()?.query||'';
    if(query==="Marco's Pizza")await new Promise(resolve=>setTimeout(resolve,700));
    const foods=query==="Marco's Pizza"?[
      {name:'PIZZA HUT Cheese Pizza',brand:'',source:'usda',calories:280,serving_label:'100 g',can_log:true},
      {name:"Marco's Pizza Pepperoni",brand:'',source:'usda',calories:300,serving_label:'100 g',can_log:true}
    ]:[{name:'Chicken breast',source:'usda',calories:165,serving_label:'100 g',can_log:true}];
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},
      body:JSON.stringify({usda:foods,fatsecret:[],providers:{usda:'ok',fatsecret:'not_configured'}})});
  });
  await page.route('https://search.openfoodfacts.org/search**',async route=>
    route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}'}));
  for(const host of ['world','us']){
    await page.route('https://'+host+'.openfoodfacts.org/cgi/search.pl**',async route=>
      route.fulfill({status:200,contentType:'application/json',
        headers:{'access-control-allow-origin':'*'},body:'{"products":[]}'}));
  }
  await page.goto('/tests/fixtures/nutrition.html');
  await page.getByRole('button',{name:'Add food',exact:true}).click();
  const field=page.getByRole('searchbox',{name:'Food search'});
  await field.fill("Marco's Pizza");
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await field.fill('Chicken breast');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.locator('.nutrition-results')).toContainText('Chicken breast');
  await page.waitForTimeout(850); // earlier slower request must never overwrite
  await expect(page.locator('.nutrition-results')).not.toContainText('Marco');
  await expect(page.locator('.nutrition-results-top')).toContainText('"Chicken breast"');
  await field.fill("Marco's Pizza");
  await expect(page.locator('.nutrition-results')).toHaveCount(0);
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.locator('.nutrition-results button')).toHaveCount(1);
  await expect(page.locator('.nutrition-results')).toContainText("Marco's Pizza Pepperoni");
  await expect(page.locator('.nutrition-results')).not.toContainText('PIZZA HUT');
});

test('Food diary keeps meal selection and offers Add another or Done after logging',async({page})=>{
  await mockOnlineDiary(page);
 await page.goto('/tests/fixtures/nutrition.html')
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await page.locator('.nutrition-custom summary').click()
 const fields=page.locator('.nutrition-custom-fields input')
 await fields.nth(0).fill('Test snack')
 await fields.nth(3).fill('140')
 await fields.nth(4).fill('4')
 await fields.nth(5).fill('24')
 await fields.nth(6).fill('3')
 await page.getByRole('button',{name:'Save custom food'}).click()
 await page.locator('.nutrition-selection select').first().selectOption('Snacks')
 await page.getByRole('button',{name:'Log food',exact:true}).click()
 await expect(page.locator('.nutrition-added')).toContainText('Added to Snacks')
 await page.getByRole('button',{name:'Add another'}).click()
 await expect(page.getByRole('searchbox',{name:'Food search'})).toBeFocused()
 await page.getByRole('button',{name:'Food diary',exact:true}).click()
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await expect(page.locator('.nutrition-selection select').first()).toHaveCount(0)
 await page.reload()
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await page.locator('.nutrition-suggestions button').filter({hasText:'Test snack'}).first().click()
 await expect(page.locator('.nutrition-selection select').first()).toHaveValue('Snacks')
})
test('USDA verified serving sizes scale live calories and protect bad records',async({page})=>{
  await mockOnlineDiary(page);
 const foods=[
  {name:'Egg, whole',source:'usda',source_id:'111',serving_label:'100 g',serving_grams:100,
   serving_options:[{label:'100 g',grams:100},{label:'1 large egg (50 g)',grams:50}],
   calories:143,protein_g:12.6,carbs_g:.7,fat_g:9.5,can_log:true},
  {name:'Egg, suspicious calories',source:'usda',source_id:'112',serving_label:'100 g',serving_grams:100,
   calories:513,protein_g:12.6,carbs_g:.7,fat_g:9.5,can_log:false,
   validation_warning:'Calories conflict with other nutrients'}
 ];
 await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>
   route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},
   body:JSON.stringify({usda:foods,fatsecret:[],providers:{usda:'ok',fatsecret:'not_configured'}})}))
 await page.route('https://search.openfoodfacts.org/search**',async route=>
   route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}'}))
 for(const prefix of ['world','us']){
   await page.route('https://'+prefix+'.openfoodfacts.org/cgi/search.pl**',async route=>
     route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"products":[]}'}))
 }
 await page.goto('/tests/fixtures/nutrition.html')
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await page.getByRole('searchbox',{name:'Food search'}).fill('egg')
 await page.getByRole('button',{name:'Search',exact:true}).click()
 await page.locator('.nutrition-results button').filter({hasText:'Egg, whole'}).click()
 await expect(page.getByRole('button',{name:'Log food',exact:true})).toBeVisible()
 await expect(page.getByRole('combobox',{name:'Serving size'})).toHaveValue('0')
 await page.getByRole('combobox',{name:'Serving size'}).selectOption({label:'1 oz (weight)'})
 await expect(page.locator('.nutrition-live-totals')).toContainText('40.5 kcal')
 await page.getByRole('combobox',{name:'Serving size'}).selectOption({label:'1 large egg (50 g)'})
 await expect(page.locator('.nutrition-live-totals')).toContainText('71.5 kcal')
 await page.getByRole('button',{name:'Log food',exact:true}).click()
 await expect(page.locator('.nutrition-food-diary')).toContainText('71.5 kcal')
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await page.getByRole('searchbox',{name:'Food search'}).fill('egg')
 await page.getByRole('button',{name:'Search',exact:true}).click()
 await page.locator('.nutrition-results button').filter({hasText:'suspicious calories'}).click()
 await expect(page.locator('.nutrition-provider-preview')).toContainText('need verification')
 await expect(page.getByRole('button',{name:'Log food',exact:true})).toHaveCount(0)
})
test('Search suggestions shorten restaurant breakfast queries and barcode tools stay collapsed',async({page})=>{
 await page.goto('/tests/fixtures/nutrition.html')
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await expect(page.getByRole('searchbox',{name:'Food search'})).toBeFocused()
 await page.getByRole('searchbox',{name:'Food search'}).fill('Chick-fil-A breakfast')
 await expect(page.locator('.nutrition-search-suggestion')).toContainText('Chick-fil-A')
 await expect(page.getByRole('button',{name:'Look up'})).not.toBeVisible()
 await page.getByText('Scan barcode or enter a code').click()
 await expect(page.getByRole('button',{name:'Look up'})).toBeVisible()
})


test('Quick Add food hides full dashboard while keeping diary navigation',async({page})=>{
 await page.goto('/tests/fixtures/nutrition.html')
 await expect(page.locator('.nutrition-summary')).toBeVisible()
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await expect(page.locator('.nutrition-summary')).toHaveCount(0)
 await expect(page.locator('.nutrition-water-card')).toHaveCount(0)
 await expect(page.locator('.nutrition-search-intro')).toContainText('Adding to Breakfast')
 await expect(page.getByRole('searchbox',{name:'Food search'})).toBeFocused()
 await page.locator('.nutrition-search-intro').getByRole('button',{name:'Diary'}).click()
 await expect(page.locator('.nutrition-summary')).toBeVisible()
});


test('Egg results rank ordinary USDA eggs first and explain 100 g versus two eggs',async({page})=>{
 const backend=[
  {name:'Snickers Easter Chocolate Egg',brand:'Snickers',source:'usda',source_id:'snickers',
    data_type:'Branded',serving_label:'100 g',serving_grams:100,calories:500,protein_g:5,
    carbs_g:65,fat_g:25,can_log:true},
  {name:'Egg, whole, raw',brand:'',source:'usda',source_id:'egg-raw',data_type:'Foundation',
    serving_label:'100 g',serving_grams:100,calories:143,protein_g:12.6,carbs_g:.7,
    fat_g:9.5,can_log:true},
 ];
 await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>
   route.fulfill({status:200,contentType:'application/json',
     headers:{'access-control-allow-origin':'*'},
     body:JSON.stringify({usda:backend,fatsecret:[],providers:{usda:'ok',fatsecret:'ok'}})}));
 await page.route('https://search.openfoodfacts.org/search**',async route=>route.fulfill({
   status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}' }));
 for(const host of ['world','us']){
   await page.route('https://'+host+'.openfoodfacts.org/cgi/search.pl**',async route=>route.fulfill({
     status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"products":[]}' }));
 }
 await page.goto('/tests/fixtures/nutrition.html');
 await page.getByRole('button',{name:'Add food',exact:true}).click();
 await page.getByRole('searchbox',{name:'Food search'}).fill('Egg');
 await page.getByRole('button',{name:'Search',exact:true}).click();
 const results=page.locator('.nutrition-results button');
 await expect(results).toHaveCount(2);
 await expect(results.first()).toContainText('Egg, whole, raw');
 await results.first().click();
 await page.getByRole('spinbutton',{name:'Servings'}).fill('2');
 await expect(page.locator('.nutrition-weight-note')).toContainText('200 g total');
 await expect(page.locator('.nutrition-weight-note')).toContainText('not a count of minis, slices, or pieces');
 await page.getByRole('button',{name:'Log food',exact:true}).click();
 await page.getByRole('button',{name:'Add another'}).click();
 await expect(page.locator('.nutrition-status')).toHaveCount(0);
});
test('FatSecret provider failures are invisible to end users while zero results remain honest',async({page})=>{
 await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>
   route.fulfill({status:200,contentType:'application/json',
     headers:{'access-control-allow-origin':'*'},
     body:JSON.stringify({usda:[],fatsecret:[],providers:{
       usda:'ok',fatsecret:'authentication_failed'}})}));
 await page.route('https://search.openfoodfacts.org/search**',async route=>route.fulfill({
   status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}' }));
 for(const host of ['world','us']){
   await page.route('https://'+host+'.openfoodfacts.org/cgi/search.pl**',async route=>route.fulfill({
     status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"products":[]}' }));
 }
 await page.goto('/tests/fixtures/nutrition.html');
 await page.getByRole('button',{name:'Add food',exact:true}).click();
 await page.getByRole('searchbox',{name:'Food search'}).fill('Waffle House bowl');
 await page.getByRole('button',{name:'Search',exact:true}).click();
 await expect(page.locator('.nutrition-source-feedback')).toHaveCount(0);
 await expect(page.getByText(/FatSecret restaurant search is currently unavailable|FatSecret authentication failed/)).toHaveCount(0);
 await expect(page.locator('.nutrition-status')).toContainText('No matching bowl item found for Waffle House');
 await expect(page.locator('.nutrition-results')).toHaveCount(0);
});
test('Marcos is restaurant-specific, not San Marcos',async({page})=>{
 await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>
   route.fulfill({status:200,contentType:'application/json',
     headers:{'access-control-allow-origin':'*'},
     body:JSON.stringify({
       usda:[{name:'San Marcos Bean Salad',brand:'San Marcos',source:'usda',
         data_type:'Branded',can_log:true,calories:120,serving_label:'100 g'}],
       fatsecret:[{name:'Pepperoni Pizza',brand:"Marco's Pizza",source:'fatsecret',
         source_id:'995',can_log:false}],
       providers:{usda:'ok',fatsecret:'ok'}
     })}));
 await page.route('https://search.openfoodfacts.org/search**',async route=>route.fulfill({
   status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}' }));
 for(const host of ['world','us']){
   await page.route('https://'+host+'.openfoodfacts.org/cgi/search.pl**',async route=>route.fulfill({
     status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"products":[]}' }));
 }
 await page.goto('/tests/fixtures/nutrition.html');
 await page.getByRole('button',{name:'Add food',exact:true}).click();
 await page.getByRole('searchbox',{name:'Food search'}).fill('Marcos');
 await page.getByRole('button',{name:'Search',exact:true}).click();
 await expect(page.locator('.nutrition-results button')).toHaveCount(1);
 await expect(page.locator('.nutrition-results')).toContainText("Marco's Pizza");
 await expect(page.locator('.nutrition-results')).not.toContainText('San Marcos');
});


test('Egg and Eggs show the same ordinary eggs first without public provider warnings',async({page})=>{
 const backend=[
   {name:'Egg burrito',source:'usda',source_id:'8001',data_type:'Survey (FNDDS)',
     can_log:true,serving_label:'100 g',serving_grams:100,calories:250,protein_g:10,carbs_g:25,fat_g:12},
   {name:'Egg omelet with butter',source:'usda',source_id:'8002',data_type:'Survey (FNDDS)',
     can_log:true,serving_label:'100 g',serving_grams:100,calories:182,protein_g:11,carbs_g:3,fat_g:14},
   {name:'Egg, whole, raw, fresh',source:'usda',source_id:'8003',data_type:'SR Legacy',
     can_log:true,serving_label:'100 g',serving_grams:100,calories:143,protein_g:12.6,carbs_g:.7,fat_g:9.5},
   {name:'Eggs, Grade A, large',source:'usda',source_id:'8004',data_type:'Foundation',
     can_log:true,serving_label:'100 g',serving_grams:100,calories:143,protein_g:12.6,carbs_g:.7,fat_g:9.5}
 ];
 const packaged=[];
 await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>
   route.fulfill({status:200,contentType:'application/json',
     headers:{'access-control-allow-origin':'*'},
     body:JSON.stringify({usda:backend,fatsecret:[],providers:{usda:'ok',fatsecret:'network_error'}})}));
 await page.route('https://search.openfoodfacts.org/search**',async route=>{
   const url=new URL(route.request().url());
   packaged.push(url.searchParams.get('q'));
   await route.fulfill({status:200,contentType:'application/json',
     headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}'});
 });
 for(const host of ['world','us']){
   await page.route('https://'+host+'.openfoodfacts.org/cgi/search.pl**',async route=>route.fulfill({
     status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},
     body:'{"products":[]}' }));
 }
 await page.goto('/tests/fixtures/nutrition.html');
 await page.getByRole('button',{name:'Add food',exact:true}).click();
 const field=page.getByRole('searchbox',{name:'Food search'});
 const searchButton=page.getByRole('button',{name:'Search',exact:true});
 for(const query of ['egg','eggs']){
   await field.fill(query);
   await searchButton.click();
   const results=page.locator('.nutrition-results button');
   await expect(results).toHaveCount(4);
   await expect(results.first()).toContainText('Egg, whole, raw, fresh');
   await expect(results.nth(1)).toContainText('Eggs, Grade A, large');
   await expect(page.locator('.nutrition-source-feedback')).toHaveCount(0);
 }
 expect(packaged).toEqual(['egg','eggs','egg','eggs']);
});


test('Apple and Apples return exactly the same ranked fruit cards, not cider first',async({page})=>{
 const foods=[
 {name:'Apple cider, sweet',source:'usda',source_id:'A1',data_type:'Survey (FNDDS)',
   can_log:true,serving_label:'100 g',calories:48,protein_g:0.1,carbs_g:12,fat_g:0.1},
 {name:'Apples, raw, with skin',source:'usda',source_id:'A2',data_type:'Foundation',
   can_log:true,serving_label:'100 g',calories:52,protein_g:0.3,carbs_g:14,fat_g:0.2},
 {name:'Apple juice',source:'usda',source_id:'A3',data_type:'Survey (FNDDS)',
   can_log:true,serving_label:'100 g',calories:46,protein_g:0.1,carbs_g:11,fat_g:0},
 ];
 const api=[];
 await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>{
   api.push(route.request().postDataJSON().query);
   await route.fulfill({status:200,contentType:'application/json',
    headers:{'access-control-allow-origin':'*'},
    body:JSON.stringify({usda:foods,fatsecret:[],providers:{usda:'ok',fatsecret:'not_configured'}})});
 });
 await page.route('https://search.openfoodfacts.org/search**',async route=>
  route.fulfill({status:200,contentType:'application/json',
    headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}'}));
 for(const host of ['world','us'])await page.route('https://'+host+'.openfoodfacts.org/cgi/search.pl**',async route=>
  route.fulfill({status:200,contentType:'application/json',
    headers:{'access-control-allow-origin':'*'},body:'{"products":[]}'}));
 await page.goto('/tests/fixtures/nutrition.html');
 await page.getByRole('button',{name:'Add food',exact:true}).click();
 const field=page.getByRole('searchbox',{name:'Food search'});
 const search=page.getByRole('button',{name:'Search',exact:true});
 for(const query of ['Apple','Apples']){
   await field.fill(query);
   await search.click();
   const results=page.locator('.nutrition-results button');
   await expect(results).toHaveCount(3);
   await expect(results.first()).toContainText('Apples, raw, with skin');
   await expect(page.locator('.nutrition-results')).toContainText('Apple juice');
   await expect(page.locator('.nutrition-results')).toContainText('Apple cider');
 }
 expect(api).toEqual(['Apple','Apples']);
});
test('Waffle House bowl excludes waffle mix and offers a precise broaden action',async({page})=>{
 const terms=[];
 await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>{
   terms.push(route.request().postDataJSON().query);
   await route.fulfill({status:200,contentType:'application/json',
     headers:{'access-control-allow-origin':'*'},
     body:JSON.stringify({
       usda:[{name:'Waffle House Original Sweet Cream Waffle Mix',brand:'Waffle House',
         source:'usda',data_type:'Branded',can_log:true,serving_label:'100 g',calories:310},
         {name:'Cheese omelet',brand:'Waffle House',source:'usda',data_type:'Branded',
          can_log:true,serving_label:'1 omelet',calories:350,source_id:'fixture-menu-omelet'}],
       fatsecret:[],providers:{usda:'ok',fatsecret:'unavailable'}
     })});
 });
 await page.route('https://search.openfoodfacts.org/search**',async route=>
  route.fulfill({status:200,contentType:'application/json',
    headers:{'access-control-allow-origin':'*'},body:'{"hits":[]}'}));
 for(const host of ['world','us'])await page.route('https://'+host+'.openfoodfacts.org/cgi/search.pl**',async route=>
  route.fulfill({status:200,contentType:'application/json',
    headers:{'access-control-allow-origin':'*'},body:'{"products":[]}'}));
 await page.goto('/tests/fixtures/nutrition.html');
 await page.getByRole('button',{name:'Add food',exact:true}).click();
 await page.getByRole('searchbox',{name:'Food search'}).fill('Waffle House bowl');
 await page.getByRole('button',{name:'Search',exact:true}).click();
 await expect(page.locator('.nutrition-results')).toHaveCount(0);
 await expect(page.locator('.nutrition-status')).toContainText('No matching bowl item found for Waffle House');
 await expect(page.locator('.nutrition-tool-card').getByRole('button',{name:'Search Waffle House instead'})).toBeVisible();
 await expect(page.getByText(/restaurant search is currently unavailable/)).toHaveCount(0);
 await page.getByRole('button',{name:'Search Waffle House instead'}).click();
 await expect(page.locator('.nutrition-results button')).toHaveCount(1);
 await expect(page.locator('.nutrition-results')).toContainText('Cheese omelet');
 await expect(page.locator('.nutrition-results')).not.toContainText('Waffle Mix');
 await page.getByRole('searchbox',{name:'Food search'}).fill('Waffle House mix');
 await page.getByRole('button',{name:'Search',exact:true}).click();
 await expect(page.locator('.nutrition-results button')).toHaveCount(1);
 await expect(page.locator('.nutrition-results')).toContainText('Waffle Mix');
 await expect(page.locator('.nutrition-results')).not.toContainText('Cheese omelet');
 expect(terms).toEqual(['Waffle House bowl','Waffle House','Waffle House mix']);
});



test('Calculator does not replace manual goals until suggestion is applied and saved',async({page})=>{
 await visitOffline(page);
 await page.getByRole('button',{name:'Goals',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Nutrition goals'})).toBeVisible();
 await expect(page.getByLabel('Calories (kcal)')).toHaveValue('2000');
 await page.getByRole('button',{name:'Calculate suggested goals'}).click();
 await expect(page.locator('.nutrition-estimate-error')).toContainText('Enter an age');
 await expect(page.getByLabel('Calories (kcal)')).toHaveValue('2000');
 await page.getByLabel('Height feet').fill('5');
 await page.getByLabel('Height inches').fill('10');
 await page.getByLabel('Age years').fill('35');
 await page.getByLabel('Equation option').selectOption('male');
 await page.getByLabel('Weight for estimate pounds').fill('190');
 await page.getByLabel('Activity level').selectOption('moderate');
 await page.getByLabel('Weight goal').selectOption('maintain');
 await page.getByRole('button',{name:'Calculate suggested goals'}).click();
 await expect(page.locator('.nutrition-estimate-preview')).toContainText('Suggested daily targets');
 await expect(page.getByLabel('Calories (kcal)')).toHaveValue('2000');
 await page.getByRole('button',{name:'Use suggested targets'}).click();
 await expect(page.getByLabel('Calories (kcal)')).not.toHaveValue('2000');
 const suggested=await page.getByLabel('Calories (kcal)').inputValue();
 await page.getByRole('button',{name:'Save daily goals & profile'}).click();
 await expect(page.locator('.nutrition-status')).toContainText('Saved on this device');
 await page.reload();
 await page.getByRole('button',{name:'Goals',exact:true}).click();
 await expect(page.getByLabel('Calories (kcal)')).toHaveValue(suggested);
 await expect(page.getByLabel('Height feet')).toHaveValue('5');
 await expect(page.getByLabel('Height inches')).toHaveValue('10');
 await expect(page.getByLabel('Age years')).toHaveValue('35');
 await expect(page.getByLabel('Equation option')).toHaveValue('male');
});
test('Manual calorie and macro goals remain editable without calculator fields',async({page})=>{
 await visitOffline(page);
 await page.getByRole('button',{name:'Goals',exact:true}).click();
 await page.getByLabel('Calories (kcal)').fill('2250');
 await page.getByLabel('Protein (g)').fill('180');
 await page.getByRole('button',{name:'Save daily goals & profile'}).click();
 await expect(page.locator('.nutrition-status')).toContainText('Saved on this device');
 await page.reload();
 await expect(page.locator('.nutrition-calorie-hero')).toContainText('2,250 goal');
 await page.getByRole('button',{name:'Goals',exact:true}).click();
 await expect(page.getByLabel('Calories (kcal)')).toHaveValue('2250');
 await expect(page.getByLabel('Protein (g)')).toHaveValue('180');
});

test('A delayed server refresh cannot erase an offline water entry saved after it began',async({page})=>{
  let releaseReads
  const blocked=new Promise(resolve=>{releaseReads=resolve})
  let signalReads
  const fourReads=new Promise(resolve=>{signalReads=resolve})
  let reads=0
  await page.route('https://example.supabase.co/rest/v1/**',async route=>{
    const req=route.request()
    const headers={'access-control-allow-origin':'*',
      'access-control-allow-methods':'GET,POST,OPTIONS',
      'access-control-allow-headers':'apikey,authorization,content-type,prefer,x-client-info'}
    if(req.method()==='OPTIONS'){
      await route.fulfill({status:204,headers})
      return
    }
    if(req.method()!=='GET'){
      await route.fulfill({status:503,contentType:'application/json',headers,body:'{}'})
      return
    }
    reads++
    if(reads>=4)signalReads()
    await blocked
    const isPrefs=req.url().includes('nutrition_preferences')
    await route.fulfill({status:200,contentType:'application/json',headers,
      body:isPrefs?'null':'[]'})
  })
  await page.goto('/tests/fixtures/nutrition.html')
  await expect(page.getByRole('heading',{name:'Nutrition & hydration'})).toBeVisible()
  await Promise.race([fourReads,new Promise((_,reject)=>
    setTimeout(()=>reject(new Error('Nutrition initial requests not reached')),6500))])
  await page.evaluate(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}))
  await page.getByRole('button',{name:'+ 8 oz'}).click()
  await expect(page.locator('.nutrition-water-card')).toContainText('8 / 64 oz')
  releaseReads()
  await page.waitForTimeout(350)
  await expect(page.locator('.nutrition-water-card')).toContainText('8 / 64 oz')
  await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',
    {configurable:true,get:()=>false}))
  await page.reload()
  await expect(page.locator('.nutrition-water-card')).toContainText('8 / 64 oz')
})


test('Repeat previous meal offline preserves actual amounts and prevents duplicate copies',async({page})=>{
 await visitOffline(page)
 await page.getByRole('button',{name:'Previous day'}).click()
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await page.locator('.nutrition-custom summary').click()
 const inputs=page.locator('.nutrition-custom-fields input')
 await inputs.nth(0).fill('Repeat meal oats')
 await inputs.nth(2).fill('1 cup')
 await inputs.nth(3).fill('123.4')
 await inputs.nth(4).fill('6')
 await inputs.nth(5).fill('20')
 await inputs.nth(6).fill('3')
 await page.getByRole('button',{name:'Save custom food'}).click()
 await expect(page.getByRole('heading',{name:'Log Repeat meal oats'})).toBeVisible()
 await page.getByRole('button',{name:'Log food',exact:true}).click()
 await expect(page.locator('.nutrition-food-diary')).toContainText('123.4 kcal')
 await page.getByRole('button',{name:'Next day'}).click()
 await page.getByRole('button',{name:'Repeat yesterday',exact:true}).click()
 const dialog=page.getByRole('alertdialog',{name:'Repeat yesterday’s meal?'})
 await dialog.getByRole('button',{name:'Repeat meal',exact:true}).click()
 await expect(page.locator('.nutrition-entry').filter({hasText:'Repeat meal oats'})).toHaveCount(1)
 await expect(page.locator('.nutrition-food-diary')).toContainText('123.4 kcal')
 await expect(page.getByRole('button',{name:'Repeat yesterday',exact:true})).toHaveCount(0)
 await page.reload()
 await expect(page.locator('.nutrition-entry').filter({hasText:'Repeat meal oats'})).toHaveCount(1)
 await expect(page.locator('.nutrition-food-diary')).toContainText('123.4 kcal')
})

test('Repeat whole day food offline keeps water and avoids duplicate meal entries',async({page})=>{
 await visitOffline(page)
 await page.getByRole('button',{name:'Previous day'}).click()
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await page.locator('.nutrition-custom summary').click()
 const inputs=page.locator('.nutrition-custom-fields input')
 await inputs.nth(0).fill('Whole day oats');await inputs.nth(2).fill('1 cup');await inputs.nth(3).fill('123.4');await inputs.nth(4).fill('6');await inputs.nth(5).fill('20');await inputs.nth(6).fill('3')
 await page.getByRole('button',{name:'Save custom food'}).click()
 await page.getByRole('button',{name:'Log food',exact:true}).click()
 await expect(page.locator('.nutrition-food-diary')).toContainText('123.4 kcal')
 await page.getByRole('button',{name:'Next day'}).click()
 await page.getByRole('button',{name:'+ 8 oz'}).click()
 await page.getByRole('button',{name:'Repeat yesterday’s food',exact:true}).click()
 await page.getByRole('alertdialog',{name:'Repeat yesterday’s food?'}).getByRole('button',{name:'Repeat food',exact:true}).click()
 await expect(page.locator('.nutrition-entry').filter({hasText:'Whole day oats'})).toHaveCount(1)
 await expect(page.locator('.nutrition-water-card')).toContainText('8 / 64 oz')
 await expect(page.getByRole('button',{name:'Repeat yesterday’s food',exact:true})).toHaveCount(0)
 await page.reload()
 await expect(page.locator('.nutrition-entry').filter({hasText:'Whole day oats'})).toHaveCount(1)
})

test('Offline water edits remain on the original day and account; removals survive cache loss',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}))
 await page.goto('/tests/fixtures/nutrition.html?accounts=1')
 const water=page.locator('.nutrition-water-card')
 await page.getByRole('button',{name:'+ 8 oz'}).click()
 await expect(water).toContainText('8 / 64 oz')
 await water.locator('summary').click()
 await water.getByRole('button',{name:'Edit',exact:true}).click()
 await expect(water.getByRole('button',{name:'+ 12 oz'})).toBeDisabled()
 await page.getByRole('button',{name:'Previous day'}).click()
 await expect(water.getByRole('button',{name:'Save edit'})).toHaveCount(0)
 await page.getByRole('button',{name:'Next day'}).click()
 await expect(water).toContainText('8 / 64 oz')
 if(!await water.getByRole('button',{name:'Edit',exact:true}).isVisible())await water.locator('summary').click()
 await water.getByRole('button',{name:'Edit',exact:true}).click()
 await water.getByPlaceholder('Amount in oz').fill('12')
 await water.getByRole('button',{name:'Save edit'}).click()
 await expect(water).toContainText('12 / 64 oz')
 await page.getByRole('button',{name:'Switch nutrition account'}).click()
 await expect(water).toContainText('0 / 64 oz')
 await page.getByRole('button',{name:'+ 24 oz'}).click()
 await expect(water).toContainText('24 / 64 oz')
 await page.getByRole('button',{name:'Switch nutrition account'}).click()
 await expect(water).toContainText('12 / 64 oz')
 if(!await water.getByRole('button',{name:'Remove',exact:true}).isVisible())await water.locator('summary').click()
 await water.getByRole('button',{name:'Remove',exact:true}).click()
 await page.getByRole('alertdialog').getByRole('button',{name:'Remove',exact:true}).click()
 await expect(water).toContainText('0 / 64 oz')
 await page.evaluate(()=>{
  localStorage.removeItem('workset-offline-state-v1:00000000-0000-4000-8000-000000000087:nutrition-hydration-v1')
  localStorage.removeItem('workset-offline-queue-v2')
 })
 await page.reload()
 await expect(water).toContainText('0 / 64 oz')
 await expect.poll(()=>page.evaluate(async()=>{
  const {pendingUpsertsForTable}=await import('/src/offline.js')
  return pendingUpsertsForTable('00000000-0000-4000-8000-000000000087','hydration_entries').some(row=>row.deleted_at&&row.amount_oz===12)
 })).toBe(true)
 await page.getByRole('button',{name:'Switch nutrition account'}).click()
 await expect(water).toContainText('24 / 64 oz')
})

test('Incomplete packaged food is preview-only and does not silently log zero macros',async({page})=>{
 await page.route('https://search.openfoodfacts.org/search**',route=>route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({hits:[{product_name:'Incomplete cereal',code:'1234567890123',serving_size:'30 g',serving_quantity:30,nutriments:{'energy-kcal_100g':400}}]})}))
 await page.goto('/tests/fixtures/nutrition.html')
 await page.getByRole('button',{name:'Add food',exact:true}).click()
 await page.getByRole('searchbox',{name:'Food search'}).fill('Incomplete cereal')
 await page.getByRole('button',{name:'Search',exact:true}).click()
 await expect(page.locator('.nutrition-results')).toContainText('Preview only')
 await page.locator('.nutrition-results button').filter({hasText:'Incomplete cereal'}).click()
 await expect(page.locator('.nutrition-provider-preview')).toContainText('missing from the product record')
 await expect(page.getByRole('button',{name:'Log food',exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'Close preview'}).click()
 await page.getByRole('button',{name:'Food diary',exact:true}).click()
 await expect(page.locator('.nutrition-food-diary')).not.toContainText('Incomplete cereal')
})


test('Nutrition loading does not present unconfirmed empty totals as zero',async({page})=>{
 let release;
 const pending=new Promise(r=>release=r);
 await page.route(/\/rest\/v1\/(nutrition_preferences|nutrition_foods|nutrition_entries|hydration_entries)\?/,async route=>{
   await pending;
   const single=route.request().url().includes('nutrition_preferences');
   await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:single?'null':'[]'}).catch(()=>{});
 });
 try{
   await page.goto('/tests/fixtures/nutrition.html');
   await expect(page.getByRole('heading',{name:'Nutrition & hydration'})).toBeVisible();
   await expect(page.locator('.nutrition-calorie-hero strong')).toHaveText('—');
   await expect(page.getByRole('progressbar',{name:'Daily water'})).toHaveAttribute('aria-valuetext','Total not available');
   release();
   await expect(page.locator('.nutrition-calorie-hero span').first()).toContainText('0 eaten');
 }finally{release()}
})


test('FatSecret Premier logs verified servings locally and never writes raw rows to the server',async({page})=>{
 const owner='00000000-0000-4000-8000-000000000087';
 const writes=[],summaries=[];
 const food={name:'Bacon breakfast bowl',brand:'Waffle House',source:'fatsecret',source_id:'12345',device_only:true,can_log:true,serving_id:'42',serving_label:'1 bowl',serving_grams:200,calories:400,protein_g:20,carbs_g:35,fat_g:20};
 const smaller={serving_id:'0',serving_label:'100 g',serving_grams:100,calories:200,protein_g:10,carbs_g:17.5,fat_g:10};
 const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'*'};
 await page.route(/\/rest\/v1\/(nutrition_preferences|nutrition_foods|nutrition_entries|hydration_entries)(?:\?|$)/,async route=>{
  const method=route.request().method();
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  if(method!=='GET')writes.push(route.request().postData());
  const singular=(route.request().headers().accept||'').includes('application/vnd.pgrst.object+json');
  await route.fulfill({status:200,headers,contentType:'application/json',body:singular?'null':'[]'});
 });
 await page.route(/\/rest\/v1\/rpc\/workset_sync_device_nutrition(?:\?|$)/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  summaries.push(route.request().postDataJSON());
  await route.fulfill({status:200,headers,contentType:'application/json',body:'true'});
 });
 await page.route(/\/rest\/v1\/nutrition_device_daily(?:\?|$)/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const user=new URL(route.request().url()).searchParams.get('user_id')?.replace(/^eq\./,'');
  const rows=summaries.filter(row=>row.p_user_id===user).map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key.replace(/^p_/,''),value])));
  await route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(rows)});
 });
 await page.route(/\/functions\/v1\/nutrition-search(?:\?.*)?$/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const payload=route.request().postDataJSON();
  const body=payload.action==='fatsecret_details'?{food:{...food,provider_servings:[food,smaller]}}:
   payload.action==='fatsecret_autocomplete'?{suggestions:['Waffle House bowl']}:
   {usda:[],fatsecret:[{name:food.name,brand:food.brand,source:'fatsecret',source_id:food.source_id,can_log:false,details_available:true}],providers:{usda:'ok',fatsecret:'ok'}};
  await route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.route('https://search.openfoodfacts.org/search**',route=>route.fulfill({status:200,headers,contentType:'application/json',body:'{"hits":[]}'}));
 await page.route('https://world.openfoodfacts.org/cgi/search.pl**',route=>route.fulfill({status:200,headers,contentType:'application/json',body:'{"products":[]}'}));
 await page.route('https://us.openfoodfacts.org/cgi/search.pl**',route=>route.fulfill({status:200,headers,contentType:'application/json',body:'{"products":[]}'}));
 await page.goto('/tests/fixtures/nutrition.html?accounts=1');
 await page.getByRole('button',{name:'Add food',exact:true}).click();
 await page.getByRole('searchbox',{name:'Food search'}).fill('Waffle House bowl');
 await page.getByRole('button',{name:'Search',exact:true}).click();
 await page.locator('.nutrition-results button').filter({hasText:'Waffle House'}).click();
 await expect(page.getByRole('heading',{name:'Log Bacon breakfast bowl'})).toBeVisible();
 await page.getByRole('combobox',{name:'Provider serving'}).selectOption('1');
 await page.getByRole('spinbutton',{name:'Servings'}).fill('1.5');
 await expect(page.locator('.nutrition-live-totals')).toContainText('300 kcal');
 await page.getByRole('button',{name:'Log food',exact:true}).click();
 await expect(page.locator('.nutrition-food-diary')).toContainText('Bacon breakfast bowl');
 await expect(page.locator('.nutrition-food-diary')).toContainText('300 kcal');
 expect(await page.evaluate(id=>JSON.parse(localStorage.getItem('workset:device-nutrition:v1:'+id)).entries[0].calories,owner)).toBe(300);
 await expect.poll(()=>summaries.length).toBeGreaterThan(0);
 expect(summaries.at(-1)).toMatchObject({p_user_id:owner,p_entry_count:1,p_food_ids:['12345'],p_calories:300});
 expect(JSON.stringify(summaries)).not.toContain(food.name);
 expect(writes).toEqual([]);
 await page.reload();
 await expect(page.locator('.nutrition-food-diary')).toContainText('Bacon breakfast bowl');
 await page.getByRole('button',{name:'Switch nutrition account'}).click();
 await expect(page.locator('.nutrition-food-diary')).not.toContainText('Bacon breakfast bowl');
 await page.getByRole('button',{name:'Switch nutrition account'}).click();
 await expect(page.locator('.nutrition-food-diary')).toContainText('Bacon breakfast bowl');
 expect(writes).toEqual([]);
});

test('Offline water entries persist when a concurrent server edit causes a conflict',async({page})=>{
 const owner='00000000-0000-4000-8000-000000000087';
 const {tables,writes}=await mockOnlineDiary(page);
 await page.goto('/tests/fixtures/nutrition.html');
 const water=page.locator('.nutrition-water-card');
 await page.getByRole('button',{name:'+ 8 oz'}).click();
 await expect(water).toContainText('8 / 64 oz');
 const original=writes.find(write=>write.table==='hydration_entries').row;
 const server={...original,amount_oz:24,updated_at:new Date(Date.parse(original.updated_at)+1000).toISOString()};
 tables.get('hydration_entries').set(original.id,server);
 await water.locator('summary').click();
 await water.getByRole('button',{name:'Edit',exact:true}).click();
 await water.getByPlaceholder('Amount in oz').fill('12');
 await water.getByRole('button',{name:'Save edit'}).click();
 await expect(water).toContainText('12 / 64 oz');
 await expect(page.getByText('Another device changed this entry. Your edit is preserved locally for review.',{exact:true})).toBeVisible();
 expect(tables.get('hydration_entries').get(original.id)).toEqual(server);
 expect(writes.filter(write=>write.table==='hydration_entries')).toHaveLength(1);
 const pending=await page.evaluate(async({owner,id})=>{
   const {readOwnedRecoveryQueue}=await import('/src/offline.js');
   return (await readOwnedRecoveryQueue(owner)).find(op=>op.table==='hydration_entries'&&op.payload.id===id);
 },{owner,id:original.id});
 expect(pending.payload.amount_oz).toBe(12);
 expect(pending.baseRevision).toEqual({kind:'update',updatedAt:original.updated_at});
 expect(pending.needsReview).toBe(true);
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}));
 await page.reload();
 await expect(water).toContainText('12 / 64 oz');
});

test('Conflicting water edits can explicitly keep the account version without overwriting it',async({page})=>{
 const {tables,writes}=await mockOnlineDiary(page);
 await page.goto('/tests/fixtures/nutrition.html');
 const water=page.locator('.nutrition-water-card');
 await page.getByRole('button',{name:'+ 8 oz'}).click();
 await expect(water).toContainText('8 / 64 oz');
 const original=writes.find(write=>write.table==='hydration_entries').row;
 const server={...original,amount_oz:24,updated_at:new Date(Date.parse(original.updated_at)+1000).toISOString()};
 tables.get('hydration_entries').set(original.id,server);
 await water.locator('summary').click();
 await water.getByRole('button',{name:'Edit',exact:true}).click();
 await water.getByPlaceholder('Amount in oz').fill('12');
 await water.getByRole('button',{name:'Save edit'}).click();
 await expect(water).toContainText('12 / 64 oz');
 const review=page.getByRole('region',{name:'Saved edits needing review'});
 await review.getByRole('button',{name:'Review 12 oz water'}).click();
 await expect(review).toContainText('Device version');
 await expect(review).toContainText('24 oz water');
 await review.getByRole('button',{name:'Keep account version'}).click();
 await expect(water).toContainText('24 / 64 oz');
 await expect(review).toHaveCount(0);
 expect(writes.filter(write=>write.table==='hydration_entries')).toHaveLength(1);
 await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}));
 await page.reload();
 await expect(water).toContainText('24 / 64 oz');
 await expect(review).toHaveCount(0);
});

test('Conflicting water edits can keep the device version through a fresh conditional update',async({page})=>{
 const {tables,writes}=await mockOnlineDiary(page);
 await page.goto('/tests/fixtures/nutrition.html');
 const water=page.locator('.nutrition-water-card');
 await page.getByRole('button',{name:'+ 8 oz'}).click();
 await expect(water).toContainText('8 / 64 oz');
 const original=writes.find(write=>write.table==='hydration_entries').row;
 const server={...original,amount_oz:24,updated_at:new Date(Date.parse(original.updated_at)+1000).toISOString()};
 tables.get('hydration_entries').set(original.id,server);
 await water.locator('summary').click();
 await water.getByRole('button',{name:'Edit',exact:true}).click();
 await water.getByPlaceholder('Amount in oz').fill('12');
 await water.getByRole('button',{name:'Save edit'}).click();
 await expect(water).toContainText('12 / 64 oz');
 const review=page.getByRole('region',{name:'Saved edits needing review'});
 await review.getByRole('button',{name:'Review 12 oz water'}).click();
 await expect(review).toContainText('24 oz water');
 await review.getByRole('button',{name:'Keep device version'}).click();
 await expect.poll(()=>tables.get('hydration_entries').get(original.id).amount_oz).toBe(12);
 await expect(review).toHaveCount(0);
 expect(writes.filter(write=>write.table==='hydration_entries')).toHaveLength(2);
 await page.reload();
 await expect(water).toContainText('12 / 64 oz');
 await expect(review).toHaveCount(0);
});
