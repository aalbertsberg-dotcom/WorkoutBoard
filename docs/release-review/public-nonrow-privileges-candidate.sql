-- Priority 2 Item 1: REVIEW CANDIDATE, not approved for hosted execution.
-- Exact 27 anon / 32 authenticated grants inventoried 2026-12-21.
-- Preserve row/column DML, RLS, functions, triggers, constraints, service_role,
-- other schemas and owner ACLs. MAINTAIN exists on PG17+, not PG16.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
do $$
declare
 anon_tables constant text[]:=array['admin_users','body_measurements','community_activity','equipment_profiles','exercise_substitutions','exercise_timer_presets','feedback_submissions','managed_athletes','one_rep_maxes','planned_workouts','profiles','program_library','program_versions','progress_photos','session_participants','session_results','shared_library_items','shared_sessions','training_goals','training_maxes','training_sessions','user_program_tracking','whiteboard_drawings','whiteboard_notes','workout_edit_audit','workout_logs','workout_templates'];
 auth_tables constant text[]:=array['admin_users','body_measurements','community_activity','equipment_profiles','exercise_substitutions','exercise_timer_presets','feedback_submissions','hydration_entries','managed_athletes','nutrition_entries','nutrition_foods','nutrition_preferences','one_rep_maxes','planned_workouts','profiles','program_library','program_versions','progress_photos','session_participants','session_results','shared_library_items','shared_sessions','together_invites','training_goals','training_maxes','training_sessions','user_program_tracking','whiteboard_drawings','whiteboard_notes','workout_edit_audit','workout_logs','workout_templates'];
 target record; t text; p text; actual text[]; wanted text[];
 privileges text[]:=array['TRUNCATE','REFERENCES','TRIGGER'];
begin
 if current_user<>'postgres' then raise exception 'Expected application migration owner postgres';end if;
 if current_setting('server_version_num')::int>=170000 then privileges:=privileges||array['MAINTAIN'];end if;
 -- Fail on drift, including inherited privileges or a newly exposed table.
 foreach t in array array['anon','authenticated'] loop
  wanted:=case when t='anon' then anon_tables else auth_tables end;
  foreach p in array privileges loop
   select coalesce(array_agg(c.relname::text order by c.relname::text),'{}'::text[]) into actual
   from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind in ('r','p','v','m','f') and has_table_privilege(t,c.oid,p);
   if actual is distinct from wanted then raise exception 'Unexpected public % grants for %; review current inventory',p,t;end if;
  end loop;
 end loop;
 if exists(select 1 from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
 cross join lateral aclexplode(a.attacl) x where n.nspname='public' and x.privilege_type='REFERENCES'
 and x.grantee in (0,'anon'::regrole::oid,'authenticated'::regrole::oid)) then raise exception 'Unexpected explicit column REFERENCES';end if;
 for target in select c.relname,pg_get_userbyid(c.relowner) as owner from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname=any(auth_tables) loop
  if target.owner<>'postgres' then raise exception 'Unexpected owner: %',target.relname;end if;
  if target.relname=any(anon_tables) then
   execute format('revoke %s on table public.%I from anon',array_to_string(privileges,', '),target.relname);
  end if;
  execute format('revoke %s on table public.%I from authenticated',array_to_string(privileges,', '),target.relname);
 end loop;
 -- Schema-local default ACL; no global/default row-grant or managed role edits.
 execute format('alter default privileges for role postgres in schema public revoke %s on tables from anon, authenticated',array_to_string(privileges,', '));
 foreach t in array array['anon','authenticated'] loop
  foreach p in array privileges loop
   if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m','f') and has_table_privilege(t,c.oid,p)) then
    raise exception 'Effective % still granted to %',p,t;end if;
  end loop;
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m','f') and has_any_column_privilege(t,c.oid,'REFERENCES')) then raise exception 'Effective column REFERENCES still granted to %',t;end if;
 end loop;
end$$;
commit;
