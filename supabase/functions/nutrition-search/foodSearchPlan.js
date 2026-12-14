// Shared food query normalization and ranking for the browser and Supabase.
// Linguistic rules apply to ALL foods; no keyword-specific search fixes.
export const normalizeFoodText=value=>String(value||'').normalize('NFKD')
  .replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]/g,'')
  .replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');

const IRREGULAR=new Map(Object.entries({
  children:'child',people:'person',men:'man',women:'woman',teeth:'tooth',
  feet:'foot',geese:'goose',mice:'mouse',leaves:'leaf',knives:'knife'
}));
const KEEP_IE=new Set(['cookies','brownies','smoothies','pies','calories','zombies']);
// These food words already name a singular or mass ingredient. Do not strip their ending.
const INVARIANT=new Set(['molasses','couscous','asparagus','hummus','citrus','watercress','swiss','cress','bass','sea bass','anise','grits','oats','nachos','tapas','haggis','chives']);
const SPELLING=new Map(Object.entries({yoghurt:'yogurt',omelette:'omelet',barbeque:'barbecue',bbq:'barbecue',chilli:'chili',chillies:'chili',chilies:'chili'}));
export function singularFoodWord(value){
  const word=String(value||'').toLowerCase();
  if(INVARIANT.has(word))return word;
  if(SPELLING.has(word))return SPELLING.get(word);
  if(IRREGULAR.has(word))return IRREGULAR.get(word);
  if(word.length<4)return word;
  if(word.endsWith('ies')&&word.length>4)
    return KEEP_IE.has(word)?word.slice(0,-1):word.slice(0,-3)+'y';
  if(/(?:ches|shes|sses|zzes|xes)$/.test(word))return word.slice(0,-2);
  if(word.endsWith('oes')&&!['shoes'].includes(word))return word.slice(0,-2);
  if(word.endsWith('s')&&!/(?:ss|us|is)$/.test(word))return word.slice(0,-1);
  return word;
}
export const canonicalFoodText=value=>normalizeFoodText(value)
  // Only established spelling/spacing variants, never broader nutritional substitutions.
  .replace(/\bhash\s+browns?\b/g,'hashbrown')
  .replace(/\bhashbrowns\b/g,'hashbrown')
  .replace(/\bmac(?:aroni)?(?:\s+and)?\s+cheese\b/g,'macaroni cheese')
  .replace(/\bgarbanzo beans?\b/g,'chickpea')
  .split(' ').filter(Boolean).map(word=>{const singular=singularFoodWord(word);return SPELLING.get(singular)||singular}).join(' ');
export const pluralFoodWord=value=>{
  const word=singularFoodWord(value);
  if(!word||word.length<2||INVARIANT.has(word))return word;
  if(word.endsWith('y')&&!/[aeiou]y$/.test(word))return word.slice(0,-1)+'ies';
  if(/(?:ch|sh|ss|x|z)$/.test(word))return word+'es';
  if(word.endsWith('o')&&!/(?:radio|piano|photo)$/.test(word))return word+'es';
  if(word.endsWith('s'))return word;
  return word+'s';
};
export const pluralFoodPhrase=value=>{
  const words=canonicalFoodText(value).split(' ').filter(Boolean);
  if(!words.length)return '';
  const last=words.pop();
  return [...words,pluralFoodWord(last)].join(' ');
};

const CHAINS=[
  {name:"Marco's Pizza",aliases:["marcos pizza","marcos","marco pizza"]},
  {name:"Chick-fil-A",aliases:["chick fil a","chickfila","chick fil a restaurant"]},
  {name:"Waffle House",aliases:["waffle house"]},
  {name:"McDonald's",aliases:["mcdonalds","mcdonald"]},
  {name:"Taco Bell",aliases:["taco bell"]},
  {name:"Burger King",aliases:["burger king"]},
  {name:"Wendy's",aliases:["wendys"]},
  {name:"Subway",aliases:["subway"]},
  {name:"Pizza Hut",aliases:["pizza hut"]},
  {name:"Domino's Pizza",aliases:["dominos pizza","dominos"]},
  {name:"Popeyes",aliases:["popeyes louisiana kitchen","popeyes"]},
  {name:"Starbucks",aliases:["starbucks coffee","starbucks"]},
  {name:"Dairy Queen",aliases:["dairy queen"]},
  {name:"Sonic Drive-In",aliases:["sonic drive in","sonic"]},
  {name:"Whataburger",aliases:["whataburger"]},
  {name:"Arby's",aliases:["arbys"]},
  {name:"Five Guys",aliases:["five guys burgers and fries","five guys"]},
  {name:"Raising Cane's",aliases:["raising canes chicken fingers","raising canes"]},
  {name:"Cracker Barrel",aliases:["cracker barrel old country store","cracker barrel"]},
  {name:"IHOP",aliases:["ihop","international house of pancakes"]},
];
const chains=CHAINS.map(row=>({...row,normalized:row.aliases.map(normalizeFoodText)
  .sort((a,b)=>b.length-a.length)}));
