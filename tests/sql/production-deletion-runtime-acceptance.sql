-- Disposable local provider ONLY, run after existing real erasure acceptance.
\ir ../../docs/release-review/production-deletion-runtime-candidate.sql
begin;
-- Before activation no runtime grants at all.
do $test$
begin
 if has_function_privilege('anon','public.workset_deletion_runtime(text,jsonb)','execute') or has_function_privilege('authenticated','public.workset_deletion_runtime(text,jsonb)','execute') or has_function_privilege('service_role','public.workset_deletion_runtime(text,jsonb)','execute') then raise exception 'Dormant runtime exposed';end if;
end $test$;
grant execute on function public.workset_deletion_runtime(text,jsonb) to service_role;
grant execute on function workset_deletion_private.runtime_dispatch(text,jsonb) to service_role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $test$
begin
 if public.workset_deletion_runtime('readiness','{}') <> '{"ready":false,"intake":false,"fulfillment":false}'::jsonb then raise exception 'Unsafe readiness';end if;
 begin perform public.workset_deletion_runtime('worker','{"action":"claim"}');raise exception 'Dormant claim accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_deletion_runtime('request','{"action":"delete_now"}');raise exception 'Dormant request accepted';exception when insufficient_privilege then null;end;
 if has_table_privilege('service_role','workset_deletion_private.runtime_control','SELECT,INSERT,UPDATE,DELETE') then raise exception 'Runtime table access';end if;
end $test$;
reset role;
update workset_deletion_private.runtime_control set lifecycle_ready=true;
set local role service_role;
do $test$
begin
 begin perform public.workset_deletion_runtime('request','{"action":"schedule"}');raise exception 'Paused intake accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_deletion_runtime('guest','{"action":"challenge"}');raise exception 'Paused guest accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_deletion_runtime('worker','{"action":"claim"}');raise exception 'Paused worker accepted';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role authenticated;
do $test$
begin
 begin perform public.workset_deletion_runtime('readiness','{}');raise exception 'User runtime access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback;
select 'PASS dormant runtime, separate pause controls and service-only boundary' result;
