-- Production phase 1 candidate: workout reliability ONLY.
-- Requires owner approval and verified backup before execution.
-- No account-deletion, scheduler, community or frontend activation.
-- All four tested staging migration bodies in one atomic transaction.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $preflight$
begin
 if exists(select 1 from public.training_sessions where planned_workout_id is not null
  group by user_id,planned_workout_id having count(*)>1) then
  raise exception 'Duplicate owner/plan rows: abort without modifying data';
 end if;
 if to_regclass('public.workset_training_owner_plan_unique') is not null
 or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in
 ('workset_correct_training_session','workset_complete_workout','workset_save_strength_maxes','workset_save_classic_workout','workset_cancel_classic_workout')) then
  raise exception 'Migration target already present: review rather than overwrite';
 end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind='r' and not c.relrowsecurity) then
  raise exception 'Public table missing RLS: abort';
 end if;
end
$preflight$;

-- Source: docs/workout-correction-revision.sql (Git blob ef941a0bc0721a70bc66df5c380c7ce4b6f374a9)
-- Candidate: install in staging before releasing the revised editor.
-- Keep the existing audited RPC for legacy clients. The new entry point
-- requires an observed row revision and locks it for the entire audited edit.

-- A completed session has one owner/plan identity. Do not discard any
-- historical duplicates: index creation fails transactionally if present.
create unique index workset_training_owner_plan_unique
 on public.training_sessions(user_id,planned_workout_id) where planned_workout_id is not null;
create function public.workset_correct_training_session(
 target_session uuid, expected_revision timestamptz, new_title text,
 new_workout jsonb, new_total_volume numeric, new_estimated_1rm numeric,
 new_bodyweight numeric
) returns void
language plpgsql security invoker set search_path=''
as $$
declare owner_id uuid; actual_revision timestamptz;
begin
 if auth.uid() is null or expected_revision is null then
  raise exception 'Signed-in owner and observed revision required' using errcode='42501';
 end if;
 select s.user_id,s.updated_at into owner_id,actual_revision
 from public.training_sessions s
 where s.id=target_session and s.user_id=auth.uid()
 for update;
 if not found then raise exception 'Workout not available' using errcode='42501';end if;
 if actual_revision is distinct from expected_revision then
  raise exception 'Workout changed on another device. Review the latest version.' using errcode='40001';
 end if;
 -- Existing RPC preserves the before/after audit and linked legacy record.
 perform public.update_my_training_session(target_session,new_title,new_workout,new_total_volume,new_estimated_1rm,new_bodyweight);
end
$$;
revoke all on function public.workset_correct_training_session(uuid,timestamptz,text,jsonb,numeric,numeric,numeric) from public,anon,authenticated;
grant execute on function public.workset_correct_training_session(uuid,timestamptz,text,jsonb,numeric,numeric,numeric) to authenticated;

-- Source: docs/workout-atomic-completion.sql (Git blob 6ec81598e52a74667d66afbc88efe99c6afdfe51)
-- Staging candidate; install after workout-correction-revision.sql.
-- All three writes are one PostgREST transaction. Any conflict rolls back
-- the entire completion. Existing RLS remains in force.

