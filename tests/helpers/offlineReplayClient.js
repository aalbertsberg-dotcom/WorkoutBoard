// Minimal PostgREST double for queue tests that insert new diary rows.
// Guarded replay must perform an owner-scoped read followed by insert-only upsert.
export function replayInsertClient(write){
 return {from(table){
  let payload,options,filters={};
  const chain={
   select(){return chain},
   eq(key,value){filters[key]=value;return chain},
   async maybeSingle(){if(!filters.id||!filters.user_id)throw Error('Missing owner/id filter');return {data:null,error:null}},
   upsert(row,opts){payload=row;options=opts;return chain},
   then(resolve,reject){
    return Promise.resolve().then(async()=>{
     if(['nutrition_entries','nutrition_foods','hydration_entries'].includes(table)&&options?.ignoreDuplicates!==true)
      throw Error('Expected insert-only replay');
     const result=await write(table,payload);
     return {...result,data:result.error?null:[{id:payload.id}]};
    }).then(resolve,reject);
   }
  };
  return chain;
 }};
}
