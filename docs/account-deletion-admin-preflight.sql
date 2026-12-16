-- Internal fulfillment preflight. Requires the guard and request schemas.
-- Read only: counts dependencies but never releases a deletion automatically.
begin;
create function workset_deletion_request_private.admin_preflight(p_target uuid,p_expected_user uuid)
returns table(dependency text,affected bigint)
language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or caller is distinct from p_expected_user or not public.is_workout_admin() then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 if not exists(select 1 from public.account_deletion_requests r where r.user_id=p_target) then
  raise exception 'Deletion request not found' using errcode='22023';
 end if;
 return query select d.dependency,d.affected from workset_private.account_deletion_dependencies(p_target) d
 union all select 'private_progress_photo_records',count(*) from public.progress_photos p where p.user_id=p_target
 union all select 'owned_storage_objects',count(*) from storage.objects o where o.owner_id=p_target::text or o.owner=p_target
  or (o.bucket_id='workoutboard-progress' and split_part(o.name,'/',1)=p_target::text)
 union all select 'active_auth_sessions',count(*) from auth.sessions s where s.user_id=p_target and (s.not_after is null or s.not_after>now());
end
$$;
revoke all on function workset_deletion_request_private.admin_preflight(uuid,uuid) from public,anon,authenticated;
grant execute on function workset_deletion_request_private.admin_preflight(uuid,uuid) to authenticated;
create function public.workset_admin_deletion_preflight(p_target uuid,p_expected_user uuid)
returns table(dependency text,affected bigint)
language sql stable security invoker set search_path='' as $$
 select * from workset_deletion_request_private.admin_preflight(p_target,p_expected_user)
$$;
revoke all on function public.workset_admin_deletion_preflight(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_admin_deletion_preflight(uuid,uuid) to authenticated;
commit;
