-- PRODUCTION PHASE 2 CANDIDATE: community safety and session-aware access.
-- Requires explicit owner approval and successful isolated validation.
-- Derived from the three tested source files at 0e9cc27d30704bd0a95efdf82f356375f4481953.
-- Account deletion remains DISABLED: no mutation RPC, worker, scheduler, or request endpoint.
-- One atomic transaction. Do not install alongside the older review foundation.
begin;
-- REVIEW ONLY: prerequisite for the integrated production cutover.
-- Do not deploy independently: changes existing-client access for all authenticated
-- Data API and Storage requests. No worker dispatch, cron or account deletion invocation.
-- All account lifecycle paths stay disabled in app/Edge until full approval.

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

-- Phase 2 deliberately installs only the empty lifecycle relation used by the
-- read-only access gate. No lifecycle mutation or worker RPCs are installed.
revoke all on table workset_deletion_private.requests from public,anon,authenticated,service_role;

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

-- REVIEW CANDIDATE ONLY: do not execute until canonical account access prerequisites,
-- integrated staging acceptance, recovery readiness and owner approval are established.
-- No worker scheduling or account erasure invocation.

set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
begin
 if to_regprocedure('workset_deletion_gate.current_account_active()') is null
 or to_regclass('workset_deletion_private.requests') is null then
  raise exception 'Canonical account gate must be installed and verified first';
 end if;
 if to_regclass('public.workset_content_reports') is not null
 or to_regclass('public.workset_user_blocks') is not null then
  raise exception 'Existing community schema: review before applying';
 end if;
end
$preflight$;
-- Staging migration 20261217182637 community_safety_and_access_hardening / MD5 610e8f6ac66b372ce31d319a27cfa276
-- Candidate reporting workflow. No arbitrary access to private conversations.
-- Blocking, moderation decisions, filtering and retention must be completed
-- before the public community is released.

create schema if not exists workset_moderation_private;
revoke all on schema workset_moderation_private from public,anon,authenticated;
grant usage on schema workset_moderation_private to authenticated;
create table public.workset_content_reports(
 id uuid primary key default gen_random_uuid(),
 reporter_user_id uuid not null references auth.users(id) on delete cascade,
 reported_user_id uuid not null references auth.users(id) on delete cascade,
 content_kind text not null check(content_kind in ('message','community_post')),
 content_id uuid not null,
 reason text not null check(reason in ('harassment','spam','inappropriate','other')),
 evidence text not null check(char_length(evidence)<=2000),
 status text not null default 'pending' check(status in ('pending','dismissed','removed')),
 resolved_at timestamptz,
 resolved_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(reporter_user_id,content_kind,content_id),
 check(reporter_user_id<>reported_user_id)
);
alter table public.workset_content_reports enable row level security;
revoke all on public.workset_content_reports from public,anon,authenticated;
grant select on public.workset_content_reports to authenticated;
create policy workset_reports_admin_read on public.workset_content_reports for select to authenticated
 using((select public.is_workout_admin()));
