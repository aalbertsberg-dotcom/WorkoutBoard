-- Staging candidate; install after workout-correction-revision.sql.
-- All three writes are one PostgREST transaction. Any conflict rolls back
-- the entire completion. Existing RLS remains in force.
begin;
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
commit;
