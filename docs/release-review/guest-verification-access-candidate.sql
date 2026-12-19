-- Candidate only. Apply only after isolated database contract tests and review.
-- Preserve the existing active-account gate, RLS ownership and runtime grants.
begin;
create function workset_deletion_gate.current_email_verified()
returns boolean language sql stable security definer set search_path to '' as $$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false' and exists (
  select 1 from auth.users u where u.id=auth.uid()
   and u.is_anonymous is false and u.email is not null and u.email_confirmed_at is not null
 )
$$;
revoke all on function workset_deletion_gate.current_email_verified() from public,anon,authenticated,service_role;
grant execute on function workset_deletion_gate.current_email_verified() to authenticated;

-- Every non-personal table gets a restrictive policy, never a permissive
-- alternative. Fail if the catalog changes rather than silently allowing
-- guests into an unreviewed table.
do $$
declare t record;
 personal constant text[]:=array['body_measurements','equipment_profiles','exercise_name_aliases','exercise_substitutions','exercise_timer_presets','hydration_entries','nutrition_device_daily','nutrition_entries','nutrition_foods','nutrition_preferences','one_rep_max_history','one_rep_maxes','planned_workouts','profiles','program_library','program_versions','progress_photos','training_goals','training_maxes','training_sessions','user_program_tracking','whiteboard_drawings','whiteboard_notes','workout_edit_audit','workout_logs','workout_templates'];
begin
 for t in select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','p')
 loop
  if not t.relrowsecurity then raise exception 'RLS missing on %',t.relname;end if;
  if not(t.relname=any(personal)) then
   execute format('create policy workset_verified_community on public.%I as restrictive for all to authenticated using ((select workset_deletion_gate.current_email_verified())) with check ((select workset_deletion_gate.current_email_verified()))',t.relname);
  end if;
 end loop;
end $$;

-- Do not let a guest expose their profile or publish a community program.
create policy workset_verified_profile_sharing on public.profiles as restrictive for all to authenticated
using ((select workset_deletion_gate.current_email_verified()) or id=auth.uid())
with check ((select workset_deletion_gate.current_email_verified()) or
 (id=auth.uid() and community_opt_in is false and community_share_bodyweight is false));
create policy workset_verified_program_sharing on public.program_library as restrictive for all to authenticated
using ((select workset_deletion_gate.current_email_verified()) or visibility='system' or
 (owner_user_id=auth.uid() and visibility='private'))
with check ((select workset_deletion_gate.current_email_verified()) or
 (owner_user_id=auth.uid() and visibility='private'));
create policy workset_verified_shared_training on public.training_sessions as restrictive for all to authenticated
using ((select workset_deletion_gate.current_email_verified()) or (user_id=auth.uid() and shared_session_id is null))
with check ((select workset_deletion_gate.current_email_verified()) or (user_id=auth.uid() and shared_session_id is null));

-- SECURITY DEFINER RPCs can bypass table RLS. Preserve the existing
-- pre-request session check and use an exact private-workout allowlist.
-- Missing or nested non-RPC paths are rejected for unverified users.
-- Relation access remains governed by the restrictive policies above.
create or replace function public.workset_require_active_data_request()
returns void language plpgsql set search_path to '' as $$
declare path text:=ltrim(coalesce(current_setting('request.path',true),''),'/');
begin
 if current_user='authenticated' then
  if not workset_deletion_gate.current_account_active() then
   raise exception using errcode='42501',message='Account access suspended';
  end if;
  if not workset_deletion_gate.current_email_verified() then
   if path like 'rpc/%' then
    if path not in ('rpc/is_workout_admin','rpc/start_program_tracking','rpc/pause_program_tracking','rpc/resume_program_tracking','rpc/resume_program_tracking_with_option','rpc/complete_program_tracking','rpc/cancel_program_tracking','rpc/update_my_training_session','rpc/workset_cancel_classic_workout','rpc/workset_complete_workout','rpc/workset_correct_training_session','rpc/workset_save_classic_workout','rpc/workset_save_strength_maxes','rpc/workset_sync_device_nutrition','rpc/workset_edge_account_active','rpc/workset_edge_email_verified') then
     raise exception using errcode='42501',message='Verify your email to use this feature';
    end if;
   elsif path='' or path like '%/%' then
    raise exception using errcode='42501',message='Unverified account request unavailable';
   end if;
  end if;
 end if;
end $$;
-- Privileged Edge functions can verify the live caller using this narrow RPC.
create function public.workset_edge_email_verified()
returns boolean language sql stable security invoker set search_path to '' as $$
 select workset_deletion_gate.current_account_active() and workset_deletion_gate.current_email_verified()
$$;
revoke all on function public.workset_edge_email_verified() from public,anon,authenticated,service_role;
grant execute on function public.workset_edge_email_verified() to authenticated;
-- A guest must be able to ask for the verification status (false), not mutate it.
-- No Auth setting, scheduler, deletion grant, request, or account mutation.
commit;
