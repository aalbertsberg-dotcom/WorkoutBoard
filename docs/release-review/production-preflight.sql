-- READ ONLY: WorkSet production release preflight. Does not modify any records.
-- Run against the intended production project before the reviewed cutover.
begin transaction read only;
select
  (select count(*) from (
    select user_id,planned_workout_id from public.training_sessions
    where planned_workout_id is not null
    group by user_id,planned_workout_id having count(*)>1
  ) d) as duplicate_owner_plan_groups,
  (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind='r' and not c.relrowsecurity) as public_tables_without_rls,
  (select count(*) from pg_roles where rolname='authenticator'
   and array_to_string(rolconfig,',') like '%pgrst.db_pre_request%') as existing_pre_request_hook,
  (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname in
   ('workset_complete_workout','workset_correct_training_session','workset_save_strength_maxes','workset_cancel_classic_workout')) as existing_revision_rpcs,
  (select count(*) from pg_indexes where schemaname='public'
   and indexname='workset_training_owner_plan_unique') as revision_index_present,
  (select count(*) from pg_extension where extname in ('pg_cron','pg_net')) as scheduler_extensions;
select n.nspname as schema,p.proname as name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  md5(replace(pg_get_functiondef(p.oid),chr(13),'')) as normalized_definition_md5,
  p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
('update_my_training_session','workset_complete_workout','workset_correct_training_session','workset_save_strength_maxes','workset_cancel_classic_workout')
order by p.proname,arguments;
rollback;
