#!/usr/bin/env bash
# Disposable isolated PostgreSQL job only. No hosted endpoint or real account.
set -euo pipefail
[[ "$GITHUB_ACTIONS" == true && "$RUNNER_OS" == Linux && "$PGPORT" == 55432 ]]
db=(psql -X -h 127.0.0.1 -p 55432 -U postgres -d workset_test -v ON_ERROR_STOP=1 -q)
"${db[@]}" <<'SQL'
-- Keep account fixture UUIDs distinct from the earlier workout fixture.
-- Its planned_workouts.id and training_sessions.planned_workout_id are
-- intentionally retained; a deletion check must never ignore either.
create table workset_moderation_private.erasure_race_fixture(owner_id uuid, body text);
insert into workset_deletion_private.requests(account_id,status,requested_at,purge_at,lease_token,lease_until)
values('e184cafe-0000-4000-8000-000000000001','purging',now(),now(),'e184cafe-0000-4000-8000-000000000003',clock_timestamp()+interval '10 minutes');
insert into workset_deletion_private.completion_notices(account_id) values('e184cafe-0000-4000-8000-000000000001');
do $race_test$
declare verification jsonb;
begin
 verification:=public.workset_verify_erasure_references('e184cafe-0000-4000-8000-000000000001','e184cafe-0000-4000-8000-000000000003');
 if verification->>'ok' is distinct from 'true' then
  raise exception 'Race fixture identity is not clean before writer: %',verification;
 end if;
 if not exists(select 1 from public.planned_workouts where id='81000000-0000-4000-8000-000000000001')
 or not exists(select 1 from public.training_sessions where planned_workout_id='81000000-0000-4000-8000-000000000001')
 then raise exception 'Earlier independent workout fixture missing';end if;
end $race_test$;
SQL
"${db[@]}" <<'SQL' &
begin;
insert into workset_moderation_private.erasure_race_fixture values('e184cafe-0000-4000-8000-000000000002','e184cafe-0000-4000-8000-000000000001');
select pg_advisory_xact_lock(4182092);
select pg_sleep(8);
commit;
SQL
holder=$!
trap 'kill "$holder" 2>/dev/null || true; wait "$holder" 2>/dev/null || true' EXIT
ready=false
for i in {1..40}; do
 if [[ $("${db[@]}" -Atc 'select pg_try_advisory_lock(4182092)') == f ]]; then ready=true; break; fi
 sleep 0.1
done
[[ "$ready" == true ]]
"${db[@]}" <<'SQL'
do $race_test$
begin
 begin
  perform public.workset_complete_deletion_and_notice('e184cafe-0000-4000-8000-000000000001','e184cafe-0000-4000-8000-000000000003');
  raise exception 'Completion accepted while reference writer held a lock';
 exception when lock_not_available then null;
 end;
 if not exists(select 1 from workset_deletion_private.requests where account_id='e184cafe-0000-4000-8000-000000000001' and status='purging')
 or not exists(select 1 from workset_deletion_private.completion_notices where account_id='e184cafe-0000-4000-8000-000000000001' and state='awaiting_erasure')
 then raise exception 'Failed finalization changed state';end if;
end $race_test$;
SQL
wait "$holder"
trap - EXIT
"${db[@]}" <<'SQL'
do $race_test$
declare verification jsonb;
begin
 verification:=public.workset_verify_erasure_references('e184cafe-0000-4000-8000-000000000001','e184cafe-0000-4000-8000-000000000003');
 if verification->>'ok' is distinct from 'false'
 or verification->'references' is distinct from jsonb_build_object('workset_moderation_private.erasure_race_fixture.body',1)
 then raise exception 'Unexpected committed race fixture reference counts: %',verification;end if;
 begin
  perform public.workset_complete_deletion_and_notice('e184cafe-0000-4000-8000-000000000001','e184cafe-0000-4000-8000-000000000003');
  raise exception 'Committed residual accepted';
 exception when check_violation then null;
 end;
 if not exists(select 1 from workset_moderation_private.erasure_race_fixture where owner_id='e184cafe-0000-4000-8000-000000000002') then raise exception 'Peer record lost';end if;
end $race_test$;
update workset_moderation_private.erasure_race_fixture set body='preserved peer record';
begin isolation level repeatable read;
do $race_test$
begin
 begin
  perform public.workset_complete_deletion_and_notice('e184cafe-0000-4000-8000-000000000001','e184cafe-0000-4000-8000-000000000003');
  raise exception 'Stale snapshot allowed';
 exception when sqlstate '25001' then null;
 end;
end $race_test$;
rollback;
do $race_test$
declare verification jsonb;
begin
 verification:=public.workset_verify_erasure_references('e184cafe-0000-4000-8000-000000000001','e184cafe-0000-4000-8000-000000000003');
 if verification->>'ok' is distinct from 'true' then
  raise exception 'Race fixture remains unclean after repair: %',verification;
 end if;
 if not public.workset_complete_deletion_and_notice('e184cafe-0000-4000-8000-000000000001','e184cafe-0000-4000-8000-000000000003') then raise exception 'Safe retry failed';end if;
 if not exists(select 1 from public.planned_workouts where id='81000000-0000-4000-8000-000000000001')
 or not exists(select 1 from public.training_sessions where planned_workout_id='81000000-0000-4000-8000-000000000001')
 then raise exception 'Independent workout fixture was modified or removed';end if;
 if not exists(select 1 from workset_deletion_private.completion_notices where account_id='e184cafe-0000-4000-8000-000000000001' and state='not_applicable') or not exists(select 1 from workset_moderation_private.erasure_race_fixture where owner_id='e184cafe-0000-4000-8000-000000000002' and body='preserved peer record') then raise exception 'Completion or peer preservation failed';end if;
end $race_test$;
drop table workset_moderation_private.erasure_race_fixture;
SQL
echo 'PASS canonical completion concurrent writer refusal, committed residual refusal, stale snapshot refusal and safe retry'
