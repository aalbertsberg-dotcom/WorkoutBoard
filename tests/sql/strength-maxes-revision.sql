\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create table public.one_rep_maxes(user_id uuid primary key,squat numeric,bench numeric,deadlift numeric,press numeric,updated_at timestamptz not null);
create table public.training_maxes(user_id uuid primary key,squat numeric,bench numeric check(bench<=200),deadlift numeric,press numeric,updated_at timestamptz not null);
do $$declare t text;begin
 foreach t in array array['one_rep_maxes','training_maxes'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('grant select,insert,update on public.%I to authenticated',t);
 execute format('create policy own on public.%I for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid())',t);
 end loop;
end$$;
\ir ../../docs/strength-maxes-revision.sql
insert into public.one_rep_maxes values('00000000-0000-4000-8000-000000000002',100,100,100,100,'2026-12-15T10:00Z');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$declare a jsonb;b jsonb;i jsonb:='{"kind":"insert"}';u jsonb;receipt jsonb;begin
 a:=jsonb_build_object('user_id',auth.uid(),'squat',200,'bench',300,'updated_at','2026-12-15T10:00:00.000001Z');
 b:=a||'{"squat":170,"bench":255}';
 begin perform public.workset_save_strength_maxes(a,i,b,i);raise exception 'Invalid pair accepted';exception when check_violation then null;end;
 if exists(select 1 from public.one_rep_maxes) or exists(select 1 from public.training_maxes) then raise exception 'Partial pair escaped rollback';end if;
 a:=a||'{"bench":200}';b:=b||'{"bench":170}';
 receipt:=public.workset_save_strength_maxes(a,i,b,i);
 if receipt->>'committed'<>'true' then raise exception 'Missing receipt';end if;
 if public.workset_save_strength_maxes(a,i,b,i) is distinct from receipt then raise exception 'Exact retry failed';end if;
 u:='{"kind":"update","updatedAt":"2026-12-15T10:00:00.000001Z"}';
 a:=a||'{"squat":220,"updated_at":"2026-12-15T11:00Z"}';
 b:=b||'{"squat":187,"updated_at":"2026-12-15T11:00Z"}';
 begin perform public.workset_save_strength_maxes(a,u,b,'{"kind":"update","updatedAt":"2026-12-15T10:00:00.000002Z"}');raise exception 'Stale training revision accepted';exception when serialization_failure then null;end;
 if (select squat from public.one_rep_maxes)<>200 then raise exception 'Stale pair changed 1RM';end if;
 begin perform public.workset_save_strength_maxes(a||'{"user_id":"00000000-0000-4000-8000-000000000002"}',u,b,u);raise exception 'Cross-account write accepted';exception when insufficient_privilege then null;end;
 perform public.workset_save_strength_maxes(a,u,b,u);
 if (select squat from public.one_rep_maxes)<>220 or (select squat from public.training_maxes)<>187 then raise exception 'Pair update failed';end if;
end$$;
reset role;
do $$begin
 if (select squat from public.one_rep_maxes where user_id='00000000-0000-4000-8000-000000000002')<>100 then raise exception 'Other account changed';end if;
 if has_function_privilege('anon','public.workset_save_strength_maxes(jsonb,jsonb,jsonb,jsonb)','execute') then raise exception 'Anonymous write allowed';end if;
end$$;
