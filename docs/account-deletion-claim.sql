-- STAGING CANDIDATE ONLY. Service-only durable claim for fulfillment.
-- Does not revoke sessions, remove files, transfer ownership or delete accounts.
-- No automatic lease expiry: a timed-out worker may still have an Auth or
-- Storage request in flight. Recover with the original operation ID only.
begin;
create table workset_private.account_deletion_claims (
 user_id uuid primary key references public.account_deletion_requests(user_id) on delete cascade,
 operation_id uuid not null unique,
 claimed_at timestamptz not null default now()
);
revoke all on workset_private.account_deletion_claims from public,anon,authenticated;
grant usage on schema workset_private to service_role;
grant select,insert on workset_private.account_deletion_claims to service_role;
grant select on public.account_deletion_requests to service_role;
grant update(status) on public.account_deletion_requests to service_role;
create function public.workset_claim_account_deletion(p_target uuid,p_operation uuid)
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare request_status text; existing_operation uuid; stamp timestamptz;
begin
 if p_target is null or p_operation is null then
  raise exception 'Exact target and operation identifiers required' using errcode='22023';
 end if;
 select r.status into request_status from public.account_deletion_requests r
 where r.user_id=p_target for update;
 if not found then raise exception 'Deletion request not found' using errcode='22023'; end if;
 select c.operation_id,c.claimed_at into existing_operation,stamp
 from workset_private.account_deletion_claims c where c.user_id=p_target;
 if found then
  if existing_operation is distinct from p_operation or request_status<>'processing' then
   raise exception 'Account has an existing fulfillment claim' using errcode='55000';
  end if;
  return stamp;
 end if;
 if request_status<>'requested' then
  raise exception 'Unclaimed processing request requires reconciliation' using errcode='55000';
 end if;
 insert into workset_private.account_deletion_claims(user_id,operation_id)
 values(p_target,p_operation) returning claimed_at into stamp;
 update public.account_deletion_requests set status='processing' where user_id=p_target;
 return stamp;
end
$$;
revoke all on function public.workset_claim_account_deletion(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_claim_account_deletion(uuid,uuid) to service_role;
commit;
