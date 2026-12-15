-- Disposable PostgreSQL integration fixture. Never run this fixture in production.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
create table public.nutrition_entries(source text);
create table public.nutrition_foods(source text,ingredients jsonb);
\ir ../../docs/fatsecret-device-nutrition-schema.sql

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$
declare
 u uuid:='00000000-0000-4000-8000-000000000001';
 d uuid:='00000000-0000-4000-8000-000000000010';
begin
 if not public.workset_sync_device_nutrition(u,d,'2026-12-15',1,2,array['123','456'],600,30,50,20) then raise exception 'Initial insert failed'; end if;
 if not public.workset_sync_device_nutrition(u,d,'2026-12-15',1,2,array['123','456'],600,30,50,20) then raise exception 'Retry failed'; end if;
 if not public.workset_sync_device_nutrition(u,d,'2026-12-15',2,1,array['123'],300,15,25,10) then raise exception 'Newer update failed'; end if;
 if public.workset_sync_device_nutrition(u,d,'2026-12-15',1,2,array['123','456'],600,30,50,20) then raise exception 'Stale revision accepted'; end if;
 if public.workset_sync_device_nutrition(u,d,'2026-12-15',2,1,array['123'],999,15,25,10) then raise exception 'Divergent equal revision accepted'; end if;
 if (select count(*) from public.nutrition_device_daily)<>1 or (select calories from public.nutrition_device_daily)<>300 then raise exception 'Unexpected duplicate or overwrite'; end if;
 begin
  perform public.workset_sync_device_nutrition('00000000-0000-4000-8000-000000000002',d,'2026-12-15',1,1,array['123'],100,1,1,1);
  raise exception 'Cross-account write succeeded';
 exception when insufficient_privilege then null; end;
 begin
  perform public.workset_sync_device_nutrition(u,d,'2026-12-15',3,1,array['raw food description'],100,1,1,1);
  raise exception 'Non-ID provider metadata accepted';
 exception when check_violation then null; end;
 if not public.workset_sync_device_nutrition(u,d,'2026-12-15',3,0,array[]::text[],0,0,0,0) then raise exception 'Deletion summary failed'; end if;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin
 if exists(select 1 from public.nutrition_device_daily) then raise exception 'Cross-account read succeeded'; end if;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.workset_sync_device_nutrition(uuid,uuid,date,bigint,integer,text[],numeric,numeric,numeric,numeric)','execute') then raise exception 'Anonymous execution granted'; end if;
 begin
  insert into public.nutrition_entries values ('fatsecret');
  raise exception 'Raw provider entry accepted';
 exception when check_violation then null; end;
 begin
  insert into public.nutrition_foods values ('recipe','[{"source":"fatsecret","calories":123}]');
  raise exception 'Raw provider recipe accepted';
 exception when check_violation then null; end;
 insert into public.nutrition_foods values ('manual','[]');
 delete from auth.users where id='00000000-0000-4000-8000-000000000001';
 if exists(select 1 from public.nutrition_device_daily) then raise exception 'Account deletion did not cascade'; end if;
end$$;