create function public.workset_complete_workout(
 p_plan jsonb,p_plan_base jsonb,p_session jsonb,p_shared jsonb default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 actor uuid:=auth.uid();
 p public.planned_workouts; s public.training_sessions; r public.session_results;
 old_plan public.planned_workouts; old_session public.training_sessions; old_shared public.session_results;
 has_plan boolean; has_session boolean; has_shared boolean;
begin
 p:=jsonb_populate_record(null::public.planned_workouts,p_plan);
 s:=jsonb_populate_record(null::public.training_sessions,p_session);
 if p_shared is not null then r:=jsonb_populate_record(null::public.session_results,p_shared);end if;
 if actor is null or p.user_id is distinct from actor or s.user_id is distinct from actor
  or p.id is null or s.id is null or s.planned_workout_id is distinct from p.id
  or p.status is distinct from 'completed' or s.completed_at is null
  or p.updated_at is null or s.updated_at is null or s.legacy_log_id is not null
  or p.workout is distinct from s.workout or p.scheduled_date is distinct from s.session_date
  or (p_shared is null and s.shared_session_id is not null)
  or (p_shared is not null and (r.user_id is distinct from actor or r.session_id is null
   or r.session_id is distinct from s.shared_session_id or r.updated_at is null
   or r.completed_at is distinct from s.completed_at)) then
  raise exception 'Invalid completion identity' using errcode='42501';
 end if;
 -- Serialize completion calls for this account/plan. Row locks and unique
 -- constraints also protect against older clients writing concurrently.
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||p.id::text,0));
 select * into old_plan from public.planned_workouts where id=p.id and user_id=actor for update;
 has_plan:=found;
 select * into old_session from public.training_sessions where user_id=actor and planned_workout_id=p.id for update;
 has_session:=found;
 if p_shared is not null then
  select * into old_shared from public.session_results where session_id=r.session_id and user_id=actor for update;
  has_shared:=found;
 else has_shared:=false;end if;
 -- Typed comparisons preserve PostgreSQL timestamp precision and normalize
 -- JSON property order. An exact previously committed request is idempotent.
 if has_plan and old_plan is not distinct from p and has_session and old_session is not distinct from s
  and (p_shared is null or (has_shared and old_shared is not distinct from r)) then
  return jsonb_build_object('committed',true,'session_id',s.id);
 end if;
 if has_session or has_shared then raise exception 'Completion already exists; review versions' using errcode='40001';end if;
 if has_plan then
  if old_plan.status not in ('planned','started') or p_plan_base->>'kind' is distinct from 'update'
   or old_plan.updated_at is distinct from (p_plan_base->>'updatedAt')::timestamptz
   or old_plan.title is distinct from p.title or old_plan.scheduled_date is distinct from p.scheduled_date
   or old_plan.created_at is distinct from p.created_at
   or old_plan.source_program_id is distinct from p.source_program_id
   or old_plan.source_program_name is distinct from p.source_program_name
   or old_plan.source_week is distinct from p.source_week or old_plan.source_day is distinct from p.source_day then
   raise exception 'Plan changed; review versions' using errcode='40001';
  end if;
  update public.planned_workouts set status=p.status,workout=p.workout,updated_at=p.updated_at
   where id=p.id and user_id=actor and updated_at=old_plan.updated_at;
  if not found then raise exception 'Plan update not confirmed' using errcode='40001';end if;
 else
  if p_plan_base->>'kind' is distinct from 'insert' then raise exception 'Plan missing; review versions' using errcode='40001';end if;
  insert into public.planned_workouts select (p).*;
 end if;
 insert into public.training_sessions select (s).*;
 if p_shared is not null then insert into public.session_results select (r).*;end if;
 return jsonb_build_object('committed',true,'session_id',s.id);
