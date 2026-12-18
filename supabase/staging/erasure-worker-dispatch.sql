-- WorkSet-Staging only. Restricted single-use scheduler dispatch, no real email.
-- Install after canonical final authorization. No recurring job is created
-- by this migration. Enable only during controlled staging acceptance.
begin;
create table workset_stage_acceptance.worker_tickets(
 digest bytea primary key,expires_at timestamptz not null,used_at timestamptz
);
alter table workset_stage_acceptance.worker_tickets enable row level security;
revoke all on workset_stage_acceptance.worker_tickets from public,anon,authenticated,service_role;
create function public.workset_stage_consume_worker_ticket(p_ticket text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_ticket is null or length(p_ticket)<>72 then return false;end if;
 update workset_stage_acceptance.worker_tickets set used_at=clock_timestamp()
 where digest=sha256(convert_to(p_ticket,'UTF8')) and used_at is null and expires_at>clock_timestamp();
 if not found then return false;end if;
 -- Do not let this test runner process any real staging account.
 if exists(select 1 from auth.users where email is null or email !~ '^ws-stage-[a-f0-9-]+@example[.]invalid$') then return false;end if;
 return true;
end
$$;
revoke all on function public.workset_stage_consume_worker_ticket(text) from public,anon,authenticated;
grant execute on function public.workset_stage_consume_worker_ticket(text) to service_role;
create function workset_stage_acceptance.dispatch_erasure_worker()
returns bigint language plpgsql security invoker set search_path='' as $$
declare ticket text; request_id bigint;
begin
 perform pg_advisory_xact_lock(91827164);
 -- Prevent multiple outstanding dispatches. No token is returned to the caller.
 if exists(select 1 from workset_stage_acceptance.worker_tickets where expires_at>clock_timestamp()) then return null;end if;
 if exists(select 1 from auth.users where email is null or email !~ '^ws-stage-[a-f0-9-]+@example[.]invalid$') then return null;end if;
 ticket:=gen_random_uuid()::text||gen_random_uuid()::text;
 insert into workset_stage_acceptance.worker_tickets(digest,expires_at) values(sha256(convert_to(ticket,'UTF8')),clock_timestamp()+interval '5 minutes');
 request_id:=net.http_post(url:='https://wcycxkncsnfitsgkaycq.supabase.co/functions/v1/workset-stage-erasure-worker',headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=120000);
 delete from workset_stage_acceptance.worker_tickets where expires_at<clock_timestamp()-interval '1 day';
 return request_id;
end
$$;
revoke all on function workset_stage_acceptance.dispatch_erasure_worker() from public,anon,authenticated,service_role;
commit;
-- Explicit operator activation (not part of migration):
-- select cron.schedule('workset-stage-erasure-worker','*/5 * * * *','select workset_stage_acceptance.dispatch_erasure_worker()');
-- select cron.unschedule('workset-stage-erasure-worker');
