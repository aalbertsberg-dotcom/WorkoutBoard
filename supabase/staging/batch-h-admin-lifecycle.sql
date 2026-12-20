-- Explicit operator installation only. NOT a production migration.
-- Existing request, claim, shared-record, media, drain and final guards are prerequisites.
begin;
create or replace function public.workset_admin_user_overview_h()
returns jsonb language plpgsql security definer set search_path='' as $$
declare output jsonb;
begin
 if auth.uid() is null or not public.is_workout_admin() or coalesce(auth.jwt()->>'is_anonymous','true') <> 'false' then
  raise exception 'Admin access required' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(to_jsonb(v)||jsonb_build_object('is_anonymous',u.is_anonymous)), '[]'::jsonb)
 into output from public.admin_user_overview_v2() v join auth.users u on u.id=v.user_id;
 return output;
end $$;
revoke all on function public.workset_admin_user_overview_h() from public,anon,authenticated;
grant execute on function public.workset_admin_user_overview_h() to authenticated;

-- Only queues a request; never bans, revokes, removes media or deletes Auth.
-- Install this endpoint ONLY in the designated staging project.
create or replace function public.workset_admin_request_deletion_h(p_target uuid,p_expected_user uuid,p_confirmation text)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); sid text:=auth.jwt()->>'session_id'; stamp timestamptz;
begin
 if caller is null or caller is distinct from p_expected_user or p_target is null or p_target=caller
 or p_confirmation is distinct from 'DELETE' or not public.is_workout_admin()
 or coalesce(auth.jwt()->>'is_anonymous','true') <> 'false' then
  raise exception 'Admin authorization and confirmation required' using errcode='42501';
 end if;
 if sid is null or sid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  raise exception 'Recent sign-in required' using errcode='42501';
 end if;
 if not exists(select 1 from auth.sessions s where s.id=sid::uuid and s.user_id=caller
 and s.created_at>=now()-interval '10 minutes' and s.created_at<=now()+interval '30 seconds'
 and (s.not_after is null or s.not_after>now())) then
  raise exception 'Recent sign-in required' using errcode='42501';
 end if;
 if exists(select 1 from public.admin_users a where a.user_id=p_target) then
  raise exception 'Administrator targets protected' using errcode='42501';
 end if;
 if not exists(select 1 from auth.users u where u.id=p_target) then
  raise exception 'Target unavailable' using errcode='22023';
 end if;
 insert into public.account_deletion_requests(user_id) values(p_target) on conflict(user_id) do nothing;
 select r.requested_at into stamp from public.account_deletion_requests r where r.user_id=p_target;
 return stamp;
end $$;
revoke all on function public.workset_admin_request_deletion_h(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.workset_admin_request_deletion_h(uuid,uuid,text) to authenticated;
commit;