create function workset_moderation_private.report_content(p_kind text,p_target uuid,p_reason text,p_expected_user uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid; snapshot text; receipt uuid;
begin
 if caller is null or caller is distinct from p_expected_user or p_target is null
 or p_kind is null or p_kind not in ('message','community_post')
 or p_reason is null or p_reason not in ('harassment','spam','inappropriate','other') then
  raise exception 'Invalid report' using errcode='42501';
 end if;
 -- Serialize reports from each account for retry and daily-limit safety.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-report:'||caller::text,0));
 select r.id into receipt from public.workset_content_reports r
 where r.reporter_user_id=caller and r.content_kind=p_kind and r.content_id=p_target;
 if found then return receipt; end if;
 if p_kind='message' then
  select m.sender_user_id,left(m.body,2000) into subject,snapshot
  from public.workset_chat_messages m
  where m.id=p_target and exists(select 1 from public.workset_chat_members cm
    where cm.chat_id=m.chat_id and cm.user_id=caller);
 else
  select a.user_id,left(coalesce(a.title,''),2000) into subject,snapshot
  from public.community_activity a join public.profiles p on p.id=a.user_id and p.community_opt_in is true
  where a.id=p_target;
 end if;
 if subject is null or subject=caller then raise exception 'Content unavailable for reporting' using errcode='42501'; end if;
 if (select count(*) from public.workset_content_reports r where r.reporter_user_id=caller and r.created_at>=now()-interval '24 hours')>=20 then
  raise exception 'Report limit reached. Contact support for urgent additional reports.' using errcode='22023';
 end if;
 insert into public.workset_content_reports(reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence)
 values(caller,subject,p_kind,p_target,p_reason,coalesce(snapshot,'')) returning id into receipt;
 return receipt;
end
$$;
revoke all on function workset_moderation_private.report_content(text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function workset_moderation_private.report_content(text,uuid,text,uuid) to authenticated;
create function public.workset_report_content(p_kind text,p_target uuid,p_reason text,p_expected_user uuid)
returns uuid language sql security invoker set search_path='' as $$
 select workset_moderation_private.report_content(p_kind,p_target,p_reason,p_expected_user)
$$;
revoke all on function public.workset_report_content(text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.workset_report_content(text,uuid,text,uuid) to authenticated;

-- Deliberate, report-scoped administrator decisions; no general deletion API.
create function workset_moderation_private.resolve_report(p_report uuid,p_action text,p_expected_user uuid)
returns text language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); report public.workset_content_reports%rowtype; chat uuid; removed_body text;
begin
 if caller is null or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_action is null or p_action not in ('dismissed','removed') then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select * into report from public.workset_content_reports where id=p_report for update;
 if not found then raise exception 'Report unavailable' using errcode='22023'; end if;
 if report.status<>'pending' then
  if report.status=p_action then return report.status; end if;
  raise exception 'Report already resolved' using errcode='22023';
 end if;
 if p_action='removed' then
  if report.content_kind='message' then
   delete from public.workset_chat_messages where id=report.content_id and sender_user_id=report.reported_user_id
   returning chat_id,body into chat,removed_body;
   -- Remove stale previews of this specific message without touching other chats.
   if chat is not null then
    delete from public.workset_notifications where kind='message' and related_id=chat
     and actor_user_id=report.reported_user_id and body=left(removed_body,140);
   end if;
  else
   -- Only the shared post, never the underlying completed workout.
   delete from public.community_activity where id=report.content_id and user_id=report.reported_user_id;
  end if;
 end if;
 update public.workset_content_reports set status=p_action,resolved_at=now(),resolved_by=caller where id=p_report;
 return p_action;
end
$$;
revoke all on function workset_moderation_private.resolve_report(uuid,text,uuid) from public,anon,authenticated;
grant execute on function workset_moderation_private.resolve_report(uuid,text,uuid) to authenticated;
create function public.workset_resolve_content_report(p_report uuid,p_action text,p_expected_user uuid)
returns text language sql security invoker set search_path='' as $$
 select workset_moderation_private.resolve_report(p_report,p_action,p_expected_user)
$$;
revoke all on function public.workset_resolve_content_report(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.workset_resolve_content_report(uuid,text,uuid) to authenticated;


-- Candidate blocking enforcement for existing and legacy social write paths.
-- Apply together with discovery integration and test actual production schema before deployment.

create schema if not exists workset_block_private;
revoke all on schema workset_block_private from public,anon,authenticated;
grant usage on schema workset_block_private to authenticated;
create table public.workset_user_blocks(
 blocker_user_id uuid not null references auth.users(id) on delete cascade,
 blocked_user_id uuid not null references auth.users(id) on delete cascade,
 blocked_display_name text not null default 'WorkSet member' check(char_length(blocked_display_name) between 1 and 80),
 created_at timestamptz not null default now(),
 primary key(blocker_user_id,blocked_user_id),
 check(blocker_user_id<>blocked_user_id)
);
alter table public.workset_user_blocks enable row level security;
revoke all on public.workset_user_blocks from public,anon,authenticated;
grant select on public.workset_user_blocks to authenticated;
create policy blocks_owner_read on public.workset_user_blocks for select to authenticated using(blocker_user_id=(select auth.uid()));
create index workset_blocks_reverse on public.workset_user_blocks(blocked_user_id,blocker_user_id);
create function workset_block_private.pair_blocked(a uuid,b uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.workset_user_blocks x where (x.blocker_user_id=a and x.blocked_user_id=b) or (x.blocker_user_id=b and x.blocked_user_id=a))
$$;
revoke all on function workset_block_private.pair_blocked(uuid,uuid) from public,anon,authenticated;
create function workset_block_private.blocked_peer(p_peer uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and workset_block_private.pair_blocked(auth.uid(),p_peer)
$$;
revoke all on function workset_block_private.blocked_peer(uuid) from public,anon,authenticated;
grant execute on function workset_block_private.blocked_peer(uuid) to authenticated;
-- Serialize pair mutations using the same lock order in all contact guards.
create function workset_block_private.lock_pair(a uuid,b uuid)
returns void language sql volatile security invoker set search_path='' as $$
 select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-block:'||least(a,b)::text||':'||greatest(a,b)::text,0))
$$;
revoke all on function workset_block_private.lock_pair(uuid,uuid) from public,anon,authenticated;
create function workset_block_private.set_block(p_peer uuid,p_block boolean,p_expected_user uuid,p_label text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or caller is distinct from p_expected_user or p_peer is null or p_peer=caller or p_block is null
 or not exists(select 1 from auth.users u where u.id=p_peer) then raise exception 'Member unavailable' using errcode='42501'; end if;
 perform workset_block_private.lock_pair(caller,p_peer);
 if p_block then
  insert into public.workset_user_blocks(blocker_user_id,blocked_user_id,blocked_display_name)
  values(caller,p_peer,case when nullif(btrim(p_label),'') is not null and strpos(p_label,'@')=0 then left(btrim(p_label),80) else 'WorkSet member' end) on conflict do nothing;
 else
  delete from public.workset_user_blocks where blocker_user_id=caller and blocked_user_id=p_peer;
 end if;
 return p_block;
end
$$;
revoke all on function workset_block_private.set_block(uuid,boolean,uuid,text) from public,anon,authenticated;
grant execute on function workset_block_private.set_block(uuid,boolean,uuid,text) to authenticated;
create function public.workset_set_user_block(p_peer uuid,p_block boolean,p_expected_user uuid,p_label text default null)
returns boolean language sql security invoker set search_path='' as $$
 select workset_block_private.set_block(p_peer,p_block,p_expected_user,p_label)
$$;
revoke all on function public.workset_set_user_block(uuid,boolean,uuid,text) from public,anon,authenticated;
grant execute on function public.workset_set_user_block(uuid,boolean,uuid,text) to authenticated;

-- Definer RPCs bypass RLS; enforce contact prohibitions at write boundaries.
create function workset_block_private.guard_contact()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid; b uuid;
begin
 if new.status not in ('pending','accepted') then return new; end if;
 if tg_table_name='workset_friendships' then a:=new.requester_user_id;b:=new.addressee_user_id;
 elsif tg_table_name='program_group_invites' then a:=new.inviter_user_id;b:=new.recipient_user_id;
 else a:=new.sender_user_id;b:=new.recipient_user_id; end if;
 perform workset_block_private.lock_pair(a,b);
 if workset_block_private.pair_blocked(a,b) then raise exception 'Member unavailable' using errcode='42501'; end if;
 return new;
end
$$;
revoke all on function workset_block_private.guard_contact() from public,anon,authenticated;
create trigger workset_block_friend_guard before insert or update on public.workset_friendships for each row execute function workset_block_private.guard_contact();
create trigger workset_block_group_invite_guard before insert or update on public.program_group_invites for each row execute function workset_block_private.guard_contact();
create trigger workset_block_live_invite_guard before insert or update on public.together_invites for each row execute function workset_block_private.guard_contact();

-- Direct chat creation/upsert and message writes must respect a block, even
-- when callers use the old RPCs. Shared groups keep their existing members;
-- messages from blocked peers are hidden by restrictive read policies.
create function workset_block_private.guard_direct_chat()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid;b uuid;
begin
 if new.kind='direct' then
  a:=split_part(new.direct_pair,':',1)::uuid;b:=split_part(new.direct_pair,':',2)::uuid;
  perform workset_block_private.lock_pair(a,b);
  if workset_block_private.pair_blocked(a,b) then raise exception 'Member unavailable' using errcode='42501'; end if;
 end if;
 return new;
end
$$;
revoke all on function workset_block_private.guard_direct_chat() from public,anon,authenticated;
create trigger workset_block_direct_chat_guard before insert or update on public.workset_chats for each row execute function workset_block_private.guard_direct_chat();

create function workset_block_private.guard_chat_member()
returns trigger language plpgsql security definer set search_path='' as $$
declare creator uuid; kind_value text;
begin
 select c.created_by,c.kind into creator,kind_value from public.workset_chats c where c.id=new.chat_id;
 if kind_value in ('direct','group') and creator<>new.user_id then
  perform workset_block_private.lock_pair(creator,new.user_id);
  if workset_block_private.pair_blocked(creator,new.user_id) then raise exception 'Member unavailable' using errcode='42501'; end if;
 end if;
 return new;
end
$$;
revoke all on function workset_block_private.guard_chat_member() from public,anon,authenticated;
create trigger workset_block_chat_member_guard before insert on public.workset_chat_members for each row execute function workset_block_private.guard_chat_member();

create function workset_block_private.guard_message()
returns trigger language plpgsql security definer set search_path='' as $$
declare peer uuid;chat_kind text;
begin
 select kind into chat_kind from public.workset_chats where id=new.chat_id;
 if chat_kind='direct' then
  for peer in select user_id from public.workset_chat_members where chat_id=new.chat_id and user_id<>new.sender_user_id order by user_id loop
   perform workset_block_private.lock_pair(new.sender_user_id,peer);
   if workset_block_private.pair_blocked(new.sender_user_id,peer) then raise exception 'Member unavailable' using errcode='42501'; end if;
  end loop;
 end if;
 return new;
end
$$;
revoke all on function workset_block_private.guard_message() from public,anon,authenticated;
create trigger workset_block_message_guard before insert on public.workset_chat_messages for each row execute function workset_block_private.guard_message();
create function workset_block_private.suppress_notification()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.actor_user_id is not null then
  perform workset_block_private.lock_pair(new.actor_user_id,new.recipient_user_id);
  if workset_block_private.pair_blocked(new.actor_user_id,new.recipient_user_id) then return null; end if;
 end if;
 return new;
end
$$;
revoke all on function workset_block_private.suppress_notification() from public,anon,authenticated;
create trigger workset_block_notification_guard before insert or update on public.workset_notifications for each row execute function workset_block_private.suppress_notification();

create function workset_block_private.direct_chat_visible(p_chat uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
 and exists(select 1 from public.workset_chat_members cm where cm.chat_id=p_chat and cm.user_id=auth.uid())
 and not exists(select 1 from public.workset_chats c join public.workset_chat_members cm on cm.chat_id=c.id
 where c.id=p_chat and c.kind='direct' and workset_block_private.pair_blocked(auth.uid(),cm.user_id))
$$;
revoke all on function workset_block_private.direct_chat_visible(uuid) from public,anon,authenticated;
grant execute on function workset_block_private.direct_chat_visible(uuid) to authenticated;
-- Restrictive policies AND existing membership/owner policies, never broaden them.
create policy blocked_friend_visibility on public.workset_friendships as restrictive for select to authenticated using(not workset_block_private.blocked_peer(requester_user_id) and not workset_block_private.blocked_peer(addressee_user_id));
create policy blocked_group_invite_visibility on public.program_group_invites as restrictive for select to authenticated using(not workset_block_private.blocked_peer(inviter_user_id) and not workset_block_private.blocked_peer(recipient_user_id));
create policy blocked_live_invite_visibility on public.together_invites as restrictive for select to authenticated using(not workset_block_private.blocked_peer(sender_user_id) and not workset_block_private.blocked_peer(recipient_user_id));
create policy blocked_chat_visibility on public.workset_chats as restrictive for select to authenticated using(workset_block_private.direct_chat_visible(id));
create policy blocked_member_visibility on public.workset_chat_members as restrictive for select to authenticated using(workset_block_private.direct_chat_visible(chat_id));
create policy blocked_message_visibility on public.workset_chat_messages as restrictive for select to authenticated using(workset_block_private.direct_chat_visible(chat_id) and not workset_block_private.blocked_peer(sender_user_id));
create policy blocked_notification_visibility on public.workset_notifications as restrictive for select to authenticated using(not workset_block_private.blocked_peer(actor_user_id));
create policy blocked_community_visibility on public.community_activity as restrictive for select to authenticated using(not workset_block_private.blocked_peer(user_id));

-- Preserve the legacy email invitation API, including its early-return path.
create or replace function public.request_workset_friend_by_email(target_email text)
returns table(friendship_id uuid, friendship_status text, friend_user_id uuid, friend_display_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  target_user uuid;
  target_name text;
  caller_name text;
  existing public.workset_friendships%rowtype;
  created_id uuid;
begin
  if caller is null then raise exception 'Authentication required'; end if;

  select u.id, coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into target_user,target_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where lower(u.email)=lower(trim(target_email))
  limit 1;

  if target_user is null then raise exception 'No Workset account found for that email'; end if;
  if target_user=caller then raise exception 'You cannot add yourself as a friend'; end if;
  -- A pre-existing accepted friendship must not bypass a block on the read/return path.
  perform workset_block_private.lock_pair(caller,target_user);
  if workset_block_private.pair_blocked(caller,target_user) then raise exception 'No Workset account found for that email' using errcode='42501'; end if;

  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1))
    into caller_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where u.id=caller;

  select * into existing
  from public.workset_friendships f
  where (f.requester_user_id=caller and f.addressee_user_id=target_user)
     or (f.requester_user_id=target_user and f.addressee_user_id=caller)
  limit 1;

  if existing.id is not null then
    if existing.status='accepted' then
      return query select existing.id,'accepted'::text,target_user,target_name;
      return;
    end if;

    if existing.status='pending' and existing.requester_user_id=target_user and existing.addressee_user_id=caller then
      update public.workset_friendships
      set status='accepted',responded_at=now()
      where id=existing.id;
      return query select existing.id,'accepted'::text,target_user,target_name;
      return;
    end if;

    update public.workset_friendships
    set requester_user_id=caller,
        addressee_user_id=target_user,
        requester_display_name=coalesce(caller_name,'Workset user'),
        addressee_display_name=coalesce(target_name,'Workset user'),
        status='pending',
        created_at=now(),
        responded_at=null
    where id=existing.id;
    return query select existing.id,'pending'::text,target_user,target_name;
    return;
  end if;

  insert into public.workset_friendships(
    requester_user_id,addressee_user_id,requester_display_name,addressee_display_name
  )
  values(caller,target_user,coalesce(caller_name,'Workset user'),coalesce(target_name,'Workset user'))
  returning id into created_id;

  return query select created_id,'pending'::text,target_user,target_name;
end;
$$;

revoke all on function public.request_workset_friend_by_email(text) from public,anon,authenticated;
grant execute on function public.request_workset_friend_by_email(text) to authenticated;

-- STAGING CANDIDATE. Narrow text filtering and report-scoped social restrictions.
-- Install after reporting and blocking schemas. No client access to rule table.

create table workset_moderation_private.text_rules(
 phrase text primary key check(char_length(phrase) between 3 and 100),
 check(phrase=lower(btrim(phrase)))
);
revoke all on workset_moderation_private.text_rules from public,anon,authenticated;
-- Initial exact high-risk phrases; moderators must review rules and false positives.
insert into workset_moderation_private.text_rules values
 ('kill yourself'),('go kill yourself'),('i will kill you'),('i will rape you');
create table workset_moderation_private.social_restrictions(
 user_id uuid primary key references auth.users(id) on delete cascade,
 report_id uuid references public.workset_content_reports(id) on delete set null,
 expires_at timestamptz not null,
 imposed_by uuid references auth.users(id) on delete set null
);
revoke all on workset_moderation_private.social_restrictions from public,anon,authenticated;
create function workset_moderation_private.restrict_reported_member(p_report uuid,p_days integer,p_expected_user uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid; until_time timestamptz;
begin
 if caller is null or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_days is null or p_days not in (0,1,7,30) then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select reported_user_id into subject from public.workset_content_reports where id=p_report and status='removed' for update;
 if not found or subject=caller then raise exception 'Resolved removal report required' using errcode='22023';end if;
 if p_days=0 then
  delete from workset_moderation_private.social_restrictions where user_id=subject;
  return now();
 end if;
 until_time:=now()+make_interval(days=>p_days);
 insert into workset_moderation_private.social_restrictions values(subject,p_report,until_time,caller)
 on conflict(user_id) do update set expires_at=greatest(workset_moderation_private.social_restrictions.expires_at,excluded.expires_at),report_id=excluded.report_id,imposed_by=excluded.imposed_by
 returning expires_at into until_time;
 return until_time;
end
$$;
revoke all on function workset_moderation_private.restrict_reported_member(uuid,integer,uuid) from public,anon,authenticated;
grant execute on function workset_moderation_private.restrict_reported_member(uuid,integer,uuid) to authenticated;
create function public.workset_restrict_reported_member(p_report uuid,p_days integer,p_expected_user uuid)
returns timestamptz language sql security invoker set search_path='' as $$
 select workset_moderation_private.restrict_reported_member(p_report,p_days,p_expected_user)
$$;
revoke all on function public.workset_restrict_reported_member(uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.workset_restrict_reported_member(uuid,integer,uuid) to authenticated;
create function workset_moderation_private.guard_social_content()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid; body_text text;
begin
 if tg_table_name='workset_chat_messages' then actor:=new.sender_user_id;body_text:=new.body;
 else actor:=new.user_id;body_text:=new.title;end if;
 if exists(select 1 from workset_moderation_private.social_restrictions where user_id=actor and expires_at>now()) then
  raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
 end if;
 if exists(select 1 from workset_moderation_private.text_rules r
  where strpos(lower(regexp_replace(coalesce(body_text,''),'[[:space:]]+',' ','g')),r.phrase)>0) then
  raise exception 'This content cannot be shared. Please revise it.' using errcode='22023';
 end if;
 return new;
end
$$;
revoke all on function workset_moderation_private.guard_social_content() from public,anon,authenticated;
create trigger workset_moderation_message_guard before insert or update of body on public.workset_chat_messages for each row execute function workset_moderation_private.guard_social_content();
create trigger workset_moderation_post_guard before insert or update of title on public.community_activity for each row execute function workset_moderation_private.guard_social_content();

-- Candidate: install after all three community schemas and the canonical account access gate.

create or replace function workset_moderation_private.report_content(p_kind text,p_target uuid,p_reason text,p_expected_user uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid; snapshot text; receipt uuid;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or p_target is null
 or p_kind is null or p_kind not in ('message','community_post')
 or p_reason is null or p_reason not in ('harassment','spam','inappropriate','other') then
  raise exception 'Invalid report' using errcode='42501';
 end if;
 -- Serialize reports from each account for retry and daily-limit safety.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-report:'||caller::text,0));
 select r.id into receipt from public.workset_content_reports r
 where r.reporter_user_id=caller and r.content_kind=p_kind and r.content_id=p_target;
 if found then return receipt; end if;
 if p_kind='message' then
  select m.sender_user_id,left(m.body,2000) into subject,snapshot
  from public.workset_chat_messages m
  where m.id=p_target and not workset_block_private.pair_blocked(caller,m.sender_user_id)
  and workset_block_private.direct_chat_visible(m.chat_id) and exists(select 1 from public.workset_chat_members cm
    where cm.chat_id=m.chat_id and cm.user_id=caller);
 else
  select a.user_id,left(coalesce(a.title,''),2000) into subject,snapshot
  from public.community_activity a join public.profiles p on p.id=a.user_id and p.community_opt_in is true
  where a.id=p_target and not workset_block_private.pair_blocked(caller,a.user_id);
 end if;
 if subject is null or subject=caller then raise exception 'Content unavailable for reporting' using errcode='42501'; end if;
 if (select count(*) from public.workset_content_reports r where r.reporter_user_id=caller and r.created_at>=now()-interval '24 hours')>=20 then
  raise exception 'Report limit reached. Contact support for urgent additional reports.' using errcode='22023';
 end if;
 insert into public.workset_content_reports(reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence)
 values(caller,subject,p_kind,p_target,p_reason,coalesce(snapshot,'')) returning id into receipt;
 return receipt;
end
$$;
create or replace function workset_moderation_private.resolve_report(p_report uuid,p_action text,p_expected_user uuid)
returns text language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); report public.workset_content_reports%rowtype; chat uuid; removed_body text;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_action is null or p_action not in ('dismissed','removed') then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select * into report from public.workset_content_reports where id=p_report for update;
 if not found then raise exception 'Report unavailable' using errcode='22023'; end if;
 if report.status<>'pending' then
  if report.status=p_action then return report.status; end if;
  raise exception 'Report already resolved' using errcode='22023';
 end if;
 if p_action='removed' then
  if report.content_kind='message' then
   delete from public.workset_chat_messages where id=report.content_id and sender_user_id=report.reported_user_id
   returning chat_id,body into chat,removed_body;
   -- Remove stale previews of this specific message without touching other chats.
   if chat is not null then
    delete from public.workset_notifications where kind='message' and related_id=chat
     and actor_user_id=report.reported_user_id and body=left(removed_body,140);
   end if;
  else
   -- Only the shared post, never the underlying completed workout.
   delete from public.community_activity where id=report.content_id and user_id=report.reported_user_id;
  end if;
 end if;
 update public.workset_content_reports set status=p_action,resolved_at=now(),resolved_by=caller where id=p_report;
 return p_action;
end
$$;
create or replace function workset_moderation_private.restrict_reported_member(p_report uuid,p_days integer,p_expected_user uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid; until_time timestamptz;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_days is null or p_days not in (0,1,7,30) then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select reported_user_id into subject from public.workset_content_reports where id=p_report and status='removed' for update;
 if not found or subject=caller then raise exception 'Resolved removal report required' using errcode='22023';end if;
 if p_days=0 then
  delete from workset_moderation_private.social_restrictions where user_id=subject;
  return now();
 end if;
 until_time:=now()+make_interval(days=>p_days);
 insert into workset_moderation_private.social_restrictions values(subject,p_report,until_time,caller)
 on conflict(user_id) do update set expires_at=greatest(workset_moderation_private.social_restrictions.expires_at,excluded.expires_at),report_id=excluded.report_id,imposed_by=excluded.imposed_by
 returning expires_at into until_time;
 return until_time;
end
$$;
create or replace function workset_block_private.set_block(p_peer uuid,p_block boolean,p_expected_user uuid,p_label text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or p_peer is null or p_peer=caller or p_block is null
 or not exists(select 1 from auth.users u where u.id=p_peer) then raise exception 'Member unavailable' using errcode='42501'; end if;
 perform workset_block_private.lock_pair(caller,p_peer);
 if p_block then
  insert into public.workset_user_blocks(blocker_user_id,blocked_user_id,blocked_display_name)
  values(caller,p_peer,case when nullif(btrim(p_label),'') is not null and strpos(p_label,'@')=0 then left(btrim(p_label),80) else 'WorkSet member' end) on conflict do nothing;
 else
  delete from public.workset_user_blocks where blocker_user_id=caller and blocked_user_id=p_peer;
 end if;
 return p_block;
end
$$;
-- New tables were created after the account lifecycle's original RLS sweep.
create policy workset_active_account_gate on public.workset_content_reports as restrictive for all to authenticated using((select workset_deletion_gate.current_account_active())) with check((select workset_deletion_gate.current_account_active()));
create policy workset_active_account_gate on public.workset_user_blocks as restrictive for all to authenticated using((select workset_deletion_gate.current_account_active())) with check((select workset_deletion_gate.current_account_active()));
alter table workset_moderation_private.text_rules enable row level security;
alter table workset_moderation_private.social_restrictions enable row level security;
-- Existing permissive public feed SELECT policy does not enforce opt-in.
-- An active owner can still manage their own posts; moderators use report-scoped evidence.
-- Profiles are owner-only. Evaluate the post's visibility without exposing profile rows.
-- Apply the same active-session and block restrictions even to direct helper calls.
create function workset_moderation_private.community_post_visible(p_post uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select workset_deletion_gate.current_account_active() and exists(
  select 1 from public.community_activity a
  left join public.profiles p on p.id=a.user_id
  where a.id=p_post
    and (a.user_id=auth.uid() or p.community_opt_in is true)
    and not workset_block_private.pair_blocked(auth.uid(),a.user_id)
 )
$$;
revoke all on function workset_moderation_private.community_post_visible(uuid) from public,anon,authenticated;
grant execute on function workset_moderation_private.community_post_visible(uuid) to authenticated;
create policy workset_community_opt_in_visibility on public.community_activity as restrictive for select to authenticated
using(workset_moderation_private.community_post_visible(id));

-- Staging migration 20261217200036 community_erasure_compatibility / MD5 9a62573b8ef9947d3cf44bede2afaede
-- Preserve the canonical leased account-erasure path while enforcing blocks.
-- Retired direct chats retain surviving history, but cannot accept new contact.

create or replace function workset_block_private.guard_direct_chat()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid;b uuid; departing boolean:=false;
begin
 if new.kind<>'direct' then return new; end if;
 if tg_op='UPDATE' and old.kind='direct' and old.id=new.id then
  if old.direct_pair='deleted:'||old.id::text then
   raise exception 'Conversation retired' using errcode='42501';
  end if;
  if current_setting('role',true)='service_role'
    and old.direct_pair ~ '^[0-9a-fA-F-]{36}:[0-9a-fA-F-]{36}$'
    and (to_jsonb(new)-array['created_by','direct_pair','updated_at'])=(to_jsonb(old)-array['created_by','direct_pair','updated_at']) then
   a:=split_part(old.direct_pair,':',1)::uuid;b:=split_part(old.direct_pair,':',2)::uuid;
   -- The canonical worker already checks its account and lease. The trigger
   -- additionally requires a live purging participant and exact preservation.
   select exists(select 1 from workset_deletion_private.requests r
    where r.account_id in (a,b) and r.status='purging' and r.lease_token is not null
    and r.lease_until>clock_timestamp()) into departing;
   if departing and new.direct_pair='deleted:'||old.id::text and new.created_by=old.created_by then
    return new;
   end if;
   if new.direct_pair=old.direct_pair and new.created_by<>old.created_by
     and exists(select 1 from workset_deletion_private.requests r where r.account_id=old.created_by
       and r.status='purging' and r.lease_token is not null and r.lease_until>clock_timestamp())
     and exists(select 1 from public.workset_chat_members m where m.chat_id=old.id and m.user_id=new.created_by)
     and new.created_by in (a,b) then
    return new;
   end if;
  end if;
 end if;
 if new.direct_pair is null or new.direct_pair !~ '^[0-9a-fA-F-]{36}:[0-9a-fA-F-]{36}$' then
  raise exception 'Invalid direct conversation' using errcode='42501';
 end if;
 a:=split_part(new.direct_pair,':',1)::uuid;b:=split_part(new.direct_pair,':',2)::uuid;
 perform workset_block_private.lock_pair(a,b);
 if workset_block_private.pair_blocked(a,b) then raise exception 'Member unavailable' using errcode='42501';end if;
 return new;
end $$;
revoke all on function workset_block_private.guard_direct_chat() from public,anon,authenticated;
create function workset_block_private.guard_retired_chat_contact()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.workset_chats c where c.id=new.chat_id
  and c.kind='direct' and c.direct_pair='deleted:'||c.id::text) then
  raise exception 'Conversation retired' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function workset_block_private.guard_retired_chat_contact() from public,anon,authenticated;
create trigger workset_retired_message_guard before insert on public.workset_chat_messages
 for each row execute function workset_block_private.guard_retired_chat_contact();
create trigger workset_retired_member_guard before insert on public.workset_chat_members
 for each row execute function workset_block_private.guard_retired_chat_contact();

-- Staging migration 20261217205820 community_content_filter_hardening / MD5 d59609201c37f2b0364210e49897ada4
-- Content filtering: keep a narrow high-risk phrase list; match word boundaries
-- and normalize case, punctuation and whitespace. Do not inspect private workout data.

create function workset_moderation_private.assert_shareable_text(p_text text)
returns void language plpgsql security definer set search_path='' as $$
declare normalized text;
begin
 normalized:=' '||btrim(regexp_replace(lower(normalize(coalesce(p_text,''),NFKC)),'[^[:alnum:]]+',' ','g'))||' ';
 if exists(select 1 from workset_moderation_private.text_rules r where strpos(normalized,' '||r.phrase||' ')>0) then
  raise exception 'This content cannot be shared. Please revise it.' using errcode='22023';
 end if;
end $$;
revoke all on function workset_moderation_private.assert_shareable_text(text) from public,anon,authenticated;
create or replace function workset_moderation_private.guard_social_content()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid; field text; value jsonb; incoming jsonb:=to_jsonb(new); previous jsonb;
begin
 if tg_op='UPDATE' then previous:=to_jsonb(old); end if;
 if tg_table_name='workset_chat_messages' then
  actor:=new.sender_user_id;
  if tg_op='UPDATE' and new.body is not distinct from old.body then return new;end if;
  perform workset_moderation_private.assert_shareable_text(new.body);
 elsif tg_table_name='community_activity' then
  actor:=new.user_id;
  if tg_op='UPDATE' and (incoming->'title',incoming->'display_name',incoming->'summary') is not distinct from (previous->'title',previous->'display_name',previous->'summary') then return new;end if;
  foreach field in array array['title','display_name'] loop
   if tg_op='INSERT' or incoming->field is distinct from previous->field then
    perform workset_moderation_private.assert_shareable_text(incoming->>field);
   end if;
  end loop;
  if tg_op='INSERT' or incoming->'summary' is distinct from previous->'summary' then
   -- Scan string values individually, never JSON keys or numbers.
   for value in select jsonb_path_query(incoming->'summary','$.** ? (@.type() == "string")') loop
    perform workset_moderation_private.assert_shareable_text(value #>> '{}');
   end loop;
  end if;
 else
  raise exception 'Unexpected social filter surface' using errcode='22023';
 end if;
 if exists(select 1 from workset_moderation_private.social_restrictions where user_id=actor and expires_at>now()) then
  raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function workset_moderation_private.guard_social_content() from public,anon,authenticated;
drop trigger workset_moderation_post_guard on public.community_activity;
create trigger workset_moderation_post_guard before insert or update of title,display_name,summary on public.community_activity
 for each row execute function workset_moderation_private.guard_social_content();
-- Public-facing names/titles are checked only when created or changed. Ownership
-- transfers and other non-content updates remain unaffected.
create function workset_moderation_private.guard_social_labels()
returns trigger language plpgsql security definer set search_path='' as $$
declare field text; incoming jsonb:=to_jsonb(new); previous jsonb;
begin
 if tg_op='UPDATE' then previous:=to_jsonb(old);end if;
 foreach field in array tg_argv loop
  if tg_op='INSERT' or incoming->field is distinct from previous->field then
   perform workset_moderation_private.assert_shareable_text(incoming->>field);
  end if;
 end loop;
 return new;
end $$;
revoke all on function workset_moderation_private.guard_social_labels() from public,anon,authenticated;
create trigger workset_moderation_group_labels before insert or update of name,program_name on public.program_groups
 for each row execute function workset_moderation_private.guard_social_labels('name','program_name');
create trigger workset_moderation_group_post_labels before insert or update of title on public.program_group_posts
 for each row execute function workset_moderation_private.guard_social_labels('title');
create trigger workset_moderation_chat_labels before insert or update of title on public.workset_chats
 for each row execute function workset_moderation_private.guard_social_labels('title');
create trigger workset_moderation_community_name before insert or update of community_display_name on public.profiles
 for each row execute function workset_moderation_private.guard_social_labels('community_display_name');
do $postflight$
begin
 if (select count(*) from pg_class c where c.oid in
 (to_regclass('public.workset_content_reports'),to_regclass('public.workset_user_blocks'),
 to_regclass('workset_moderation_private.text_rules'),to_regclass('workset_moderation_private.social_restrictions'))
 and c.relrowsecurity)<>4 then raise exception 'Expected four RLS-protected tables'; end if;
 if (select count(*) from pg_policy p where p.polrelid in
 (to_regclass('public.workset_content_reports'),to_regclass('public.workset_user_blocks'))
 and p.polname='workset_active_account_gate' and not p.polpermissive)<>2 then
  raise exception 'Missing community account access policy'; end if;
end
$postflight$;

-- Release candidate: require an authenticated, active account for Edge APIs.
-- Install after the canonical session-aware account-access gate, before
-- updating the nutrition and invitation Edge Functions. Read-only RPC.

create function public.workset_edge_account_active()
returns boolean language sql stable security invoker set search_path=''
as $$
 select auth.uid() is not null and workset_deletion_gate.current_account_active();
$$;
revoke all on function public.workset_edge_account_active() from public,anon,authenticated,service_role;
grant execute on function public.workset_edge_account_active() to authenticated;

-- Fail closed if deletion execution capability was inadvertently installed.
do $phase2$
begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('workset_deletion_request','workset_deletion_claim','workset_deletion_worker','workset_deletion_request_for_session','workset_authorize_final_erasure','workset_complete_deletion_and_notice'))
 then raise exception 'Unexpected deletion execution capability'; end if;
 if has_table_privilege('service_role','workset_deletion_private.requests','INSERT')
 or has_table_privilege('service_role','workset_deletion_private.requests','UPDATE')
 or has_table_privilege('service_role','workset_deletion_private.requests','DELETE')
 then raise exception 'Lifecycle table must remain inactive'; end if;
 if exists(select 1 from workset_deletion_private.requests) then raise exception 'Unexpected pending lifecycle state';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where c.relkind in ('r','p') and (n.nspname='public' or (n.nspname='storage' and c.relname='objects'))
 and (not c.relrowsecurity or not exists(select 1 from pg_policy p where p.polrelid=c.oid and p.polname='workset_active_account_gate' and not p.polpermissive)))
 then raise exception 'Account gate missing after combined transaction';end if;
end
$phase2$;
commit;
