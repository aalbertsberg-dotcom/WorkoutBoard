-- STAGING ONLY: synthetic deadline and one-shot cron acceptance.
create function public.workset_stage_expire_synthetic_request(p_account uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from auth.users where id=p_account and email ~ '^ws-stage-[a-f0-9-]+@example[.]invalid$') then return false; end if;
 update workset_deletion_private.requests set requested_at=clock_timestamp()-interval '721 hours',purge_at=clock_timestamp()-interval '1 hour'
 where account_id=p_account and status='scheduled' and lease_token is null;
 return found;
end $$;
revoke all on function public.workset_stage_expire_synthetic_request(uuid) from public,anon,authenticated;
grant execute on function public.workset_stage_expire_synthetic_request(uuid) to service_role;
create function workset_stage_acceptance.dispatch_due_test()
returns void language plpgsql security invoker set search_path=''
as $$
declare ticket text; req bigint;
begin
 perform pg_advisory_xact_lock(91827163);
 if not exists(select 1 from workset_stage_acceptance.scheduled_runs where run_name='due-test-1') then
  ticket:=gen_random_uuid()::text||gen_random_uuid()::text;
  insert into workset_stage_acceptance.tickets(digest,expires_at) values(sha256(convert_to(ticket,'UTF8')),clock_timestamp()+interval '5 minutes');
  req:=net.http_post(url:='https://wcycxkncsnfitsgkaycq.supabase.co/functions/v1/workset-stage-due-acceptance',body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=120000);
  insert into workset_stage_acceptance.scheduled_runs(run_name,request_id) values('due-test-1',req);
 end if;
 perform cron.unschedule('workset-stage-due-test');
end $$;
revoke all on function workset_stage_acceptance.dispatch_due_test() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
-- Explicit staging operator invocation:
-- select cron.schedule('workset-stage-due-test','5 seconds','select workset_stage_acceptance.dispatch_due_test()');
