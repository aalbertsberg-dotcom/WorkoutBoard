-- Initial production read-only preflight, before backup retirement or dormant installation.
-- Not the post-install activation gate; do not run after intentional catalog changes.
begin read only;
do $preflight$
declare e record; actual text;
begin
 if current_setting('server_version_num')::int/10000<>17 then raise exception 'PostgreSQL version drift';end if;
 for e in select * from (values
 ('public.workset_authorize_final_erasure(uuid, uuid)','0683ca0221775d6827c766d094f07fb1','{postgres=X/postgres}'),
 ('public.workset_capture_deletion_receipt(uuid, uuid)','fbaa624718a040a100e57049cc7671a4','{postgres=X/postgres}'),
 ('public.workset_check_device_erasure_receipt(text)','11de1e8f6cfc98d349f0e072db248daf','{postgres=X/postgres}'),
 ('public.workset_claim_deletion_notice()','5215147b1292d8ef8e722e173ad2a1c8','{postgres=X/postgres}'),
 ('public.workset_complete_deletion_and_notice(uuid, uuid)','c8732e6aa6a21c25a3c25dd0dfd98496','{postgres=X/postgres}'),
 ('public.workset_deletion_allow_attempt(uuid, uuid)','5e1d0ecc8956481ce4efa0efc2b1f578','{postgres=X/postgres}'),
 ('public.workset_deletion_claim()','7532be04262580011f24051ed7d90f5f','{postgres=X/postgres}'),
 ('public.workset_deletion_request(uuid, text)','ee169b751dd88e21bae316a305152356','{postgres=X/postgres}'),
 ('public.workset_deletion_request_for_session(uuid, uuid, text)','5402e4e548cbd4789059b17f31729d5a','{postgres=X/postgres}'),
 ('public.workset_deletion_session_valid(uuid, uuid)','a557902399d963c1f16425c3306584a4','{postgres=X/postgres}'),
 ('public.workset_deletion_worker(uuid, uuid, text)','208b9dd92930796dbb2bca7bcd8f1728','{postgres=X/postgres}'),
 ('public.workset_erasure_inventory(uuid, uuid)','5f25b9ffee7a26fcc45f4898d389c3ab','{postgres=X/postgres}'),
 ('public.workset_finish_deletion_notice(uuid, uuid, text)','1b8b1007c344dc8924193cda25d5147f','{postgres=X/postgres}'),
 ('public.workset_prepare_shared_erasure(uuid, uuid)','a5b53fe6ea737087b562d3c777343fbe','{postgres=X/postgres}'),
 ('public.workset_prune_device_erasure_receipts()','7560fad4ed733abde7cc0f69ce63d43a','{postgres=X/postgres}'),
 ('public.workset_register_device_erasure_receipt(text, uuid)','de5642631cf1f57d590f1410ab436995','{postgres=X/postgres}'),
 ('public.workset_require_active_data_request()','ce5242152cef697a677a95c707aa21d7','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
 ('public.workset_scrub_erasure_actor_refs(uuid, uuid)','7f3089aa44a910ac4f580edfae1b1097','{postgres=X/postgres}'),
 ('public.workset_verify_erasure_references(uuid, uuid)','68522d1b6a6cbb5f61a91277f7f32f60','{postgres=X/postgres}'),
 ('workset_deletion_private.assert_final_erasure_ready(uuid)','8cb3156e43a8fba98b73fad6c3707d98','{postgres=X/postgres}'),
 ('workset_deletion_private.guard_canonical_hard_delete()','07b70a2dcdaaa881a9c23aaec953acc3','{postgres=X/postgres}'),
 ('workset_private.account_deletion_dependencies(uuid)','99e0f7b7c7312e10cfb03bf732b75622','{postgres=X/postgres}'),
 ('workset_private.assert_no_shared_deletion_loss(uuid)','f60c47290c5b81fb845e6c79e9ca964b','{postgres=X/postgres}'),
 ('workset_private.transfer_departing_group(uuid, uuid, uuid)','8f1005e16ac41aaa83873534a42d12c2','{postgres=X/postgres}')
 ) v(signature,definition_hash,acl) loop
  if not exists(select 1 from pg_proc p where p.oid=to_regprocedure(e.signature) and md5(replace(pg_get_functiondef(p.oid),chr(13),''))=e.definition_hash and p.proacl::text=e.acl and pg_get_userbyid(p.proowner)='postgres') then raise exception 'Lifecycle definition or ACL drift: %',e.signature;end if;
 end loop;
 if (select count(*) from pg_proc p where pronamespace='public'::regnamespace and proname ~ '^workset_.*(delet|eras|purge|guest_cleanup)')<>18
 or exists(select 1 from pg_proc p where pronamespace='public'::regnamespace and proname ~ '^workset_.*(delet|eras|purge|guest_cleanup)' and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute'))) then raise exception 'Deletion guardrail drift';end if;
 if exists(select 1 from workset_deletion_private.requests) or exists(select 1 from workset_deletion_private.completion_notices) or exists(select 1 from workset_deletion_private.final_erasure_authorizations) or exists(select 1 from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal and (tgtype&8)=8) then raise exception 'Lifecycle state drift';end if;
 if to_regclass('workset_deletion_private.runtime_control') is not null or to_regclass('workset_deletion_private.guest_confirmation') is not null or to_regprocedure('public.workset_deletion_runtime(text,jsonb)') is not null or to_regprocedure('public.workset_erasure_worker_dispatch(text,uuid,uuid)') is not null or to_regprocedure('public.workset_guest_deletion_dispatch(uuid,uuid,text,text)') is not null then raise exception 'Dormant install already exists';end if;
 select md5(string_agg(n.nspname||'.'||c.relname||':'||f.conname||':'||pg_get_constraintdef(f.oid),E'\n' order by n.nspname,c.relname,f.conname)) into actual from pg_constraint f join pg_class c on c.oid=f.conrelid join pg_namespace n on n.oid=c.relnamespace where f.contype='f' and (n.nspname in ('public','auth','storage') or left(n.nspname,8)='workset_');
 if actual is distinct from 'e728bad2dc1b50e696a57c451d06b9fd' then raise exception 'Shared reference FK drift';end if;
 select md5(string_agg(schemaname||'.'||tablename||':'||policyname||':'||permissive||':'||roles::text||':'||cmd||':'||coalesce(qual,'')||':'||coalesce(with_check,''),E'\n' order by schemaname,tablename,policyname)) into actual from pg_policies where schemaname in ('public','storage') or left(schemaname,8)='workset_';
 if actual is distinct from '95609e3e5cd629c9b70be40dd40ab8c1' then raise exception 'Application RLS drift';end if;
 select md5(string_agg(n.nspname||'.'||c.relname||':'||t.tgname||':'||t.tgenabled::text||':'||pg_get_triggerdef(t.oid),E'\n' order by n.nspname,c.relname,t.tgname)) into actual from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and (n.nspname in ('public','auth','storage') or left(n.nspname,8)='workset_');
 if actual is distinct from '8c9ea588828c03d124fc8d20ac94d160' then raise exception 'Application trigger drift';end if;
end $preflight$;
commit;
