-- STAGING ONLY. Install after claim and shared-record guard schemas.
-- No automatic processing or production migration. Requires Auth ban first.
begin;
alter table workset_private.account_deletion_claims add column drain_until timestamptz,
 add column final_authorized_until timestamptz;
create function workset_private.deletion_service_plan(p_target uuid,p_operation uuid,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cutoff timestamptz; objects jsonb;
begin
 if p_action not in ('check','revoke','media','finalize') or p_action is null then
  raise exception 'Invalid action' using errcode='22023';
 end if;
 perform 1 from public.account_deletion_requests r where r.user_id=p_target and r.status='processing' for update;
 if not found then raise exception 'Processing request required' using errcode='42501';end if;
 select c.drain_until into cutoff from workset_private.account_deletion_claims c
 where c.user_id=p_target and c.operation_id=p_operation for update;
 if not found then raise exception 'Exact fulfillment claim required' using errcode='42501';end if;
 perform workset_private.assert_no_shared_deletion_loss(p_target);
 if p_action='check' then return jsonb_build_object('ready',true);end if;
 if not exists(select 1 from auth.users where id=p_target and banned_until>now()+interval '48 hours') then
  raise exception 'Account must be banned for the drain window' using errcode='23514';
 end if;
 if p_action='revoke' then
  -- Auth-managed table; verify supported behavior in actual staging Auth.
  delete from auth.sessions where user_id=p_target;
  -- Every explicit revocation restarts the drain. Resume with media action.
  cutoff:=now()+interval '48 hours';
  update workset_private.account_deletion_claims set drain_until=cutoff,final_authorized_until=null where user_id=p_target;
  return jsonb_build_object('ready',false,'drain_until',cutoff);
 end if;
 if cutoff is null or cutoff>now() then
  return jsonb_build_object('ready',false,'drain_until',cutoff);
 end if;
 if exists(select 1 from auth.sessions where user_id=p_target) then
  raise exception 'Sessions reappeared; repeat revocation and drain' using errcode='23514';
 end if;
 -- Mixed ownership is not safe to delete automatically.
 if exists(select 1 from storage.objects o where
   (o.owner=p_target or o.owner_id=p_target::text or
    (o.bucket_id='workoutboard-progress' and split_part(o.name,'/',1)=p_target::text))
   and (o.bucket_id is distinct from 'workoutboard-progress'
    or split_part(o.name,'/',1) is distinct from p_target::text
    or (o.owner is not null and o.owner<>p_target)
    or (o.owner_id is not null and o.owner_id<>p_target::text))) then
  raise exception 'Storage ownership requires manual reconciliation' using errcode='23514';
 end if;
 select coalesce(jsonb_agg(o.name order by o.name),'[]'::jsonb) into objects
 from storage.objects o where o.bucket_id='workoutboard-progress' and split_part(o.name,'/',1)=p_target::text;
 if p_action='media' then return jsonb_build_object('ready',true,'objects',objects);end if;
 if jsonb_array_length(objects)>0 then raise exception 'Storage removal not confirmed' using errcode='23514';end if;
 delete from public.progress_photos where user_id=p_target;
 -- The final Auth trigger requires a fresh, account-bound authorization.
 update workset_private.account_deletion_claims set final_authorized_until=clock_timestamp()+interval '5 minutes'
 where user_id=p_target and operation_id=p_operation;
 return jsonb_build_object('ready',true,'authorized_until',(select final_authorized_until from workset_private.account_deletion_claims where user_id=p_target));
end
$$;
revoke all on function workset_private.deletion_service_plan(uuid,uuid,text) from public,anon,authenticated;
grant execute on function workset_private.deletion_service_plan(uuid,uuid,text) to service_role;
create function public.workset_deletion_service_plan(p_target uuid,p_operation uuid,p_action text)
returns jsonb language sql security invoker set search_path='' as $$
 select workset_private.deletion_service_plan(p_target,p_operation,p_action)
$$;
revoke all on function public.workset_deletion_service_plan(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.workset_deletion_service_plan(uuid,uuid,text) to service_role;
commit;
