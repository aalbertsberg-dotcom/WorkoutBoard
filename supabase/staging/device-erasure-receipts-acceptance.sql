-- Staging only; rolls back fixture and candidate DDL.
begin;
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
create function public.workset_register_device_erasure_receipt(p_digest text,p_expected_user uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); d bytea;
begin
 if actor is null or actor is distinct from p_expected_user or not workset_deletion_gate.current_account_active() or p_digest is null or p_digest !~ '^[a-f0-9]{64}$' then
  raise exception 'Active verified account required' using errcode='42501';
 end if;
 d:=decode(p_digest,'hex');
 perform pg_advisory_xact_lock(hashtextextended('device-erasure:'||actor::text,0));
 if exists(select 1 from workset_deletion_private.device_erasure_receipts where digest=d and account_id=actor) then return true;end if;
 if (select count(*) from workset_deletion_private.device_erasure_receipts where account_id=actor)>=32 then return false;end if;
 insert into workset_deletion_private.device_erasure_receipts(digest,account_id) values(d,actor) on conflict do nothing;
 return found;
end
$$;
revoke all on function public.workset_register_device_erasure_receipt(text,uuid) from public,anon,authenticated;
grant execute on function public.workset_register_device_erasure_receipt(text,uuid) to authenticated;
create function public.workset_check_device_erasure_receipt(p_secret text)
returns boolean language sql stable security definer set search_path='' as $$
 select case when p_secret ~ '^[a-f0-9]{64}$' then exists(
  select 1 from workset_deletion_private.device_erasure_receipts d
  join workset_deletion_private.requests r on r.account_id=d.account_id
  where d.digest=sha256(decode(p_secret,'hex')) and r.status='deleted'
    and r.completed_at>statement_timestamp()-interval '90 days'
 ) else false end
$$;
revoke all on function public.workset_check_device_erasure_receipt(text) from public,anon,authenticated;
grant execute on function public.workset_check_device_erasure_receipt(text) to anon,authenticated;
-- A service-only maintenance job can purge expired proof capabilities.
create function public.workset_prune_device_erasure_receipts()
returns bigint language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 delete from workset_deletion_private.device_erasure_receipts d using workset_deletion_private.requests r
 where d.account_id=r.account_id and r.status='deleted' and r.completed_at<=clock_timestamp()-interval '90 days';
 get diagnostics n=row_count;return n;
end
$$;
revoke all on function public.workset_prune_device_erasure_receipts() from public,anon,authenticated;
grant execute on function public.workset_prune_device_erasure_receipts() to service_role;

do $$begin if exists(select 1 from auth.users) then raise exception 'Staging fixture requires empty auth users';end if;end$$;
insert into auth.users(id,email,aud,role,raw_user_meta_data) values('f4000000-0000-4000-8000-000000000001','ws-stage-proof-a@example.invalid','authenticated','authenticated','{}'),('f4000000-0000-4000-8000-000000000002','ws-stage-proof-b@example.invalid','authenticated','authenticated','{}');
insert into auth.sessions(id,user_id,created_at,updated_at) values('f4000000-0000-4000-8000-000000000011','f4000000-0000-4000-8000-000000000001',now(),now());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f4000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"f4000000-0000-4000-8000-000000000011"}',true);
select set_config('request.jwt.claim.sub','f4000000-0000-4000-8000-000000000001',true);
do $$begin
 begin perform public.workset_register_device_erasure_receipt(repeat('cd',32),'f4000000-0000-4000-8000-000000000002');raise exception 'Account substitution accepted';exception when insufficient_privilege then null;end;
 if not public.workset_register_device_erasure_receipt(encode(sha256(decode(repeat('ab',32),'hex')),'hex'),auth.uid()) then raise exception 'Registration failed';end if;
 if public.workset_check_device_erasure_receipt(repeat('ab',32)) then raise exception 'Active account reported deleted';end if;
end$$;
reset role;
do $$declare a uuid:='f4000000-0000-4000-8000-000000000001';j jsonb;t uuid;begin
 perform public.workset_deletion_request(a,'schedule');
 if public.workset_check_device_erasure_receipt(repeat('ab',32)) then raise exception 'Scheduled account reported deleted';end if;
 perform public.workset_deletion_request(a,'delete_now');
 if public.workset_check_device_erasure_receipt(repeat('ab',32)) then raise exception 'Purging account reported deleted';end if;
 j:=public.workset_deletion_claim();t:=(j->>'leaseToken')::uuid;
 perform public.workset_capture_deletion_receipt(a,t);
 update auth.users set banned_until=now()+interval '1 day' where id=a;
 perform public.workset_prepare_shared_erasure(a,t);
 perform public.workset_scrub_erasure_actor_refs(a,t);
 perform public.workset_authorize_final_erasure(a,t);
 delete from auth.users where id=a;
 if public.workset_check_device_erasure_receipt(repeat('ab',32)) then raise exception 'Unconfirmed completion reported deleted';end if;
 perform public.workset_complete_deletion_and_notice(a,t);
end$$;
set local role anon;
do $$begin
 if not public.workset_check_device_erasure_receipt(repeat('ab',32)) or public.workset_check_device_erasure_receipt(repeat('cd',32)) or public.workset_check_device_erasure_receipt('invalid') then raise exception 'Receipt verification failed';end if;
end$$;
rollback;
select 'PASS: device proof only after verified completion; anonymous capability isolated; rollback' as result;
