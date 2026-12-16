\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create table public.planned_workouts(id uuid primary key,user_id uuid not null,scheduled_date date not null,title text not null,source_program_id uuid,source_program_name text,source_week integer,source_day text,workout jsonb not null,status text not null,created_at timestamptz not null,updated_at timestamptz not null);
create table public.training_sessions(id uuid primary key,legacy_log_id uuid,user_id uuid not null,planned_workout_id uuid,shared_session_id uuid,title text not null,program text,source_program_id uuid,week integer,primary_lift text,session_date date not null,workout jsonb not null,total_volume numeric not null,estimated_1rm numeric,bodyweight numeric,started_at timestamptz,completed_at timestamptz,created_at timestamptz not null,updated_at timestamptz not null);
create unique index owner_plan on public.training_sessions(user_id,planned_workout_id) where planned_workout_id is not null;
create table public.session_results(session_id uuid,user_id uuid,workout jsonb not null,total_volume numeric not null check(total_volume>=0),estimated_1rm numeric,completed_at timestamptz,updated_at timestamptz not null,primary key(session_id,user_id));
do $$declare t text;begin
 foreach t in array array['planned_workouts','training_sessions','session_results'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select,insert,update on public.%I to authenticated',t);
  execute format('create policy owner on public.%I for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid())',t);
 end loop;
end$$;
\ir ../../docs/workout-atomic-completion.sql
insert into public.planned_workouts(id,user_id,scheduled_date,title,workout,status,created_at,updated_at) values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','2026-12-15','Bench','{}','started','2026-12-15 10:00Z','2026-12-15 10:00:00.000001Z'),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002','2026-12-15','Other','{}','started','2026-12-15 10:00Z','2026-12-15 10:00Z');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$declare p jsonb;s jsonb;r jsonb;b jsonb;receipt jsonb;begin
 select to_jsonb(x) into p from public.planned_workouts x where id='00000000-0000-4000-8000-000000000011';
 p:=p||'{"status":"completed","workout":{"note":"finished"},"updated_at":"2026-12-15T11:00:00Z"}'::jsonb;
 s:=jsonb_build_object('id',p->'id','user_id',p->'user_id','planned_workout_id',p->'id','shared_session_id','00000000-0000-4000-8000-000000000099','title','Bench','session_date',p->'scheduled_date','workout',p->'workout','total_volume',100,'created_at',p->'created_at','updated_at',p->'updated_at','completed_at',p->'updated_at');
 r:=jsonb_build_object('session_id',s->'shared_session_id','user_id',p->'user_id','workout',p->'workout','total_volume',-1,'completed_at',s->'completed_at','updated_at',s->'updated_at');
 b:='{"kind":"update","updatedAt":"2026-12-15T10:00:00.000001Z"}';
 begin perform public.workset_complete_workout(p,b,s,r);raise exception 'Invalid shared result accepted';exception when check_violation then null;end;
 if exists(select 1 from public.training_sessions) or exists(select 1 from public.session_results) or exists(select 1 from public.planned_workouts where status='completed') then raise exception 'Partial completion escaped rollback';end if;
 r:=r||'{"total_volume":100}';
 begin perform public.workset_complete_workout(p,'{"kind":"update","updatedAt":"2026-12-15T10:00:00.000002Z"}',s,r);raise exception 'Stale revision accepted';exception when serialization_failure then null;end;
 begin perform public.workset_complete_workout(p||'{"user_id":"00000000-0000-4000-8000-000000000002"}',b,s,r);raise exception 'Cross-owner accepted';exception when insufficient_privilege then null;end;
 receipt:=public.workset_complete_workout(p,b,s,r);
 if receipt->>'committed'<>'true' or receipt->>'session_id'<>s->>'id' then raise exception 'Missing receipt';end if;
 if public.workset_complete_workout(p,b,s,r) is distinct from receipt then raise exception 'Retry not idempotent';end if;
 begin perform public.workset_complete_workout(p,b,s||'{"total_volume":999}',r);raise exception 'Divergent retry accepted';exception when serialization_failure then null;end;
 if (select count(*) from public.training_sessions)<>1 or (select count(*) from public.session_results)<>1 then raise exception 'Duplicate completion';end if;
end$$;
reset role;
do $$begin
 if not exists(select 1 from public.planned_workouts where id='00000000-0000-4000-8000-000000000012' and status='started') then raise exception 'Other account modified';end if;
 if has_function_privilege('anon','public.workset_complete_workout(jsonb,jsonb,jsonb,jsonb)','execute') then raise exception 'Anonymous completion allowed';end if;
end$$;
