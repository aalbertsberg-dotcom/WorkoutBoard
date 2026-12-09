-- STAGING ONLY. Apply after lifecycle + erasure preparation.
-- Private receipt persists across Auth deletion; no email sent here.
begin;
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

create function public.workset_capture_deletion_receipt(p_account uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype; destination text;
begin
 if p_account is null or p_token is null then raise exception 'invalid worker identity'; end if;
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp()
 then raise exception 'worker lease expired or invalid'; end if;
 if exists(select 1 from workset_deletion_private.completion_notices where account_id=p_account) then return true; end if;
 select case when email_confirmed_at is not null and length(email) between 3 and 320
              then email else null end into destination from auth.users where id=p_account;
 if not found then raise exception 'missing receipt for absent account'; end if;
 insert into workset_deletion_private.completion_notices(account_id,recipient_email) values(p_account,destination);
 return true;
end;
$$;
revoke all on function public.workset_capture_deletion_receipt(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_capture_deletion_receipt(uuid,uuid) to service_role;

-- Eliminate the old unfenced completion path after installing the outbox.
-- Keep its signature for the worker's existing renew/retry adapters.
create or replace function public.workset_deletion_worker(p_account uuid,p_token uuid,p_action text)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
 if p_account is null or p_token is null or p_action is null or p_action not in ('renew','retry')
 then raise exception 'invalid worker request; completion requires verified outbox'; end if;
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 ts:=clock_timestamp();
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=ts
 then raise exception 'worker lease expired or invalid'; end if;
 if p_action='renew' then
  update workset_deletion_private.requests set lease_until=ts+interval '5 minutes' where account_id=p_account returning * into r;
 else
  -- Keep the lease until its normal expiry as a bounded retry delay.
  -- A worker may not re-use the old token after reporting failure.
  update workset_deletion_private.requests set lease_token=gen_random_uuid(),lease_until=ts+interval '5 minutes'
   where account_id=p_account returning * into r;
 end if;
 return jsonb_build_object('status',r.status,'leaseUntil',r.lease_until,'completedAt',r.completed_at);
end;
$$;
revoke all on function public.workset_deletion_worker(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.workset_deletion_worker(uuid,uuid,text) to service_role;

create function public.workset_complete_deletion_and_notice(p_account uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
 if p_account is null or p_token is null then raise exception 'invalid worker identity'; end if;
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 ts:=clock_timestamp();
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=ts
 then raise exception 'worker lease expired or invalid'; end if;
 -- The trusted adapter must also verify storage objects, all non-FK references
 -- and external work. Database guard independently rejects live Auth records.
 if exists(select 1 from auth.users where id=p_account) then raise exception 'Auth account still exists'; end if;
 update workset_deletion_private.completion_notices
 set state=case when recipient_email is null then 'not_applicable' else 'pending' end,
     ready_at=ts,
     next_attempt_at=case when recipient_email is not null then ts else null end,
     finished_at=case when recipient_email is null then ts else null end
 where account_id=p_account and state='awaiting_erasure';
 if not found then raise exception 'missing or invalid completion receipt'; end if;
 update workset_deletion_private.requests set status='deleted',completed_at=ts,lease_token=null,lease_until=null
 where account_id=p_account;
 return true;
end;
$$;
revoke all on function public.workset_complete_deletion_and_notice(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_complete_deletion_and_notice(uuid,uuid) to service_role;

-- Notification is independent from account erasure. Retry with one stable
-- idempotency key inside a conservative 23-hour provider window. A job
-- never attempted expires after 7 days. Expiry erases the email address.
create function public.workset_claim_deletion_notice()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare n workset_deletion_private.completion_notices%rowtype; ts timestamptz:=clock_timestamp();
begin
 update workset_deletion_private.completion_notices
 set state='undelivered',recipient_email=null,lease_token=null,lease_until=null,next_attempt_at=null,finished_at=ts
 where state='pending' and (lease_until is null or lease_until<=ts)
 and ((first_attempt_at is not null and first_attempt_at+interval '23 hours'<=ts)
  or (first_attempt_at is null and ready_at+interval '7 days'<=ts));
 select * into n from workset_deletion_private.completion_notices
 where state='pending' and next_attempt_at<=ts and (lease_until is null or lease_until<=ts)
 and (first_attempt_at is null or first_attempt_at+interval '23 hours'>ts+interval '2 minutes')
 order by next_attempt_at,notice_id limit 1 for update skip locked;
 if not found then return null; end if;
 update workset_deletion_private.completion_notices
 set first_attempt_at=coalesce(first_attempt_at,ts),lease_token=gen_random_uuid(),lease_until=ts+interval '2 minutes'
 where account_id=n.account_id returning * into n;
 return jsonb_build_object('noticeId',n.notice_id,'recipientEmail',n.recipient_email,'leaseToken',n.lease_token,'leaseUntil',n.lease_until);
end;
$$;
revoke all on function public.workset_claim_deletion_notice() from public,anon,authenticated;
grant execute on function public.workset_claim_deletion_notice() to service_role;

create function public.workset_finish_deletion_notice(p_notice uuid,p_token uuid,p_outcome text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare n workset_deletion_private.completion_notices%rowtype; ts timestamptz;
begin
 if p_notice is null or p_token is null or p_outcome is null or p_outcome not in ('sent','retry','undelivered')
 then raise exception 'invalid notice outcome'; end if;
 select * into n from workset_deletion_private.completion_notices where notice_id=p_notice for update;
 ts:=clock_timestamp();
 if not found or n.state<>'pending' or n.lease_token is distinct from p_token or n.lease_until<=ts
 then raise exception 'notice lease expired or invalid'; end if;
 if p_outcome='retry' then
  update workset_deletion_private.completion_notices set next_attempt_at=ts+interval '5 minutes',lease_token=null,lease_until=null where notice_id=p_notice;
 else
  update workset_deletion_private.completion_notices set state=p_outcome,recipient_email=null,next_attempt_at=null,lease_token=null,lease_until=null,finished_at=ts where notice_id=p_notice;
 end if;
 return true;
end;
$$;
revoke all on function public.workset_finish_deletion_notice(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.workset_finish_deletion_notice(uuid,uuid,text) to service_role;
commit;
