-- Legacy classic runner: owner/revision guarded, online-only save.
-- Preserve prior tracked runs; never rewrite a completed history record
-- unless starting a new tracked run and detaching the prior legacy link.
begin;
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
commit;
