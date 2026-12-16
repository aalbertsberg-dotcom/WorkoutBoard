#!/usr/bin/env bash
# Only called by the disposable PostgreSQL CI job. No production endpoint.
set -euo pipefail
db=(psql -h 127.0.0.1 -U postgres -d workset_test -v ON_ERROR_STOP=1 -X -q)
"${db[@]}" <<'SQL'
insert into auth.users(id,banned_until) values('00000000-0000-4000-8000-000000000091',now()+interval '365 days');
insert into public.account_deletion_requests(user_id) values('00000000-0000-4000-8000-000000000091');
select public.workset_claim_account_deletion('00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000092');
update workset_private.account_deletion_claims set drain_until=now()-interval '1 second' where user_id='00000000-0000-4000-8000-000000000091';
select public.workset_deletion_service_plan('00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000092','finalize');
SQL
# The second connection holds a conflicting write lock. The advisory lock
# serves only as a barrier indicating that the holder acquired the table lock.
"${db[@]}" <<'SQL' &
begin;
lock table public.training_sessions in row exclusive mode;
select pg_advisory_xact_lock(4182091);
select pg_sleep(8);
rollback;
SQL
holder=$!
trap 'kill "$holder" 2>/dev/null || true; wait "$holder" 2>/dev/null || true' EXIT
locked=false
for i in {1..30}; do
 if [[ $("${db[@]}" -Atc 'select pg_try_advisory_lock(4182091)') == f ]]; then locked=true; break; fi
 sleep 0.1
done
[[ "$locked" == true ]]
"${db[@]}" <<'SQL'
do $test$
begin
 begin
  delete from auth.users where id='00000000-0000-4000-8000-000000000091';
  raise exception 'Deletion succeeded with an active conflicting write lock';
 exception when lock_not_available then null;
 end;
 if not exists(select 1 from auth.users where id='00000000-0000-4000-8000-000000000091') then
  raise exception 'Failed deletion removed the account';
 end if;
end
$test$;
SQL
wait "$holder"
trap - EXIT
"${db[@]}" <<'SQL'
delete from auth.users where id='00000000-0000-4000-8000-000000000091';
do $test$
begin
 if exists(select 1 from auth.users where id='00000000-0000-4000-8000-000000000091') then
  raise exception 'Deletion did not succeed after write lock cleared';
 end if;
end
$test$;
SQL
