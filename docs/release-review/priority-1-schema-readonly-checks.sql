-- READ ONLY. Operator catalog checks before/after separately approved feature migrations.
-- No DDL, DML, RPC execution, Auth/Storage calls, scheduler activation or role changes.
-- Expected preflight: three feature tables, username schema and new RPC absent;
-- after WOD migration: WOD only; after username migration: all present.
select current_database() as database_name, current_setting('server_version') as postgres_version,
 to_regnamespace('workset_username_private') as username_schema,
 to_regclass('workset_username_private.handles') as handles,
 to_regclass('public.workset_wod_templates') as wod_templates,
 to_regclass('public.workset_wod_reports') as wod_reports,
 to_regprocedure('public.workset_username_friend(text,text)') as username_rpc,
 (select count(*) from workset_deletion_private.requests where status in ('scheduled','purging')) as outstanding_deletions,
 (select count(*) from workset_deletion_private.completion_notices where state in ('pending','awaiting_erasure')) as outstanding_notices,
 (select count(*) from workset_deletion_private.final_erasure_authorizations where expires_at>statement_timestamp()) as live_final_authorizations,
 (select count(*) from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal and (tgtype & 8)=8) as auth_hard_delete_triggers,
 (select count(*) from pg_extension where extname in ('pg_cron','pg_net')) as scheduler_extensions;

-- All 23 rows: present=true, definition_matches=true, all four execute flags false.
with expected(signature,expected_md5) as (values
('workset_private.account_deletion_dependencies(uuid)','99e0f7b7c7312e10cfb03bf732b75622'),
('workset_private.assert_no_shared_deletion_loss(uuid)','f60c47290c5b81fb845e6c79e9ca964b'),
('workset_private.transfer_departing_group(uuid, uuid, uuid)','8f1005e16ac41aaa83873534a42d12c2'),
('public.workset_deletion_request(uuid, text)','ee169b751dd88e21bae316a305152356'),
('public.workset_deletion_claim()','7532be04262580011f24051ed7d90f5f'),
('public.workset_deletion_worker(uuid, uuid, text)','208b9dd92930796dbb2bca7bcd8f1728'),
('public.workset_deletion_session_valid(uuid, uuid)','a557902399d963c1f16425c3306584a4'),
('public.workset_deletion_allow_attempt(uuid, uuid)','5e1d0ecc8956481ce4efa0efc2b1f578'),
('public.workset_deletion_request_for_session(uuid, uuid, text)','5402e4e548cbd4789059b17f31729d5a'),
('public.workset_prepare_shared_erasure(uuid, uuid)','a5b53fe6ea737087b562d3c777343fbe'),
('public.workset_scrub_erasure_actor_refs(uuid, uuid)','7f3089aa44a910ac4f580edfae1b1097'),
('public.workset_capture_deletion_receipt(uuid, uuid)','fbaa624718a040a100e57049cc7671a4'),
('public.workset_complete_deletion_and_notice(uuid, uuid)','c8732e6aa6a21c25a3c25dd0dfd98496'),
('public.workset_claim_deletion_notice()','5215147b1292d8ef8e722e173ad2a1c8'),
('public.workset_finish_deletion_notice(uuid, uuid, text)','1b8b1007c344dc8924193cda25d5147f'),
('workset_deletion_private.assert_final_erasure_ready(uuid)','8cb3156e43a8fba98b73fad6c3707d98'),
('public.workset_authorize_final_erasure(uuid, uuid)','0683ca0221775d6827c766d094f07fb1'),
('workset_deletion_private.guard_canonical_hard_delete()','07b70a2dcdaaa881a9c23aaec953acc3'),
('public.workset_erasure_inventory(uuid, uuid)','5f25b9ffee7a26fcc45f4898d389c3ab'),
('public.workset_verify_erasure_references(uuid, uuid)','68522d1b6a6cbb5f61a91277f7f32f60'),
('public.workset_register_device_erasure_receipt(text, uuid)','de5642631cf1f57d590f1410ab436995'),
('public.workset_check_device_erasure_receipt(text)','11de1e8f6cfc98d349f0e072db248daf'),
('public.workset_prune_device_erasure_receipts()','7560fad4ed733abde7cc0f69ce63d43a')
)
select e.signature,p.oid is not null as present,
 md5(replace(pg_get_functiondef(p.oid),chr(13),''))=e.expected_md5 as definition_matches,
 case when p.prosecdef then 'DEFINER' else 'INVOKER' end as security_mode,
 pg_get_userbyid(p.proowner) as owner,p.proconfig as function_settings,
 exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE') as public_execute,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') as service_execute
from expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
order by e.signature;

-- Effective table and column grants; report explicit owner and role ACLs.
select n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) as owner,
 r.role_name, has_table_privilege(r.role_name,c.oid,'SELECT') as table_select,
 has_table_privilege(r.role_name,c.oid,'INSERT') as table_insert,
 has_table_privilege(r.role_name,c.oid,'UPDATE') as table_update,
 has_table_privilege(r.role_name,c.oid,'DELETE') as table_delete,
 has_table_privilege(r.role_name,c.oid,'TRUNCATE') as truncate_grant,
 has_table_privilege(r.role_name,c.oid,'REFERENCES') as references_grant,
 has_table_privilege(r.role_name,c.oid,'TRIGGER') as trigger_grant,
 has_table_privilege(r.role_name,c.oid,'MAINTAIN') as maintain_grant,
 (select array_agg(a.attname order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped and has_column_privilege(r.role_name,c.oid,a.attnum,'INSERT')) as insert_columns,
 (select array_agg(a.attname order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped and has_column_privilege(r.role_name,c.oid,a.attnum,'UPDATE')) as update_columns
from pg_class c join pg_namespace n on n.oid=c.relnamespace
cross join (values ('anon'),('authenticated'),('service_role')) r(role_name)
where (n.nspname='public' and c.relname in ('workset_wod_templates','workset_wod_reports','workset_friendships'))
 or (n.nspname='workset_username_private' and c.relname='handles')
 or (n.nspname='workset_deletion_private' and c.relkind='r')
order by n.nspname,c.relname,r.role_name;
-- PG17 production supports MAINTAIN. Do not use this query unchanged on PG16.

select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where (schemaname='public' and tablename in ('workset_wod_templates','workset_wod_reports','workset_friendships')) or schemaname in ('workset_username_private','workset_deletion_private')
order by schemaname,tablename,policyname;

select n.nspname,p.proname,oidvectortypes(p.proargtypes) as signature,
 p.prosecdef,has_function_privilege('anon',p.oid,'execute') as anon_execute,
 has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
 has_function_privilege('service_role',p.oid,'execute') as service_execute,
 pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='workset_username_private'
 or (n.nspname='workset_moderation_private' and p.proname in ('wod_visible','guard_wod_template'))
 or (n.nspname='public' and p.proname in ('workset_username_friend','respond_workset_friend_request'))
order by n.nspname,p.proname;
