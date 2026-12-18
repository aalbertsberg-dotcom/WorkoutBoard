-- Candidate: install in staging before releasing the revised editor.
-- Keep the existing audited RPC for legacy clients. The new entry point
-- requires an observed row revision and locks it for the entire audited edit.
begin;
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
commit;
