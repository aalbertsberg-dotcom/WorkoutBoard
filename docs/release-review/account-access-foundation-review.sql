-- REVIEW ONLY: prerequisite for the integrated production cutover.
-- Do not deploy independently: changes existing-client access for all authenticated
-- Data API and Storage requests. No worker dispatch, cron or account deletion invocation.
-- All account lifecycle paths stay disabled in app/Edge until full approval.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
begin
 if to_regnamespace('workset_deletion_private') is not null or to_regnamespace('workset_deletion_gate') is not null
 then raise exception 'Existing lifecycle schema: abort'; end if;
 if exists(select 1 from pg_db_role_setting s join pg_roles r on r.oid=s.setrole
 cross join lateral unnest(s.setconfig) c where r.rolname='authenticator' and c like 'pgrst.db_pre_request=%')
 then raise exception 'Existing pre-request hook: compose manually'; end if;
end
$preflight$;
-- Historical staging source: 20261209150855 account_deletion_lifecycle | source MD5 3d6d8f0e783869f7be815afa3bc620b7 =====
-- STAGING ONLY. Not a migration and not a production deletion endpoint.
-- Run against disposable PostgreSQL/Supabase after reviewing the release gate.
-- The trusted server must verify identity/recent authentication and never accept
-- an account UUID from an untrusted client. No data erasure occurs here.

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

-- Historical staging source: 20261209150858 account_deletion_access_gate | source MD5 3d93231a0d81a56bca39212773e234d8 =====
-- STAGING ONLY: test against a disposable replica before any production migration.
-- Actor-side gate for normal REST table and Storage object access, including
-- existing JWTs from older app versions. SECURITY DEFINER RPCs and Edge
-- Functions require separate enforcement. This does not hide a pending
-- account's already-shared content from other accounts or revoke sessions.

create schema workset_deletion_gate;
revoke all on schema workset_deletion_gate from public, anon, authenticated;
grant usage on schema workset_deletion_gate to authenticated;
-- No target parameter: an authenticated caller can only ask about itself.
create function workset_deletion_gate.current_account_active()
returns boolean language sql stable security definer set search_path=''
as $$
  select auth.uid() is not null
    and not exists (
      select 1 from workset_deletion_private.requests
      where account_id=auth.uid() and status<>'active'
    );
$$;
revoke all on function workset_deletion_gate.current_account_active() from public, anon, authenticated;
grant execute on function workset_deletion_gate.current_account_active() to authenticated;

-- Restrictive policies AND existing ownership/member policies rather than
-- replacing them. Fail closed on unexpected non-RLS public tables.
do $$
declare t record;
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='storage' and c.relname='objects' and c.relrowsecurity
  ) then raise exception 'storage.objects RLS missing'; end if;
  for t in
    select n.nspname as schema_name,c.relname as table_name,c.relrowsecurity
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where c.relkind in ('r','p')
      and (n.nspname='public' or (n.nspname='storage' and c.relname='objects'))
  loop
    if not t.relrowsecurity then raise exception 'RLS missing on %.%',t.schema_name,t.table_name; end if;
    execute format(
      'create policy workset_active_account_gate on %I.%I as restrictive for all to authenticated using ((select workset_deletion_gate.current_account_active())) with check ((select workset_deletion_gate.current_account_active()))',
      t.schema_name,t.table_name
    );
  end loop;
end $$;
-- Replace historical actor check with exact current session-aware staging definition.
CREATE OR REPLACE FUNCTION workset_deletion_gate.current_account_active()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); session_claim text:=auth.jwt()->>'session_id';
begin
 if actor is null or session_claim is null or session_claim !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 return exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.id=session_claim::uuid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp()))
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=actor and d.status<>'active');
end $function$;
-- Install the pre-request hook and immediately replace its historical function
-- with the current staging definition (separate authenticated-only branch).
-- Historical staging source: 20261209150910 account_deletion_access_data_api | source MD5 b63e522cd723467b4e1e22fb395aa171 =====
-- STAGING ONLY. Data API pre-request gate covers SECURITY DEFINER RPCs
-- that bypass table RLS, including calls from older app builds.
-- Supabase Storage/Realtime/Edge/Auth and GraphQL are NOT covered by this hook.

create function public.workset_require_active_data_request()
returns void language plpgsql security invoker set search_path=''
as $$
begin
 if current_user='authenticated' and not workset_deletion_gate.current_account_active() then
  raise exception using errcode='42501',message='Account access suspended';
 end if;
end;
$$;
revoke all on function public.workset_require_active_data_request() from public,anon,authenticated,service_role;
grant execute on function public.workset_require_active_data_request() to anon,authenticated,service_role;
-- Never silently replace another pre-request hook, including DB-specific config.
do $$
begin
 if not exists(select 1 from pg_roles where rolname='authenticator') then raise exception 'missing authenticator role'; end if;
 if exists(select 1 from pg_db_role_setting s join pg_roles r on r.oid=s.setrole
   cross join lateral unnest(s.setconfig) c
   where r.rolname='authenticator' and c like 'pgrst.db_pre_request=%'
   and c<>'pgrst.db_pre_request=public.workset_require_active_data_request') then
  raise exception 'Existing Data API pre-request hook must be composed manually';
 end if;
end $$;
alter role authenticator set pgrst.db_pre_request='public.workset_require_active_data_request';
notify pgrst,'reload config';
CREATE OR REPLACE FUNCTION public.workset_require_active_data_request()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if current_user='authenticated' then
  if not workset_deletion_gate.current_account_active() then
   raise exception using errcode='42501',message='Account access suspended';
  end if;
 end if;
end;
$function$;
do $postflight$
begin
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where c.relkind in ('r','p') and (n.nspname='public' or (n.nspname='storage' and c.relname='objects'))
 and (not c.relrowsecurity or not exists(select 1 from pg_policy p where p.polrelid=c.oid
 and p.polname='workset_active_account_gate' and not p.polpermissive)))
 then raise exception 'Missing restrictive account gate: rollback';end if;
 if exists(select 1 from workset_deletion_private.requests)
 then raise exception 'Unexpected lifecycle data: rollback'; end if;
end
$postflight$;
commit;
