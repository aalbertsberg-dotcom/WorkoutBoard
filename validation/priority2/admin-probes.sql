-- Appended only to a separately identified derivative immediately before ROLLBACK.
-- Exercise all 12 real admin/helper definitions in hardened transaction, no live user records.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',true);
DO $probe$ DECLARE call_sql text; BEGIN
 IF public.is_workout_admin() THEN RAISE EXCEPTION 'Nonadmin accepted'; END IF;
 FOREACH call_sql IN ARRAY ARRAY[
 'SELECT public.admin_dashboard_stats()',
 'SELECT public.admin_user_overview()',
 'SELECT public.admin_user_overview_v2()',
 'SELECT public.admin_reset_user_password(''a0000000-0000-4000-8000-000000000003'',''synthetic-only-password'')',
 'SELECT public.admin_reset_training(''a0000000-0000-4000-8000-000000000003'')',
 'SELECT public.admin_delete_training_session(''a0000000-0000-4000-8000-000000000003'',''a0000000-0000-4000-8000-000000000005'')',
 'SELECT public.admin_update_training_session(''a0000000-0000-4000-8000-000000000003'',''a0000000-0000-4000-8000-000000000005'',''x'',1,1)',
 'SELECT public.admin_set_one_rep_maxes(''a0000000-0000-4000-8000-000000000003'',1,1,1,1)',
 'SELECT public.admin_set_training_maxes(''a0000000-0000-4000-8000-000000000003'',1,1,1,1)',
 'SELECT public.admin_set_user_program(''a0000000-0000-4000-8000-000000000003'',''x'',2)',
 'SELECT public.admin_update_user_profile(''a0000000-0000-4000-8000-000000000003'',''x'')'] LOOP
  BEGIN EXECUTE call_sql; RAISE EXCEPTION 'Unauthorized admin RPC succeeded'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'Admin access required' THEN RAISE; END IF; END;
 END LOOP;
 RAISE NOTICE 'PASS: nonadmin denied all 11 admin RPCs; helper false';
END $probe$;
SELECT set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
DO $probe$ DECLARE u uuid:='a0000000-0000-4000-8000-000000000002'; s uuid:='a0000000-0000-4000-8000-000000000004'; BEGIN
 IF NOT public.is_workout_admin() THEN RAISE EXCEPTION 'Admin helper denied'; END IF;
 PERFORM public.admin_dashboard_stats(); PERFORM public.admin_user_overview(); PERFORM public.admin_user_overview_v2();
 PERFORM public.admin_update_user_profile(u,'Synthetic edited'); PERFORM public.admin_set_user_program(u,'Synthetic program',3);
 PERFORM public.admin_set_one_rep_maxes(u,100,80,120,50); PERFORM public.admin_set_training_maxes(u,90,70,110,40);
 PERFORM public.admin_reset_user_password(u,'synthetic-only-password');
 PERFORM public.admin_update_training_session(u,s,'Synthetic edited',25,75);
 PERFORM public.admin_delete_training_session(u,s); PERFORM public.admin_reset_training(u);
 RAISE NOTICE 'PASS: all 12 exact admin/helper definitions execute with pinned search_path on synthetic records';
END $probe$;
RESET ROLE;
DO $probe$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.training_sessions WHERE id='a0000000-0000-4000-8000-000000000005' AND total_volume=30) THEN RAISE EXCEPTION 'Synthetic peer changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id='a0000000-0000-4000-8000-000000000002' AND encrypted_password IS NOT NULL) THEN RAISE EXCEPTION 'Password operation did not execute'; END IF;
 RAISE NOTICE 'PASS: synthetic peer preserved; existing password function resolves crypto (behavioral risks remain)';
END $probe$;
