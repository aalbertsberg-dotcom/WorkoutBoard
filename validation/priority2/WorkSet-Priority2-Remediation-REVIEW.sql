-- WorkSet production v2.16.42 | Dec 28, 2026 | REVIEW ONLY, NOT APPROVED
-- Exact proposed scope: revoke four service_role non-row privileges on
-- 47 audited public tables and postgres's public table defaults; restrict
-- search_path of 11 admin_* RPCs and is_workout_admin().
-- No Auth/user writes, data deletion, new grants, function body changes,
-- RLS/policy changes, backup destruction, deletion activation or migration run.
-- Run only after explicit approval, fresh backup, isolated validation and
-- fresh catalog comparison. Any drift aborts the transaction. No CASCADE.
-- Password reset behavior remains unchanged pending supported Auth redesign.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';
SET LOCAL search_path = pg_catalog, pg_temp;

DO $review$
DECLARE
  targets constant text[] := ARRAY[
    'admin_users','body_measurements','community_activity','equipment_profiles',
    'exercise_name_aliases','exercise_substitutions','exercise_timer_presets',
    'feedback_submissions','hydration_entries','managed_athletes',
    'nutrition_device_daily','nutrition_entries','nutrition_foods','nutrition_preferences',
    'one_rep_max_history','one_rep_maxes','planned_workouts','profiles',
    'program_group_invites','program_group_member_status','program_group_members',
    'program_group_posts','program_group_results','program_groups','program_library',
    'program_versions','progress_photos','session_participants','session_results',
    'shared_library_items','shared_sessions','together_invites','training_goals',
    'training_maxes','training_sessions','user_program_tracking','whiteboard_drawings',
    'whiteboard_notes','workout_edit_audit','workout_logs','workout_templates',
    'workset_chat_members','workset_chat_messages','workset_chats',
    'workset_content_reports','workset_notifications','workset_user_blocks'
  ];
  excluded constant text[] := ARRAY['workset_friendships','workset_wod_reports','workset_wod_templates'];
  nonrow constant text[] := ARRAY['MAINTAIN','REFERENCES','TRIGGER','TRUNCATE'];
  deletion_names constant text[] := ARRAY[
    'workset_deletion_request','workset_deletion_claim','workset_deletion_worker',
    'workset_deletion_session_valid','workset_deletion_allow_attempt','workset_deletion_request_for_session',
    'workset_prepare_shared_erasure','workset_scrub_erasure_actor_refs','workset_capture_deletion_receipt',
    'workset_complete_deletion_and_notice','workset_claim_deletion_notice','workset_finish_deletion_notice',
    'workset_authorize_final_erasure','workset_erasure_inventory','workset_verify_erasure_references',
    'workset_register_device_erasure_receipt','workset_check_device_erasure_receipt','workset_prune_device_erasure_receipts'
  ];
  admin_manifest constant jsonb := '{
    "admin_dashboard_stats()":"9a76d44abad57ea8b6165eb3a388baff",
    "admin_delete_training_session(uuid,uuid)":"fcd4b8bbacb0bf1da8492521699eb3ff",
    "admin_reset_training(uuid)":"80f7ae1ac0f6f2566352efc29d8f7c63",
    "admin_reset_user_password(uuid,text)":"65993bd4e8a2953fb784caeed915a654",
    "admin_set_one_rep_maxes(uuid,numeric,numeric,numeric,numeric)":"01b73f667b1180569462aa64f9666200",
    "admin_set_training_maxes(uuid,numeric,numeric,numeric,numeric)":"c40ac1460f56945b6d410ee91dcb88b8",
    "admin_set_user_program(uuid,text,integer)":"40c5242dfb3e413b83afb16703049ee7",
    "admin_update_training_session(uuid,uuid,text,numeric,numeric)":"6583c6ac1a171a8da15d932c42d69a74",
    "admin_update_user_profile(uuid,text)":"f793a3e4a477a779fb4992342d0b6ff7",
    "admin_user_overview_v2()":"d551234b6ebe2bcdf517e4b5babee3d0",
    "admin_user_overview()":"2b75f4bd0d2a0a2245c84c8f99606b0a",
    "is_workout_admin()":"8fe9ac06b55b0e1b0e8d89dc1b06c5d2"
  }'::jsonb;
  t text; privilege_name text; role_name text; actual text[];
  item record; f_oid oid; snapshot_before jsonb; snapshot_after jsonb;
  installed bigint; enabled_count bigint;
  -- Identical read-only snapshot executed before and after. Excludes ONLY
  -- the intentional non-row table ACL and admin search_path modifications.
  -- Preserves all app function bodies/signatures/owners/EXECUTE grants,
  -- table/column row-DML rights and RLS settings/policies (including storage).
  snapshot_sql constant text := $snapshot$
    WITH app_rel AS (
      SELECT c.oid,c.relowner,c.relrowsecurity,c.relforcerowsecurity
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind IN ('r','p') AND
        (n.nspname='public' OR left(n.nspname::text,8)='workset_' OR
         (n.nspname='storage' AND c.relname='objects'))
    ), app_fn AS (
      SELECT p.* FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' OR left(n.nspname::text,8)='workset_'
    ), runtime AS (SELECT oid,rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))
    SELECT jsonb_build_object(
      'functions',(SELECT jsonb_agg(jsonb_build_array(p.oid,p.proowner,p.proacl::text,p.prosecdef,p.prosrc,
            p.proargtypes::text,p.prorettype,p.proargdefaults::text,
            p.provolatile,p.proisstrict,p.proretset,
            has_function_privilege('anon',p.oid,'EXECUTE'),
            has_function_privilege('authenticated',p.oid,'EXECUTE'),
            has_function_privilege('service_role',p.oid,'EXECUTE')) ORDER BY p.oid) FROM app_fn p),
      'rls',(SELECT jsonb_agg(to_jsonb(c) ORDER BY c.oid) FROM app_rel c),
      'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY p.oid) FROM pg_policy p JOIN app_rel c ON c.oid=p.polrelid),
      'row_grants',(SELECT jsonb_agg(jsonb_build_array(c.oid,r.rolname,v.p,has_table_privilege(r.oid,c.oid,v.p))
           ORDER BY c.oid,r.rolname,v.p) FROM app_rel c CROSS JOIN runtime r
           CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) v(p)),
      'column_grants',(SELECT jsonb_agg(jsonb_build_array(c.oid,a.attnum,r.rolname,v.p,has_column_privilege(r.oid,c.oid,a.attnum,v.p))
           ORDER BY c.oid,a.attnum,r.rolname,v.p) FROM app_rel c JOIN pg_attribute a ON a.attrelid=c.oid
           CROSS JOIN runtime r CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE']) v(p)
           WHERE a.attnum>0 AND NOT a.attisdropped),
      'triggers',(SELECT jsonb_agg(to_jsonb(t) ORDER BY t.oid) FROM pg_trigger t JOIN app_rel c ON c.oid=t.tgrelid)
    )
  $snapshot$;
