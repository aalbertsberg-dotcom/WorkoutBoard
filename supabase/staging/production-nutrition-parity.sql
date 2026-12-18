-- Exact production FatSecret schema from migration 20261215152253; MD5 5923cf18903de03ef6411fadfdcd4ca7. Staging-only parity with additional existing account gate.
-- Candidate additive schema for FatSecret device-local diary.
-- Apply only after isolated SQL authorization and release validation.
-- Stores only user/day aggregate totals, numeric provider IDs and sync metadata.
begin;
create table public.nutrition_device_daily (
 user_id uuid not null references auth.users(id) on delete cascade,
 device_id uuid not null,
 entry_date date not null,
 revision bigint not null check (revision between 1 and 9007199254740991),
 entry_count integer not null check (entry_count between 0 and 10000),
 food_ids text[] not null default '{}'::text[] check (
   cardinality(food_ids)<=10000 and array_position(food_ids,null) is null and
   (cardinality(food_ids)=0 or array_to_string(food_ids,',') ~ '^[0-9]{1,18}(,[0-9]{1,18})*$')
 ),
 calories numeric(12,1) not null check (calories between 0 and 10000000),
 protein_g numeric(12,1) not null check (protein_g between 0 and 10000000),
 carbs_g numeric(12,1) not null check (carbs_g between 0 and 10000000),
 fat_g numeric(12,1) not null check (fat_g between 0 and 10000000),
 updated_at timestamptz not null default now(),
 primary key(user_id,device_id,entry_date),
 check(entry_count>0 or (cardinality(food_ids)=0 and calories=0 and protein_g=0 and carbs_g=0 and fat_g=0))
);
alter table public.nutrition_device_daily enable row level security;
revoke all on public.nutrition_device_daily from public,anon,authenticated;
grant select,insert,update,delete on public.nutrition_device_daily to authenticated;
create policy nutrition_device_daily_select on public.nutrition_device_daily for select to authenticated using ((select auth.uid())=user_id);
create policy nutrition_device_daily_insert on public.nutrition_device_daily for insert to authenticated with check ((select auth.uid())=user_id);
create policy nutrition_device_daily_update on public.nutrition_device_daily for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy nutrition_device_daily_delete on public.nutrition_device_daily for delete to authenticated using ((select auth.uid())=user_id);

-- Account identity is an explicit parameter and must match the authenticated
-- request, preventing an in-flight old-account snapshot from crossing accounts.
create function public.workset_sync_device_nutrition(
 p_user_id uuid,p_device_id uuid,p_entry_date date,p_revision bigint,p_entry_count integer,
 p_food_ids text[],p_calories numeric,p_protein_g numeric,p_carbs_g numeric,p_fat_g numeric
) returns boolean language plpgsql security invoker set search_path='' as $$
declare existing public.nutrition_device_daily%rowtype;
begin
 if auth.uid() is null or auth.uid() is distinct from p_user_id then
   raise exception 'Nutrition snapshot owner mismatch' using errcode='42501';
 end if;
 insert into public.nutrition_device_daily as daily
  (user_id,device_id,entry_date,revision,entry_count,food_ids,calories,protein_g,carbs_g,fat_g)
 values(p_user_id,p_device_id,p_entry_date,p_revision,p_entry_count,p_food_ids,p_calories,p_protein_g,p_carbs_g,p_fat_g)
 on conflict(user_id,device_id,entry_date) do update set
  revision=excluded.revision,entry_count=excluded.entry_count,food_ids=excluded.food_ids,
  calories=excluded.calories,protein_g=excluded.protein_g,carbs_g=excluded.carbs_g,fat_g=excluded.fat_g,updated_at=now()
 where daily.revision<excluded.revision;
 select * into existing from public.nutrition_device_daily
 where user_id=p_user_id and device_id=p_device_id and entry_date=p_entry_date;
 return existing.revision=p_revision and existing.entry_count=p_entry_count and existing.food_ids=p_food_ids
  and existing.calories=p_calories and existing.protein_g=p_protein_g and existing.carbs_g=p_carbs_g and existing.fat_g=p_fat_g;
end;
$$;
revoke execute on function public.workset_sync_device_nutrition(uuid,uuid,date,bigint,integer,text[],numeric,numeric,numeric,numeric) from public,anon;
grant execute on function public.workset_sync_device_nutrition(uuid,uuid,date,bigint,integer,text[],numeric,numeric,numeric,numeric) to authenticated;

-- Defense in depth: ordinary individual server records cannot contain
-- explicitly tagged provider data. The existing production count was zero.
alter table public.nutrition_entries add constraint nutrition_entries_no_fatsecret_raw check (lower(coalesce(source,''))<>'fatsecret');
alter table public.nutrition_foods add constraint nutrition_foods_no_fatsecret_raw check (
 lower(coalesce(source,''))<>'fatsecret' and
 not coalesce(ingredients @? '$.** ? (@.source == "fatsecret" || @.device_only == true)',false)
);
create policy workset_active_account_gate on public.nutrition_device_daily as restrictive for all to authenticated using ((select workset_deletion_gate.current_account_active())) with check ((select workset_deletion_gate.current_account_active()));
commit;