const detectRestaurant=query=>{
  for(const chain of chains){
    for(const alias of chain.normalized){
      if(query===alias||query.startsWith(alias+' ')){
        return {restaurant:chain.name,aliases:chain.normalized,
          remainder:query.slice(alias.length).trim()};
      }
    }
  }
  return null;
};
export function planFoodSearch(input){
  const original=String(input||'').trim().slice(0,80);
  const raw=normalizeFoodText(original);
  const found=detectRestaurant(raw);
  const normalized=canonicalFoodText(original);
  const itemTerms=found?.remainder?canonicalFoodText(found.remainder).split(' ').filter(Boolean):[];
  const common=!found&&normalized.split(' ').length<=2;
  const providerQuery=found?.restaurant
    ?found.restaurant+(itemTerms.length?' '+itemTerms.join(' '):''):normalized;
  // Two bounded, general-purpose queries for ingredients. "Apple"/"Apples",
  // "Egg"/"Eggs", "Berry"/"Berries" are planned identically.
  // Search common foods in singular, plural and raw variants so upstream
  // sources indexing "apples" or "eggs" aren't invisible to "apple"/"egg".
  // Same variants for either input form; no one-off ingredient patches.
  const literal=raw.split(' ').filter(Boolean).map(singularFoodWord).join(' ');
  const usdaQueries=found
    ?[providerQuery,found.restaurant]
    :common?[normalized,pluralFoodPhrase(normalized),literal!==normalized?literal:normalized+', raw']:[normalized,literal];
  return {
    original,normalized,restaurant:found?.restaurant||'',
    restaurantAliases:found?.aliases||[],itemTerms,
    providerQuery,usdaQueries:[...new Set(usdaQueries)],
    common,broadened:Boolean(found&&itemTerms.length),
  };
}
const tokens=value=>canonicalFoodText(value).split(' ').filter(Boolean);
const tokenMatches=(word,term)=>{
  if(word===term)return true;
  // "burger" should also find "cheeseburger", but "egg" must not
  // match "eggplant". Broad partials are only allowed for longer terms.
  // Conservative semantic compounds only: pineapple is NOT an apple, and
  // grapefruit is NOT a grape. Generic inflection never relies on substring.
  const compoundClasses=['burger','berry','bread'];
  if(compoundClasses.includes(term)&&word.length>term.length&&word.endsWith(term))return true;
  return false;
};
const allTermsMatch=(words,terms)=>terms.every(term=>words.some(w=>tokenMatches(w,term)));
export function restaurantMatches(food,plan){
  if(!plan?.restaurant)return false;
  const brand=normalizeFoodText(food?.brand),name=normalizeFoodText(food?.name);
  return plan.restaurantAliases.some(alias=>
    brand===alias||brand.startsWith(alias+' ')||
    name===alias||name.startsWith(alias+' '));
}
// A restaurant brand is not proof that a packaged retail product is a menu item.
// Keep retail matches only if the user explicitly requests that kind of product.
const retailTerms=new Set(['mix','powder','concentrate','kit','bottled','canned','packaged','uncooked']);
export function restaurantItemMatches(food,plan){
  if(!restaurantMatches(food,plan))return false;
  const itemWords=tokens(food?.name);
  const retailRequested=plan.itemTerms.some(term=>retailTerms.has(term));
  if(!retailRequested&&itemWords.some(word=>retailTerms.has(word)))return false;
  if(!plan.itemTerms.length)return true;
  // Only the item name counts. Never treat a matching restaurant brand as
  // evidence that a waffle mix is a hashbrown bowl.
  const name=normalizeFoodText(food?.name);
  const suffix=plan.restaurantAliases.reduce((rest,alias)=>
    rest===alias||rest.startsWith(alias+' ')?rest.slice(alias.length).trim():rest,name);
  return allTermsMatch(tokens(suffix),plan.itemTerms);
}
export function rankFoodMatch(food,query){
  const plan=typeof query==='string'?planFoodSearch(query):query;
  const name=canonicalFoodText(food?.name),brand=canonicalFoodText(food?.brand);
  if(!name||!plan?.normalized)return -1;
  if(plan.restaurant){
    if(!restaurantItemMatches(food,plan))return -1;
    let score=170;
    if(plan.itemTerms.length){
      score+=100;
      const label=normalizeFoodText(food.name);
      const suffix=plan.restaurantAliases.reduce((rest,alias)=>rest===alias||rest.startsWith(alias+' ')?rest.slice(alias.length).trim():rest,label);
      const item=canonicalFoodText(suffix),requested=plan.itemTerms.join(' ');
      if(item===requested)score+=55;
      else if(item.startsWith(requested+' '))score+=20;
      score-=Math.min(24,Math.max(0,tokens(item).length-plan.itemTerms.length)*4);
    }
    // Prefer a verified loggable match over a preview-only provider hit.
    // FatSecret Basic results remain available to guide manual lookup,
    // but cannot be logged under the provider's retention license.
    if(food.can_log===false)score-=20;
    return score;
  }
  const queryWords=tokens(plan.normalized),nameWords=tokens(name),brandWords=tokens(brand);
  if(!allTermsMatch([...nameWords,...brandWords],queryWords))return -1;
  let score=50;
  const inName=allTermsMatch(nameWords,queryWords);
  if(inName)score+=30;
  if(name===plan.normalized)score+=100;
  else if(name.startsWith(plan.normalized+' '))score+=55;
  else if(name.includes(' '+plan.normalized+' '))score+=20;
  if(nameWords[0]===queryWords[0])score+=25;
  if(plan.common&&inName){
    const type=String(food.data_type||'');
    if(food.source==='usda'&&type==='Foundation')score+=160;
    else if(food.source==='usda'&&type==='SR Legacy')score+=125;
    else if(food.source==='usda'&&type==='Survey (FNDDS)')score+=50;
    else if(food.source==='usda'&&type==='Branded')score-=35;
    else if(food.source==='openfoodfacts')score-=25;
    if(!brand)score+=18;
    const wholeForm=new Set(['raw','whole','fresh','unprocessed']);
    const alteredForm=new Set(['frozen','pasteurized','pasteurised','powder','powdered','dried','dehydrated','liquid','concentrate','substitute','canned','puree','sweetened','reconstituted']);
    // Unqualified ingredient searches favor ordinary fresh/whole food even
    // when a processed form has a higher-priority USDA source classification.
    // Explicit form queries (e.g. frozen berries, powdered milk) are respected.
    if(nameWords.some(w=>wholeForm.has(w)))score+=45;
    if(!queryWords.some(w=>alteredForm.has(w))&&nameWords.some(w=>alteredForm.has(w)))score-=155;
    // Prioritize an ingredient over a recipe or flavor containing that
    // ingredient. These are general categories, not query-specific hacks.
    const prepared=new Set(['candy','sweet','pie','cake','cookie','muffin','juice',
      'drink','sauce','dessert','mix','bar','cereal','burrito','sandwich',
      'omelet','omelette','wrap','pizza','flavor','flavored','filling']);
    if(!queryWords.some(x=>prepared.has(x))&&nameWords.some(x=>prepared.has(x)))
      score-=90;
    score-=Math.min(65,Math.max(0,nameWords.length-queryWords.length)*6);
  }
  if(!inName&&brand)score-=30;
  if(food.can_log===false)score-=30;
  return Math.max(1,score);
}


// FatSecret's documented Basic OAuth search v1 contract; centralized so API
// URL construction is verified independently of live credentials.
export function fatSecretSearchUrl(query,page=0){
  const url=new URL('https://platform.fatsecret.com/rest/foods/search/v1');
  url.searchParams.set('search_expression',String(query||'').trim());
  url.searchParams.set('max_results','50');
  url.searchParams.set('page_number',String(Math.max(0,Math.min(2,Math.floor(Number(page)||0)))));
  url.searchParams.set('format','json');
  return url.toString();
}