end
$$;
revoke all on function public.workset_complete_workout(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.workset_complete_workout(jsonb,jsonb,jsonb,jsonb) to authenticated;

-- Source: docs/strength-maxes-revision.sql (Git blob e3bd0db316f1ee98729952183aedaaad48259094)
-- Staging candidate: paired strength maxima save with observed revisions.

create function public.workset_save_strength_maxes(p_one jsonb,p_one_base jsonb,p_training jsonb,p_training_base jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid:=auth.uid(); a public.one_rep_maxes; b public.training_maxes;
 old_a public.one_rep_maxes; old_b public.training_maxes; has_a boolean; has_b boolean;
begin
 a:=jsonb_populate_record(null::public.one_rep_maxes,p_one);
 b:=jsonb_populate_record(null::public.training_maxes,p_training);
 if actor is null or a.user_id is distinct from actor or b.user_id is distinct from actor
 or a.updated_at is null or a.updated_at is distinct from b.updated_at
 or b.squat is distinct from round(a.squat*0.85,2) or b.bench is distinct from round(a.bench*0.85,2)
 or b.deadlift is distinct from round(a.deadlift*0.85,2) or b.press is distinct from round(a.press*0.85,2)
 or least(a.squat,a.bench,a.deadlift,a.press)<0 then
  raise exception 'Invalid strength maxima' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('strength-maxes:'||actor::text,0));
 select * into old_a from public.one_rep_maxes where user_id=actor for update;has_a:=found;
 select * into old_b from public.training_maxes where user_id=actor for update;has_b:=found;
 if has_a and has_b and old_a is not distinct from a and old_b is not distinct from b then
  return jsonb_build_object('committed',true,'user_id',actor);
 end if;
 if (has_a and (p_one_base->>'kind' is distinct from 'update' or old_a.updated_at is distinct from (p_one_base->>'updatedAt')::timestamptz))
 or (not has_a and p_one_base->>'kind' is distinct from 'insert')
 or (has_b and (p_training_base->>'kind' is distinct from 'update' or old_b.updated_at is distinct from (p_training_base->>'updatedAt')::timestamptz))
 or (not has_b and p_training_base->>'kind' is distinct from 'insert') then
  raise exception 'Strength maxima changed; review saved edits' using errcode='40001';
 end if;
 if has_a then
  update public.one_rep_maxes set squat=a.squat,bench=a.bench,deadlift=a.deadlift,press=a.press,updated_at=a.updated_at
  where user_id=actor and updated_at=old_a.updated_at;
  if not found then raise exception '1RM update not confirmed' using errcode='40001';end if;
 else insert into public.one_rep_maxes select (a).*;end if;
 if has_b then
  update public.training_maxes set squat=b.squat,bench=b.bench,deadlift=b.deadlift,press=b.press,updated_at=b.updated_at
  where user_id=actor and updated_at=old_b.updated_at;
  if not found then raise exception 'Training max update not confirmed' using errcode='40001';end if;
 else insert into public.training_maxes select (b).*;end if;
 return jsonb_build_object('committed',true,'user_id',actor);
end
$$;
revoke all on function public.workset_save_strength_maxes(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.workset_save_strength_maxes(jsonb,jsonb,jsonb,jsonb) to authenticated;

-- Source: docs/classic-workout-revision.sql (Git blob e49ef2dd37d18eca5567a2aacacbab98f047075c)
-- Legacy classic runner: owner/revision guarded, online-only save.
-- Preserve prior tracked runs; never rewrite a completed history record
-- unless starting a new tracked run and detaching the prior legacy link.

create function public.workset_save_classic_workout(p_log jsonb,p_base jsonb,p_history jsonb,p_shared jsonb default null,p_restart_after timestamptz default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid:=auth.uid(); w public.workout_logs; h public.training_sessions; r public.session_results;
 old_w public.workout_logs; old_h public.training_sessions; old_r public.session_results;
 has_w boolean; has_h boolean; has_r boolean; restart boolean:=false;
begin
 w:=jsonb_populate_record(null::public.workout_logs,p_log);
 h:=jsonb_populate_record(null::public.training_sessions,p_history);
 if p_shared is not null then r:=jsonb_populate_record(null::public.session_results,p_shared);end if;
 if actor is null or w.user_id is distinct from actor or h.user_id is distinct from actor
 or w.program is null or w.week is null or w.lift is null or w.updated_at is null
 or h.updated_at is distinct from w.updated_at or h.workout is distinct from w.workout
 or h.program is distinct from w.program or h.week is distinct from w.week or h.primary_lift is distinct from w.lift
 or h.session_date is distinct from w.workout_date or h.completed_at is distinct from w.completed_at
 or h.planned_workout_id is not null or h.legacy_log_id is not null
 or (p_shared is null and h.shared_session_id is not null)
 or (p_shared is not null and (r.user_id is distinct from actor or r.session_id is null or r.session_id is distinct from h.shared_session_id
 or r.updated_at is distinct from w.updated_at or r.completed_at is distinct from w.completed_at)) then
 raise exception 'Invalid classic workout identity' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||w.program||':'||w.week::text||':'||w.lift,0));
 select * into old_w from public.workout_logs where user_id=actor and program=w.program and week=w.week and lift=w.lift for update;has_w:=found;
 if has_w then
  select * into old_h from public.training_sessions where legacy_log_id=old_w.id and user_id=actor for update;has_h:=found;
  -- A verified revision must refer to the exact original record.
  if p_base->>'kind' is distinct from 'update' or old_w.updated_at is distinct from (p_base->>'updatedAt')::timestamptz or old_w.id::text is distinct from p_base->>'id' then
    raise exception 'Classic workout changed; local draft retained' using errcode='40001';end if;
  restart:=old_w.completed_at is not null and p_restart_after is not null and old_w.completed_at<p_restart_after;
  if old_w.completed_at is not null and not restart then raise exception 'Completed history must use the correction editor' using errcode='40001';end if;
  if has_h and (old_h.updated_at is distinct from old_w.updated_at or (old_h.completed_at is not null and not restart)) then
    raise exception 'Classic history changed; local draft retained' using errcode='40001';end if;
 else
  has_h:=false;
  if p_base->>'kind' is distinct from 'insert' then raise exception 'Classic workout missing; local draft retained' using errcode='40001';end if;
 end if;
 if p_shared is not null then
  select * into old_r from public.session_results where session_id=r.session_id and user_id=actor for update;has_r:=found;
  if has_r and (not has_w or old_r.updated_at is distinct from old_w.updated_at or old_r.completed_at is not null) then
    raise exception 'Shared result changed; local draft retained' using errcode='40001';end if;
 else has_r:=false;end if;
 if has_w then
  if restart and has_h then
   update public.training_sessions set legacy_log_id=null where id=old_h.id and user_id=actor;
   has_h:=false;
  end if;
  update public.workout_logs set workout=w.workout,workout_date=w.workout_date,completed_at=w.completed_at,updated_at=w.updated_at
   where id=old_w.id and user_id=actor returning * into w;
 else
  w.id:=coalesce(w.id,gen_random_uuid());w.created_at:=coalesce(w.created_at,w.updated_at);
  insert into public.workout_logs select (w).* returning * into w;
 end if;
 h.legacy_log_id:=w.id;
 if has_h then
  update public.training_sessions set shared_session_id=h.shared_session_id,title=h.title,program=h.program,week=h.week,primary_lift=h.primary_lift,
   session_date=h.session_date,workout=h.workout,total_volume=h.total_volume,estimated_1rm=h.estimated_1rm,bodyweight=h.bodyweight,
   completed_at=h.completed_at,updated_at=h.updated_at where id=old_h.id and user_id=actor returning * into h;
 else
  h.id:=coalesce(h.id,gen_random_uuid());h.created_at:=coalesce(h.created_at,w.updated_at);h.started_at:=coalesce(h.started_at,w.created_at);
  insert into public.training_sessions select (h).* returning * into h;
 end if;
 if p_shared is not null then
  if has_r then update public.session_results set workout=r.workout,total_volume=r.total_volume,estimated_1rm=r.estimated_1rm,completed_at=r.completed_at,updated_at=r.updated_at where session_id=r.session_id and user_id=actor;
  else insert into public.session_results select (r).*;end if;
 end if;
 return jsonb_build_object('log',to_jsonb(w),'session',to_jsonb(h));
end
$$;
revoke all on function public.workset_save_classic_workout(jsonb,jsonb,jsonb,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.workset_save_classic_workout(jsonb,jsonb,jsonb,jsonb,timestamptz) to authenticated;
-- Cancellation must observe the same revision and never remove a completed row.
create function public.workset_cancel_classic_workout(p_id uuid,p_revision timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare actor uuid:=auth.uid(); w public.workout_logs; h public.training_sessions;
begin
 if actor is null or p_id is null or p_revision is null then raise exception 'Observed owner revision required' using errcode='42501';end if;
 select * into w from public.workout_logs where id=p_id and user_id=actor for update;
 if not found or w.updated_at is distinct from p_revision or w.completed_at is not null then raise exception 'Classic workout changed' using errcode='40001';end if;
 select * into h from public.training_sessions where legacy_log_id=w.id and user_id=actor for update;
 if found then
  if h.completed_at is not null or h.updated_at is distinct from w.updated_at then raise exception 'Classic history changed' using errcode='40001';end if;
  delete from public.training_sessions where id=h.id and user_id=actor;
 end if;
 delete from public.workout_logs where id=w.id and user_id=actor;
 return true;
end
$$;
revoke all on function public.workset_cancel_classic_workout(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.workset_cancel_classic_workout(uuid,timestamptz) to authenticated;

-- Validate privilege boundaries before committing.
do $postflight$
declare f record; n integer:=0;
begin
 for f in select p.oid,p.prosecdef from pg_proc p join pg_namespace s on s.oid=p.pronamespace
 where s.nspname='public' and p.proname in
 ('workset_correct_training_session','workset_complete_workout','workset_save_strength_maxes','workset_save_classic_workout','workset_cancel_classic_workout')
 loop
  n:=n+1;
  if f.prosecdef or has_function_privilege('anon',f.oid,'EXECUTE')
  or not has_function_privilege('authenticated',f.oid,'EXECUTE') then
   raise exception 'Unexpected RPC permission: rollback';
  end if;
 end loop;
 if n<>5 then raise exception 'Expected exactly five RPCs: rollback'; end if;
 if not exists(select 1 from pg_index i join pg_class c on c.oid=i.indexrelid
 where c.oid=to_regclass('public.workset_training_owner_plan_unique') and i.indisunique and i.indisvalid) then
  raise exception 'Expected valid unique index: rollback';
 end if;
end
$postflight$;
commit;
