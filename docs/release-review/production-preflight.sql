-- WorkSet read-only release inventory, following the completed phase 1 rollout.
-- No account records, secrets, worker invocation, schema changes or scheduler activation.
-- Catalog readiness is necessary but NOT a substitute for live integration acceptance.
with revision_expected(name,definition_md5) as (values
 ('workset_cancel_classic_workout','0f2ed879509081d0ca5ebe5ef79cf664'),
 ('workset_complete_workout','6dd441a0505656c62e3a8015957b384f'),
 ('workset_correct_training_session','738b634b0aa2e6d517b1b968b14e17af'),
 ('workset_save_classic_workout','8a5673792c9c72da5bf1a7c4d7cccd0e'),
 ('workset_save_strength_maxes','eb9bb339b054168c562585fd1288a028')
), public_functions as (
 select p.* from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prokind='f'
), revision_check as (
 select e.name,count(p.oid)=1 and coalesce(bool_and(
   not p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE')
   and not has_function_privilege('anon',p.oid,'EXECUTE')
   and md5(replace(pg_get_functiondef(p.oid),chr(13),''))=e.definition_md5),false) as ok
 from revision_expected e left join public_functions p on p.proname=e.name group by e.name
), protected_tables as (
 select c.oid,n.nspname,c.relname,c.relrowsecurity,
 exists(select 1 from pg_policy p where p.polrelid=c.oid and p.polname='workset_active_account_gate' and not p.polpermissive) as gated
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where c.relkind in ('r','p') and (n.nspname='public' or (n.nspname='storage' and c.relname='objects'))
), service_expected(name) as (values
 ('workset_authorize_final_erasure'),('workset_capture_deletion_receipt'),
 ('workset_claim_deletion_notice'),('workset_complete_deletion_and_notice'),
 ('workset_deletion_allow_attempt'),('workset_deletion_claim'),
 ('workset_deletion_request'),('workset_deletion_request_for_session'),
 ('workset_deletion_session_valid'),('workset_deletion_worker'),
 ('workset_erasure_inventory'),('workset_finish_deletion_notice'),
 ('workset_prepare_shared_erasure'),('workset_prune_device_erasure_receipts'),
 ('workset_scrub_erasure_actor_refs'),('workset_verify_erasure_references')
), service_check as (
 select e.name,count(p.oid)=1 and coalesce(bool_and(
   has_function_privilege('service_role',p.oid,'EXECUTE')
   and not has_function_privilege('anon',p.oid,'EXECUTE')
   and not has_function_privilege('authenticated',p.oid,'EXECUTE')),false) as ok
 from service_expected e left join public_functions p on p.proname=e.name group by e.name
), community_expected(schema_name,table_name) as (values
 ('public','workset_content_reports'),('public','workset_user_blocks'),
 ('workset_moderation_private','text_rules'),('workset_moderation_private','social_restrictions')
), community_check as (
 select e.schema_name||'.'||e.table_name as name,
 coalesce(c.relrowsecurity,false) as ok
 from community_expected e left join pg_namespace n on n.nspname=e.schema_name
 left join pg_class c on c.relnamespace=n.oid and c.relname=e.table_name and c.relkind='r'
)
select
 (select count(*) from revision_check where ok) as workout_rpcs_verified,
 (select count(*) from revision_check) as workout_rpcs_expected,
 exists(select 1 from pg_index i where i.indexrelid=to_regclass('public.workset_training_owner_plan_unique') and i.indisunique and i.indisvalid) as workout_index_valid,
 (select count(*) from protected_tables) as protected_table_count,
 (select count(*) from protected_tables where not relrowsecurity) as missing_rls,
 (select count(*) from protected_tables where not gated) as missing_account_gate,
 exists(select 1 from pg_db_role_setting s join pg_roles r on r.oid=s.setrole cross join lateral unnest(s.setconfig) c
 where r.rolname='authenticator' and c='pgrst.db_pre_request=public.workset_require_active_data_request') as expected_pre_request_hook,
 (select count(*) from service_check where ok) as canonical_service_rpcs_verified,
 (select count(*) from service_check) as canonical_service_rpcs_expected,
 (select coalesce(jsonb_agg(name order by name),'[]'::jsonb) from service_check where not ok) as missing_or_misgranted_service_rpcs,
 (select count(*) from community_check where ok) as community_tables_rls_verified,
 (select count(*) from community_check) as community_tables_expected,
 exists(select 1 from public_functions p where p.proname='workset_edge_account_active' and not p.prosecdef
 and has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE')) as edge_account_status_rpc_ready,
 (select count(*) from pg_extension where extname in ('pg_cron','pg_net')) as scheduler_extensions_present,
 (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind in ('v','m') and (has_table_privilege('anon',c.oid,'SELECT') or has_table_privilege('authenticated',c.oid,'SELECT'))) as exposed_views_for_review;
