-- Phase 3A: dormant account-deletion storage prerequisites.
-- Candidate only, requires isolated validation and owner approval before production.
-- No request/worker functions, Auth triggers, email, scheduler or deletion execution.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
begin
 if to_regclass('workset_deletion_private.requests') is null then raise exception 'Phase 2 missing';end if;
 if exists(select 1 from workset_deletion_private.requests) then raise exception 'Lifecycle must be empty';end if;
 if has_table_privilege('service_role','workset_deletion_private.requests','INSERT,UPDATE,DELETE') then raise exception 'Lifecycle unexpectedly writable';end if;
end
$preflight$;

-- 20261209150904 account_deletion_notice_outbox | source MD5 99154eeea8b883ba3ff2bea5b7fbd952 =====
-- STAGING ONLY. Apply after lifecycle + erasure preparation.
-- Private receipt persists across Auth deletion; no email sent here.

create table workset_deletion_private.completion_notices (
 account_id uuid primary key references workset_deletion_private.requests(account_id),
 notice_id uuid not null unique default gen_random_uuid(),
 recipient_email text,
 state text not null default 'awaiting_erasure' check(state in ('awaiting_erasure','pending','sent','undelivered','not_applicable')),
 ready_at timestamptz,
 first_attempt_at timestamptz,
 next_attempt_at timestamptz,
 lease_token uuid,
 lease_until timestamptz,
 finished_at timestamptz,
 check((lease_token is null)=(lease_until is null)),
 check(lease_token is null or state='pending'),
 check(state not in ('sent','undelivered','not_applicable') or recipient_email is null),
 check(state<>'pending' or (recipient_email is not null and ready_at is not null and next_attempt_at is not null))
);
alter table workset_deletion_private.completion_notices enable row level security;
revoke all on table workset_deletion_private.completion_notices from public,anon,authenticated;
-- Only tightly scoped service-only functions can read or update addresses.
revoke all on table workset_deletion_private.completion_notices from service_role;

-- 20261209150907 account_deletion_auth_gate | source MD5 c3e097caf29f5f4cf3923ddf07623bfb =====
-- STAGING ONLY. Service-only session binding and persistent password-attempt
-- throttling. Install after lifecycle. Never grant these RPCs to app users.

create table workset_deletion_private.reauth_attempts (
 account_id uuid primary key references auth.users(id) on delete cascade,
 window_started_at timestamptz not null,
 attempts integer not null check(attempts between 1 and 5)
);
alter table workset_deletion_private.reauth_attempts enable row level security;
revoke all on workset_deletion_private.reauth_attempts from public,anon,authenticated,service_role;

-- 20261217131753 canonical_final_erasure_authorization | source MD5 f2cd3b6e99e5b4900b25b6a12fbbfbe1 =====
-- Canonical recoverable lifecycle (#106) final authorization candidate.
-- Install only after the worker supports the authorization RPC and staging
-- cleanup is adapted. Do not stack the alternate account_deletion_claims gate.

create table workset_deletion_private.final_erasure_authorizations(
 account_id uuid primary key references workset_deletion_private.requests(account_id),
 lease_token uuid not null, expires_at timestamptz not null
);
alter table workset_deletion_private.final_erasure_authorizations enable row level security;
revoke all on workset_deletion_private.final_erasure_authorizations from public,anon,authenticated,service_role;

-- 20261217132618 device_erasure_receipts | source MD5 1e325394a7124e1c8a95381da7b793b6 =====
-- Staging candidate: a random device capability can prove completed deletion
-- after Auth credentials have been revoked. It reveals no account identifier,
-- email, pending status or recovery deadline. Store only a SHA-256 digest.

create table workset_deletion_private.device_erasure_receipts(
 digest bytea primary key,
 account_id uuid not null,
 registered_at timestamptz not null default clock_timestamp()
);
create index device_erasure_receipts_account on workset_deletion_private.device_erasure_receipts(account_id);
alter table workset_deletion_private.device_erasure_receipts enable row level security;
revoke all on workset_deletion_private.device_erasure_receipts from public,anon,authenticated,service_role;

do $postflight$
declare t record; role_name text;
begin
 for t in select c.oid,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='workset_deletion_private' and c.relkind='r'
 loop
 if not t.relrowsecurity then raise exception 'RLS missing on %',t.relname;end if;
 foreach role_name in array array['anon','authenticated','service_role'] loop
 if has_table_privilege(role_name,t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
 raise exception 'Unexpected access to % for %',t.relname,role_name;end if;
 end loop;
 end loop;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='workset_deletion_private' and c.relkind='r' and c.relname in ('requests','completion_notices','reauth_attempts','final_erasure_authorizations','device_erasure_receipts'))<>5 then raise exception 'Expected five private lifecycle tables';end if;
end
$postflight$;
commit;