BEGIN
  IF current_user <> 'postgres' OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999 THEN
    RAISE EXCEPTION 'Expected audited postgres owner and PostgreSQL 17';
  END IF;
  IF cardinality(targets) <> 47 OR cardinality(excluded) <> 3 THEN
    RAISE EXCEPTION 'Invalid manifest size';
  END IF;
  SELECT array_agg(c.relname::text ORDER BY c.relname::text) INTO actual
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','p');
  IF actual IS DISTINCT FROM (SELECT array_agg(v ORDER BY v) FROM unnest(targets||excluded) v) THEN
    RAISE EXCEPTION 'Public table inventory drift';
  END IF;
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND
    (c.relowner<>'postgres'::regrole OR NOT c.relrowsecurity OR NOT EXISTS(
      SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND NOT p.polpermissive AND p.polcmd='*'))) THEN
    RAISE EXCEPTION 'Owner or RLS baseline drift';
  END IF;
  FOREACH privilege_name IN ARRAY nonrow LOOP
    SELECT array_agg(c.relname::text ORDER BY c.relname::text) INTO actual
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')
      AND has_table_privilege('service_role',c.oid,privilege_name);
    IF actual IS DISTINCT FROM (SELECT array_agg(v ORDER BY v) FROM unnest(targets) v) THEN
      RAISE EXCEPTION 'service_role % grant inventory drift', privilege_name;
    END IF;
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')
          AND has_table_privilege(role_name,c.oid,privilege_name)) THEN
        RAISE EXCEPTION 'Unexpected % grant to %', privilege_name, role_name;
      END IF;
    END LOOP;
  END LOOP;
  IF EXISTS(SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN LATERAL aclexplode(a.attacl) x WHERE n.nspname='public' AND x.privilege_type='REFERENCES'
      AND x.grantee='service_role'::regrole::oid) THEN
    RAISE EXCEPTION 'Unexpected explicit column REFERENCES';
  END IF;
  SELECT array_agg(x.privilege_type ORDER BY x.privilege_type) INTO actual
  FROM pg_default_acl d JOIN pg_namespace n ON n.oid=d.defaclnamespace
  CROSS JOIN LATERAL aclexplode(d.defaclacl) x
  WHERE d.defaclrole='postgres'::regrole AND n.nspname='public' AND d.defaclobjtype='r'
    AND x.grantee='service_role'::regrole::oid;
  IF actual IS DISTINCT FROM nonrow THEN RAISE EXCEPTION 'postgres public default ACL drift'; END IF;
  IF EXISTS(SELECT 1 FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) x
     WHERE d.defaclrole='postgres'::regrole AND d.defaclnamespace=0 AND d.defaclobjtype='r'
       AND x.grantee='service_role'::regrole::oid AND x.privilege_type=ANY(nonrow)) THEN
    RAISE EXCEPTION 'Unexpected global service_role defaults';
  END IF;
  FOR item IN SELECT key AS signature,value AS expected_hash FROM jsonb_each_text(admin_manifest) LOOP
    f_oid:=to_regprocedure('public.'||item.signature);
    IF f_oid IS NULL OR md5(pg_get_functiondef(f_oid)) IS DISTINCT FROM item.expected_hash OR
      NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=f_oid AND p.prosecdef AND p.proowner='postgres'::regrole) THEN
      RAISE EXCEPTION 'Admin function drift: %',item.signature;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE')) <> 41 THEN
    RAISE EXCEPTION 'Authenticated definer count drift';
  END IF;
  IF to_regprocedure('extensions.crypt(text,text)') IS NULL OR to_regprocedure('extensions.gen_salt(text)') IS NULL THEN
    RAISE EXCEPTION 'Password function extension dependency drift';
  END IF;
  SELECT count(*),count(*) FILTER(WHERE has_function_privilege('anon',p.oid,'EXECUTE')
    OR has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE')
    OR EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) x WHERE x.grantee=0 AND x.privilege_type='EXECUTE'))
    INTO installed,enabled_count FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname=ANY(deletion_names);
  IF installed<>18 OR enabled_count<>0 THEN RAISE EXCEPTION 'Deletion guardrail drift'; END IF;
  IF EXISTS(SELECT 1 FROM workset_deletion_private.requests WHERE status IN ('scheduled','purging'))
    OR EXISTS(SELECT 1 FROM workset_deletion_private.completion_notices WHERE state IN ('pending','awaiting_erasure'))
    OR EXISTS(SELECT 1 FROM workset_deletion_private.final_erasure_authorizations WHERE expires_at>statement_timestamp())
    OR EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal AND (tgtype & 8)=8)
    OR EXISTS(SELECT 1 FROM pg_extension WHERE extname IN ('pg_cron','pg_net')) THEN
    RAISE EXCEPTION 'Deletion lifecycle no longer dormant';
  END IF;
  EXECUTE snapshot_sql INTO snapshot_before;

  -- Approved changes would be limited to these statements.
  FOREACH t IN ARRAY targets LOOP
    EXECUTE format('REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.%I FROM service_role RESTRICT',t);
  END LOOP;
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES FROM service_role RESTRICT;
  -- All reviewed relation references and non-builtin application calls are
  -- schema-qualified. Only password reset uses extensions.crypt/gen_salt.
  FOR item IN SELECT key AS signature FROM jsonb_each_text(admin_manifest) LOOP
    IF item.signature='admin_reset_user_password(uuid,text)' THEN
      EXECUTE 'ALTER FUNCTION public.admin_reset_user_password(uuid,text) SET search_path TO pg_catalog, extensions, pg_temp';
    ELSE
      EXECUTE format('ALTER FUNCTION public.%s SET search_path TO pg_catalog, pg_temp',item.signature);
    END IF;
  END LOOP;

  -- Fail closed rather than commit any unexpected effective permission change.
  FOREACH privilege_name IN ARRAY nonrow LOOP
    IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')
      AND has_table_privilege('service_role',c.oid,privilege_name)) THEN
      RAISE EXCEPTION 'Effective non-row privilege remains: %',privilege_name;
    END IF;
  END LOOP;
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p')
      AND has_any_column_privilege('service_role',c.oid,'REFERENCES')) THEN
    RAISE EXCEPTION 'Effective column REFERENCES remains';
  END IF;
  IF EXISTS(SELECT 1 FROM pg_default_acl d JOIN pg_namespace n ON n.oid=d.defaclnamespace
     CROSS JOIN LATERAL aclexplode(d.defaclacl) x
     WHERE d.defaclrole='postgres'::regrole AND n.nspname='public' AND d.defaclobjtype='r'
       AND x.grantee='service_role'::regrole::oid AND x.privilege_type=ANY(nonrow)) THEN
    RAISE EXCEPTION 'Non-row default grants remain';
  END IF;
  FOR item IN SELECT key AS signature FROM jsonb_each_text(admin_manifest) LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.'||item.signature)
      AND (CASE WHEN item.signature='admin_reset_user_password(uuid,text)' THEN
        'search_path=pg_catalog, extensions, pg_temp' ELSE 'search_path=pg_catalog, pg_temp' END)=ANY(p.proconfig)) THEN
      RAISE EXCEPTION 'Admin search_path verification failed: %',item.signature;
    END IF;
  END LOOP;
  EXECUTE snapshot_sql INTO snapshot_after;
  IF snapshot_before IS DISTINCT FROM snapshot_after THEN
    RAISE EXCEPTION 'Unexpected function, row/column DML, RLS, policy or trigger change';
  END IF;
  RAISE NOTICE 'Verified: 47x4 non-row grants removed; 12 admin search paths restricted; all audited function EXECUTE, bodies, row/column DML and RLS unchanged.';
END
$review$;

-- Candidate is intentionally non-persistent until separately approved.
-- After isolated acceptance and explicit approval, the sole finalization
-- change for an authorized production execution would be ROLLBACK -> COMMIT.
ROLLBACK;
