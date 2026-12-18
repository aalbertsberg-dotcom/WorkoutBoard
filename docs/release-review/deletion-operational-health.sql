-- Operator-only, read-only health query for the account-deletion service.
-- Reports counts and age only; never invokes worker, sends email, or changes state.
-- Requires Phase 3A private storage tables. Use authorized SQL Editor access.
with clock as (select statement_timestamp() as ts),
requests as (
 select count(*) filter(where status='scheduled') as scheduled,
 count(*) filter(where status='scheduled' and purge_at<=ts) as overdue_scheduled,
 count(*) filter(where status='purging') as purging,
 count(*) filter(where status='purging' and lease_until>ts) as active_purge_leases,
 count(*) filter(where status='purging' and (lease_until is null or lease_until<=ts)) as awaiting_worker,
 count(*) filter(where status='purging' and requested_at<=ts-interval '1 hour') as purging_over_hour,
 count(*) filter(where status='deleted') as completed,
 coalesce(floor(extract(epoch from (max(ts)-min(requested_at) filter(where status='purging')))/60)::bigint,0) as oldest_purge_minutes
 from workset_deletion_private.requests cross join clock
), notices as (
 select count(*) filter(where state='awaiting_erasure') as awaiting_erasure,
 count(*) filter(where state='pending') as pending,
 count(*) filter(where state='pending' and next_attempt_at<=ts and (lease_until is null or lease_until<=ts)) as due,
 count(*) filter(where state='pending' and ready_at<=ts-interval '1 hour') as pending_over_hour,
 count(*) filter(where state='sent') as provider_accepted,
 count(*) filter(where state='undelivered') as undelivered
 from workset_deletion_private.completion_notices cross join clock
), authz as (
 select count(*) filter(where expires_at>ts) as live_authorizations,
 count(*) filter(where expires_at<=ts) as expired_authorizations
 from workset_deletion_private.final_erasure_authorizations cross join clock
), capabilities as (
 select count(*) filter(where n.nspname='public' and p.proname in ('workset_deletion_request_for_session','workset_deletion_claim','workset_deletion_worker','workset_authorize_final_erasure','workset_complete_deletion_and_notice')) as installed_execution_rpcs,
 count(*) filter(where n.nspname='public' and p.proname in ('workset_deletion_request_for_session','workset_deletion_claim','workset_deletion_worker','workset_authorize_final_erasure','workset_complete_deletion_and_notice') and has_function_privilege('service_role',p.oid,'EXECUTE')) as execution_rpcs,
 count(*) filter(where n.nspname='public' and p.proname in ('workset_deletion_request_for_session','workset_deletion_claim','workset_deletion_worker','workset_authorize_final_erasure','workset_complete_deletion_and_notice') and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))) as unsafe_public_execution_rpcs,
 (select count(*) from pg_extension where extname in ('pg_cron','pg_net')) as scheduler_extensions
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
)
select requests.*,notices.*,authz.*,capabilities.*,
 case when capabilities.unsafe_public_execution_rpcs>0 then 'unsafe_permissions'
 when capabilities.execution_rpcs=0 and requests.scheduled=0 and requests.purging=0 then 'disabled'
 when requests.purging_over_hour>0 or notices.pending_over_hour>0 then 'needs_attention'
 when capabilities.execution_rpcs<>5 or capabilities.scheduler_extensions<>2 then 'incomplete'
 when requests.overdue_scheduled>0 or requests.awaiting_worker>0 or notices.due>0 then 'work_due'
 else 'no_overdue_work' end as operational_state
from requests cross join notices cross join authz cross join capabilities;
