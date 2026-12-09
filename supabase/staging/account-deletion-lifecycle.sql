-- STAGING ONLY. Not a migration and not a production deletion endpoint.
-- Run against disposable PostgreSQL/Supabase after reviewing the release gate.
-- The trusted server must verify identity/recent authentication and never accept
-- an account UUID from an untrusted client. No data erasure occurs here.
begin;
create schema workset_deletion_private;
revoke all on schema workset_deletion_private from public, anon, authenticated;
grant usage on schema workset_deletion_private to service_role;
create table workset_deletion_private.requests (
  account_id uuid primary key,
  status text not null default 'active' check (status in ('active','scheduled','purging','deleted')),
  requested_at timestamptz,
  purge_at timestamptz,
  completed_at timestamptz,
  lease_token uuid,
  lease_until timestamptz,
  check ((lease_token is null) = (lease_until is null)),
  check (lease_token is null or status='purging'),
  check (
    (status='active' and requested_at is null and purge_at is null and completed_at is null) or
    (status in ('scheduled','purging') and requested_at is not null and purge_at is not null and completed_at is null) or
    (status='deleted' and requested_at is not null and purge_at is not null and completed_at is not null)
  )
);
alter table workset_deletion_private.requests enable row level security;
revoke all on table workset_deletion_private.requests from public, anon, authenticated;
grant select, insert, update on table workset_deletion_private.requests to service_role;
create policy service_only on workset_deletion_private.requests
  for all to service_role using (true) with check (true);
create index requests_due on workset_deletion_private.requests (purge_at) where status='scheduled';
create index requests_retry on workset_deletion_private.requests (lease_until) where status='purging';

-- Service-only request and restore. Row lock serializes restore vs worker claim.
create function public.workset_deletion_request(p_account uuid, p_action text)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
  if p_account is null or p_action is null or p_action not in ('status','schedule','delete_now','restore') then
    raise exception 'invalid deletion request';
  end if;
  if p_action in ('schedule','delete_now') then
    insert into workset_deletion_private.requests(account_id) values(p_account) on conflict do nothing;
  end if;
  select * into r from workset_deletion_private.requests where account_id=p_account for update;
  if not found then
    if p_action='status' then return jsonb_build_object('status','active'); end if;
    raise exception 'account not scheduled';
  end if;
  ts:=clock_timestamp();
  if p_action='schedule' then
    if r.status='active' then
      update workset_deletion_private.requests set status='scheduled',requested_at=ts,purge_at=ts+interval '720 hours'
        where account_id=p_account returning * into r;
    elsif r.status<>'scheduled' then raise exception 'account cannot be scheduled';
    end if;
  elsif p_action='restore' then
    if r.status<>'scheduled' or ts>=r.purge_at then raise exception 'recovery unavailable'; end if;
    update workset_deletion_private.requests set status='active',requested_at=null,purge_at=null
      where account_id=p_account returning * into r;
  elsif p_action='delete_now' and r.status in ('active','scheduled') then
    update workset_deletion_private.requests set status='purging',requested_at=coalesce(requested_at,ts),purge_at=ts
      where account_id=p_account returning * into r;
  end if;
  -- Never expose the worker lease through an account status response.
  return jsonb_build_object('status',r.status,'requestedAt',r.requested_at,'purgeAt',r.purge_at,'completedAt',r.completed_at);
end;
$$;
revoke all on function public.workset_deletion_request(uuid,text) from public, anon, authenticated;
grant execute on function public.workset_deletion_request(uuid,text) to service_role;

-- A short lease permits recovery after a worker crash. A future worker MUST
-- make erasure steps idempotent and renew or stop before lease expiration.
create function public.workset_deletion_claim()
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
  select * into r from workset_deletion_private.requests
    where (status='scheduled' and purge_at<=clock_timestamp())
       or (status='purging' and (lease_until is null or lease_until<=clock_timestamp()))
    order by purge_at,account_id limit 1 for update skip locked;
  if not found then return null; end if;
  ts:=clock_timestamp();
  update workset_deletion_private.requests set status='purging',lease_token=gen_random_uuid(),lease_until=ts+interval '5 minutes'
    where account_id=r.account_id returning * into r;
  return jsonb_build_object('accountId',r.account_id,'leaseToken',r.lease_token,'leaseUntil',r.lease_until);
end;
$$;
revoke all on function public.workset_deletion_claim() from public, anon, authenticated;
grant execute on function public.workset_deletion_claim() to service_role;

create function public.workset_deletion_worker(p_account uuid,p_token uuid,p_action text)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
  if p_account is null or p_token is null or p_action is null or p_action not in ('renew','retry','confirm_erased') then
    raise exception 'invalid worker request';
  end if;
  select * into r from workset_deletion_private.requests where account_id=p_account for update;
  ts:=clock_timestamp();
  if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=ts then
    raise exception 'worker lease expired or invalid';
  end if;
  if p_action='renew' then
    update workset_deletion_private.requests set lease_until=ts+interval '5 minutes' where account_id=p_account returning * into r;
  elsif p_action='retry' then
    update workset_deletion_private.requests set lease_token=null,lease_until=null where account_id=p_account returning * into r;
  else
    -- Trusted worker must independently verify physical erasure first.
    update workset_deletion_private.requests set status='deleted',completed_at=ts,lease_token=null,lease_until=null
      where account_id=p_account returning * into r;
  end if;
  return jsonb_build_object('status',r.status,'leaseUntil',r.lease_until,'completedAt',r.completed_at);
end;
$$;
revoke all on function public.workset_deletion_worker(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.workset_deletion_worker(uuid,uuid,text) to service_role;
commit;
