-- ONLY WorkSet-Staging. Synthetic notification acceptance, no external email.
create extension if not exists pg_cron;
create table workset_stage_acceptance.notice_sink(
 notice_id uuid primary key, accepted_at timestamptz not null default now()
);
alter table workset_stage_acceptance.notice_sink enable row level security;
revoke all on workset_stage_acceptance.notice_sink from public,anon,authenticated,service_role;
create function public.workset_stage_record_notice(p_notice uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from workset_deletion_private.completion_notices n
 join workset_deletion_private.requests r on r.account_id=n.account_id
 where n.notice_id=p_notice and n.lease_token=p_token and n.lease_until>clock_timestamp()
 and n.state='pending' and r.status='deleted' and n.recipient_email ~ '^ws-stage-[a-f0-9-]+@example[.]invalid$')
 then return false; end if;
 insert into workset_stage_acceptance.notice_sink(notice_id) values(p_notice) on conflict do nothing;
 return true;
end $$;
revoke all on function public.workset_stage_record_notice(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_stage_record_notice(uuid,uuid) to service_role;
create table workset_stage_acceptance.scheduled_runs(
 run_name text primary key,request_id bigint not null,dispatched_at timestamptz not null default now()
);
alter table workset_stage_acceptance.scheduled_runs enable row level security;
revoke all on workset_stage_acceptance.scheduled_runs from public,anon,authenticated,service_role;
create function workset_stage_acceptance.dispatch_notice_test()
returns void language plpgsql security invoker set search_path=''
as $$
declare ticket text; req bigint;
begin
 perform pg_advisory_xact_lock(91827163);
 if not exists(select 1 from workset_stage_acceptance.scheduled_runs where run_name='notice-test-1') then
  ticket:=gen_random_uuid()::text||gen_random_uuid()::text;
  insert into workset_stage_acceptance.tickets(digest,expires_at)
    values(sha256(convert_to(ticket,'UTF8')),clock_timestamp()+interval '5 minutes');
  req:=net.http_post(url:='https://wcycxkncsnfitsgkaycq.supabase.co/functions/v1/workset-stage-notice-test',
    body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=30000);
  insert into workset_stage_acceptance.scheduled_runs(run_name,request_id) values('notice-test-1',req);
 end if;
 perform cron.unschedule('workset-stage-notice-test');
end $$;
revoke all on function workset_stage_acceptance.dispatch_notice_test() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
-- Explicit one-shot execution by staging operator only:
-- select cron.schedule('workset-stage-notice-test','5 seconds','select workset_stage_acceptance.dispatch_notice_test()');
