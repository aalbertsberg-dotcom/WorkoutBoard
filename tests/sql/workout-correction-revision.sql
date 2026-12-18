\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.training_sessions(id uuid primary key,user_id uuid not null,updated_at timestamptz,title text,workout jsonb,total_volume numeric,estimated_1rm numeric,bodyweight numeric,planned_workout_id uuid);
create table public.workout_edit_audit(session_id uuid,before_workout jsonb,after_workout jsonb);
alter table public.training_sessions enable row level security;
grant select,update on public.training_sessions to authenticated;
create policy owner_read on public.training_sessions for select to authenticated using(user_id=auth.uid());
create policy owner_write on public.training_sessions for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
-- Disposable stand-in for the existing audited production RPC.
create function public.update_my_training_session(target_session uuid,new_title text,new_workout jsonb,new_total_volume numeric,new_estimated_1rm numeric,new_bodyweight numeric) returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.workout_edit_audit select id,workout,new_workout from public.training_sessions where id=target_session;
 update public.training_sessions set title=new_title,workout=new_workout,total_volume=new_total_volume,estimated_1rm=new_estimated_1rm,bodyweight=new_bodyweight,updated_at=clock_timestamp() where id=target_session;
end$$;
\ir ../../docs/workout-correction-revision.sql
insert into public.training_sessions(id,user_id,updated_at,title,workout,total_volume,estimated_1rm,bodyweight) values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','2026-12-15 10:00:00.000001+00','First','{}',0,0,null),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002','2026-12-15 10:00:00.000001+00','Other','{}',0,0,null);
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 begin perform public.workset_correct_training_session('00000000-0000-4000-8000-000000000012','2026-12-15 10:00:00.000001+00','Cross account','{}',1,1,null);raise exception 'Foreign edit permitted';exception when insufficient_privilege then null;end;
 begin perform public.workset_correct_training_session('00000000-0000-4000-8000-000000000011',null,'No revision','{}',1,1,null);raise exception 'Missing revision accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_correct_training_session('00000000-0000-4000-8000-000000000011','2026-12-15 10:00:00.000002+00','Wrong revision','{}',1,1,null);raise exception 'Microsecond mismatch accepted';exception when serialization_failure then null;end;
 perform public.workset_correct_training_session('00000000-0000-4000-8000-000000000011','2026-12-15 10:00:00.000001+00','Corrected','{"note":"corrected"}',100,50,null);
 begin perform public.workset_correct_training_session('00000000-0000-4000-8000-000000000011','2026-12-15 10:00:00.000001+00','Stale retry','{}',1,1,null);raise exception 'Stale retry accepted';exception when serialization_failure then null;end;
end$$;
reset role;
do $$begin
 if (select count(*) from public.workout_edit_audit)<>1 then raise exception 'Audit not exactly once';end if;
 if not exists(select 1 from public.training_sessions where id='00000000-0000-4000-8000-000000000011' and title='Corrected' and total_volume=100) then raise exception 'Correction not applied';end if;
 if not exists(select 1 from public.training_sessions where id='00000000-0000-4000-8000-000000000012' and title='Other') then raise exception 'Other account changed';end if;
 if has_function_privilege('anon','public.workset_correct_training_session(uuid,timestamptz,text,jsonb,numeric,numeric,numeric)','execute') then raise exception 'Anonymous correction allowed';end if;
end$$;

do $$begin
 update public.training_sessions set planned_workout_id='00000000-0000-4000-8000-000000000020' where id='00000000-0000-4000-8000-000000000011';
 begin
  insert into public.training_sessions(id,user_id,planned_workout_id) values('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020');
  raise exception 'Duplicate owner-plan record accepted';
 exception when unique_violation then null;end;
 update public.training_sessions set planned_workout_id='00000000-0000-4000-8000-000000000020' where id='00000000-0000-4000-8000-000000000012';
end$$;
