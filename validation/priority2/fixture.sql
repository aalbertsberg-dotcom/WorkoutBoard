-- Disposable PostgreSQL 17 only. Production catalog SHAPES, no production data.
-- Exact 12 admin definitions; other 29 callable routines and 18 dormant routines
-- use inert signature-only stand-ins. Synthetic RLS/policies, not production parity.
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE TABLE auth.users(id uuid primary key,email text,encrypted_password text,email_confirmed_at timestamptz,created_at timestamptz,updated_at timestamptz,last_sign_in_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE SCHEMA storage; CREATE TABLE storage.objects(id uuid primary key); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE SCHEMA workset_deletion_private;
CREATE TABLE workset_deletion_private.requests(status text);
CREATE TABLE workset_deletion_private.completion_notices(state text);
CREATE TABLE workset_deletion_private.final_erasure_authorizations(expires_at timestamptz);
GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
REVOKE CREATE ON SCHEMA public FROM PUBLIC,anon,authenticated,service_role;
SET check_function_bodies=false;
CREATE TABLE public."admin_users"(user_id uuid, username text, created_at timestamp with time zone);
ALTER TABLE public."admin_users" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."admin_users" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."admin_users" TO service_role;
CREATE TABLE public."body_measurements"(id uuid, user_id uuid, measured_on date, bodyweight numeric, waist numeric, chest numeric, arm numeric, thigh numeric, body_fat numeric, note text, created_at timestamp with time zone, left_forearm numeric, right_forearm numeric, neck numeric, left_arm numeric, right_arm numeric, hips numeric, left_thigh numeric, right_thigh numeric, left_calf numeric, right_calf numeric);
ALTER TABLE public."body_measurements" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."body_measurements" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."body_measurements" TO service_role;
CREATE TABLE public."community_activity"(id uuid, user_id uuid, training_session_id uuid, display_name text, activity_date date, title text, summary jsonb, created_at timestamp with time zone);
ALTER TABLE public."community_activity" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."community_activity" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."community_activity" TO service_role;
CREATE TABLE public."equipment_profiles"(id uuid, user_id uuid, name text, equipment text[], plates numeric[], notes text, is_active boolean, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."equipment_profiles" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."equipment_profiles" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."equipment_profiles" TO service_role;
CREATE TABLE public."exercise_name_aliases"(user_id uuid, alias_key text, alias_name text, canonical_name text, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."exercise_name_aliases" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."exercise_name_aliases" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."exercise_name_aliases" TO service_role;
CREATE TABLE public."exercise_substitutions"(id uuid, user_id uuid, exercise text, substitute text, reason text, usage_count integer, last_used_at timestamp with time zone, created_at timestamp with time zone);
ALTER TABLE public."exercise_substitutions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."exercise_substitutions" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."exercise_substitutions" TO service_role;
CREATE TABLE public."exercise_timer_presets"(id uuid, user_id uuid, exercise text, seconds integer, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."exercise_timer_presets" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."exercise_timer_presets" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."exercise_timer_presets" TO service_role;
CREATE TABLE public."feedback_submissions"(id uuid, user_id uuid, email text, display_name text, category text, message text, page text, user_agent text, status text, created_at timestamp with time zone, read_at timestamp with time zone, resolved_at timestamp with time zone);
ALTER TABLE public."feedback_submissions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."feedback_submissions" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."feedback_submissions" TO service_role;
GRANT SELECT ON public."feedback_submissions" TO service_role;
CREATE TABLE public."hydration_entries"(id uuid, user_id uuid, entry_date date, amount_oz numeric, created_at timestamp with time zone, updated_at timestamp with time zone, deleted_at timestamp with time zone);
ALTER TABLE public."hydration_entries" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."hydration_entries" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."hydration_entries" TO service_role;
CREATE TABLE public."managed_athletes"(id uuid, owner_user_id uuid, display_name text, squat numeric, bench numeric, deadlift numeric, press numeric, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."managed_athletes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."managed_athletes" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."managed_athletes" TO service_role;
CREATE TABLE public."nutrition_device_daily"(user_id uuid, device_id uuid, entry_date date, revision bigint, entry_count integer, food_ids text[], calories numeric(12,1), protein_g numeric(12,1), carbs_g numeric(12,1), fat_g numeric(12,1), updated_at timestamp with time zone);
ALTER TABLE public."nutrition_device_daily" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."nutrition_device_daily" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."nutrition_device_daily" TO service_role;
CREATE TABLE public."nutrition_entries"(id uuid, user_id uuid, entry_date date, meal text, food_id uuid, name text, brand text, serving_label text, quantity numeric, calories numeric, protein_g numeric, carbs_g numeric, fat_g numeric, source text, source_id text, created_at timestamp with time zone, updated_at timestamp with time zone, deleted_at timestamp with time zone);
ALTER TABLE public."nutrition_entries" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."nutrition_entries" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."nutrition_entries" TO service_role;
CREATE TABLE public."nutrition_foods"(id uuid, user_id uuid, name text, brand text, source text, source_id text, barcode text, serving_label text, serving_grams numeric, calories numeric, protein_g numeric, carbs_g numeric, fat_g numeric, ingredients jsonb, is_recipe boolean, is_favorite boolean, created_at timestamp with time zone, updated_at timestamp with time zone, deleted_at timestamp with time zone);
ALTER TABLE public."nutrition_foods" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."nutrition_foods" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."nutrition_foods" TO service_role;
CREATE TABLE public."nutrition_preferences"(user_id uuid, mode text, calorie_goal numeric, protein_goal numeric, carbs_goal numeric, fat_goal numeric, water_goal_oz numeric, updated_at timestamp with time zone, height_cm numeric, age_years integer, sex_for_estimate text, activity_level text, weight_goal text, estimate_weight_lb numeric, goal_source text);
ALTER TABLE public."nutrition_preferences" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."nutrition_preferences" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."nutrition_preferences" TO service_role;
CREATE TABLE public."one_rep_max_history"(id bigint, user_id uuid, lift text, old_value numeric, new_value numeric, changed_by uuid, change_source text, recorded_at timestamp with time zone);
ALTER TABLE public."one_rep_max_history" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."one_rep_max_history" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."one_rep_max_history" TO service_role;
CREATE TABLE public."one_rep_maxes"(user_id uuid, squat numeric, bench numeric, deadlift numeric, press numeric, updated_at timestamp with time zone);
ALTER TABLE public."one_rep_maxes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."one_rep_maxes" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."one_rep_maxes" TO service_role;
CREATE TABLE public."planned_workouts"(id uuid, user_id uuid, scheduled_date date, title text, source_program_id uuid, source_program_name text, source_week integer, source_day text, workout jsonb, status text, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."planned_workouts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."planned_workouts" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."planned_workouts" TO service_role;
CREATE TABLE public."profiles"(id uuid, display_name text, current_week integer, created_at timestamp with time zone, updated_at timestamp with time zone, community_opt_in boolean, community_display_name text, community_share_bodyweight boolean, active_program text, favorite_programs text[], workset_email_invites boolean);
ALTER TABLE public."profiles" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."profiles" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."profiles" TO service_role;
CREATE TABLE public."program_group_invites"(id uuid, group_id uuid, inviter_user_id uuid, recipient_user_id uuid, status text, created_at timestamp with time zone, responded_at timestamp with time zone);
ALTER TABLE public."program_group_invites" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."program_group_invites" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."program_group_invites" TO service_role;
CREATE TABLE public."program_group_member_status"(group_id uuid, user_id uuid, activity text, week integer, day_number integer, workout_title text, completed_count integer, total_count integer, updated_at timestamp with time zone);
ALTER TABLE public."program_group_member_status" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."program_group_member_status" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."program_group_member_status" TO service_role;
CREATE TABLE public."program_group_members"(group_id uuid, user_id uuid, display_name text, share_workouts boolean, joined_at timestamp with time zone);
ALTER TABLE public."program_group_members" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."program_group_members" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."program_group_members" TO service_role;
CREATE TABLE public."program_group_posts"(id uuid, group_id uuid, week integer, workout_key text, title text, first_completed_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."program_group_posts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."program_group_posts" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."program_group_posts" TO service_role;
CREATE TABLE public."program_group_results"(post_id uuid, user_id uuid, training_session_id uuid, display_name text, total_volume numeric, estimated_1rm numeric, completed_at timestamp with time zone);
ALTER TABLE public."program_group_results" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."program_group_results" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."program_group_results" TO service_role;
CREATE TABLE public."program_groups"(id uuid, owner_user_id uuid, name text, program_name text, join_code text, created_at timestamp with time zone);
ALTER TABLE public."program_groups" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."program_groups" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."program_groups" TO service_role;
CREATE TABLE public."program_library"(id uuid, owner_user_id uuid, slug text, name text, description text, source_type text, source_url text, visibility text, status text, weeks_count integer, plan jsonb, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."program_library" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."program_library" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."program_library" TO service_role;
CREATE TABLE public."program_versions"(id uuid, user_id uuid, program_key text, version_number integer, title text, snapshot jsonb, created_at timestamp with time zone);
ALTER TABLE public."program_versions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."program_versions" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."program_versions" TO service_role;
CREATE TABLE public."progress_photos"(id uuid, user_id uuid, taken_on date, storage_path text, bodyweight numeric, note text, created_at timestamp with time zone);
ALTER TABLE public."progress_photos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."progress_photos" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."progress_photos" TO service_role;
CREATE TABLE public."session_participants"(session_id uuid, user_id uuid, display_name text, joined_at timestamp with time zone);
ALTER TABLE public."session_participants" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."session_participants" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."session_participants" TO service_role;
CREATE TABLE public."session_results"(session_id uuid, user_id uuid, workout jsonb, total_volume numeric, estimated_1rm numeric, completed_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."session_results" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."session_results" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."session_results" TO service_role;
CREATE TABLE public."shared_library_items"(id uuid, owner_user_id uuid, share_code text, item_type text, title text, payload jsonb, active boolean, expires_at timestamp with time zone, created_at timestamp with time zone);
ALTER TABLE public."shared_library_items" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."shared_library_items" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."shared_library_items" TO service_role;
CREATE TABLE public."shared_sessions"(id uuid, join_code text, host_user_id uuid, program text, week integer, lift text, status text, created_at timestamp with time zone, completed_at timestamp with time zone, timer_started_at timestamp with time zone, timer_elapsed_seconds integer, session_note text);
ALTER TABLE public."shared_sessions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."shared_sessions" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."shared_sessions" TO service_role;
CREATE TABLE public."together_invites"(id uuid, session_id uuid, sender_user_id uuid, recipient_user_id uuid, sender_display_name text, status text, created_at timestamp with time zone, responded_at timestamp with time zone);
ALTER TABLE public."together_invites" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."together_invites" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."together_invites" TO service_role;
CREATE TABLE public."training_goals"(id uuid, user_id uuid, label text, goal_type text, target_value numeric, unit text, target_date date, status text, note text, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."training_goals" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."training_goals" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."training_goals" TO service_role;
CREATE TABLE public."training_maxes"(user_id uuid, squat numeric, bench numeric, deadlift numeric, press numeric, updated_at timestamp with time zone);
ALTER TABLE public."training_maxes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."training_maxes" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."training_maxes" TO service_role;
CREATE TABLE public."training_sessions"(id uuid, legacy_log_id uuid, user_id uuid, planned_workout_id uuid, shared_session_id uuid, title text, program text, source_program_id uuid, week integer, primary_lift text, session_date date, workout jsonb, total_volume numeric, estimated_1rm numeric, bodyweight numeric, started_at timestamp with time zone, completed_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."training_sessions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."training_sessions" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."training_sessions" TO service_role;
CREATE TABLE public."user_program_tracking"(id uuid, user_id uuid, program_key text, program_name text, program_kind text, run_number integer, status text, started_at timestamp with time zone, completed_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, program_version_id uuid);
ALTER TABLE public."user_program_tracking" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."user_program_tracking" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."user_program_tracking" TO service_role;
CREATE TABLE public."whiteboard_drawings"(id uuid, user_id uuid, title text, drawing jsonb, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."whiteboard_drawings" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."whiteboard_drawings" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."whiteboard_drawings" TO service_role;
CREATE TABLE public."whiteboard_notes"(id uuid, user_id uuid, title text, body text, kind text, pinned boolean, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."whiteboard_notes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."whiteboard_notes" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."whiteboard_notes" TO service_role;
CREATE TABLE public."workout_edit_audit"(id uuid, user_id uuid, session_id uuid, before_workout jsonb, after_workout jsonb, before_total_volume numeric, after_total_volume numeric, before_estimated_1rm numeric, after_estimated_1rm numeric, edited_at timestamp with time zone);
ALTER TABLE public."workout_edit_audit" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workout_edit_audit" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workout_edit_audit" TO service_role;
CREATE TABLE public."workout_logs"(id uuid, user_id uuid, program text, week integer, lift text, workout_date date, workout jsonb, completed_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."workout_logs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workout_logs" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workout_logs" TO service_role;
CREATE TABLE public."workout_templates"(id uuid, user_id uuid, name text, description text, workout jsonb, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."workout_templates" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workout_templates" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workout_templates" TO service_role;
CREATE TABLE public."workset_chat_members"(chat_id uuid, user_id uuid, joined_at timestamp with time zone, last_read_at timestamp with time zone);
ALTER TABLE public."workset_chat_members" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_chat_members" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workset_chat_members" TO service_role;
CREATE TABLE public."workset_chat_messages"(id uuid, chat_id uuid, sender_user_id uuid, body text, created_at timestamp with time zone);
ALTER TABLE public."workset_chat_messages" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_chat_messages" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workset_chat_messages" TO service_role;
CREATE TABLE public."workset_chats"(id uuid, kind text, title text, created_by uuid, direct_pair text, program_group_id uuid, created_at timestamp with time zone, updated_at timestamp with time zone);
ALTER TABLE public."workset_chats" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_chats" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workset_chats" TO service_role;
CREATE TABLE public."workset_content_reports"(id uuid, reporter_user_id uuid, reported_user_id uuid, content_kind text, content_id uuid, reason text, evidence text, status text, resolved_at timestamp with time zone, resolved_by uuid, created_at timestamp with time zone);
ALTER TABLE public."workset_content_reports" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_content_reports" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workset_content_reports" TO service_role;
CREATE TABLE public."workset_friendships"(id uuid, requester_user_id uuid, addressee_user_id uuid, requester_display_name text, addressee_display_name text, status text, created_at timestamp with time zone, responded_at timestamp with time zone);
ALTER TABLE public."workset_friendships" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_friendships" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE TABLE public."workset_notifications"(id uuid, recipient_user_id uuid, actor_user_id uuid, kind text, title text, body text, related_id uuid, read_at timestamp with time zone, email_sent_at timestamp with time zone, email_claimed_at timestamp with time zone, created_at timestamp with time zone, resolved_at timestamp with time zone);
ALTER TABLE public."workset_notifications" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_notifications" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workset_notifications" TO service_role;
CREATE TABLE public."workset_user_blocks"(blocker_user_id uuid, blocked_user_id uuid, blocked_display_name text, created_at timestamp with time zone);
ALTER TABLE public."workset_user_blocks" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_user_blocks" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public."workset_user_blocks" TO service_role;
CREATE TABLE public."workset_wod_reports"(id uuid, template_id uuid, reporter_user_id uuid, reason text, created_at timestamp with time zone);
ALTER TABLE public."workset_wod_reports" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_wod_reports" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE TABLE public."workset_wod_templates"(id uuid, user_id uuid, title text, format text, minutes integer, steps text[], status text, created_at timestamp with time zone, reviewed_at timestamp with time zone);
ALTER TABLE public."workset_wod_templates" ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_restrictive ON public."workset_wod_templates" AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
ALTER TABLE public.one_rep_maxes ADD UNIQUE(user_id); ALTER TABLE public.training_maxes ADD UNIQUE(user_id);
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON TABLES TO service_role;
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  result jsonb;
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  select jsonb_build_object(
    'users',(select count(*) from auth.users),
    'active_this_week',(select count(distinct user_id) from public.training_sessions where completed_at>=date_trunc('week',now())),
    'workouts_this_month',(select count(*) from public.training_sessions where completed_at>=date_trunc('month',now())),
    'volume_this_month',(select coalesce(sum(total_volume),0) from public.training_sessions where completed_at>=date_trunc('month',now())),
    'inactive_30_days',(
      select count(*) from auth.users u
      where greatest(
        coalesce(u.last_sign_in_at,'epoch'::timestamptz),
        coalesce((select max(ts.completed_at) from public.training_sessions ts where ts.user_id=u.id),'epoch'::timestamptz)
      ) < now()-interval '30 days'
    ),
    'never_signed_in',(select count(*) from auth.users where last_sign_in_at is null)
  ) into result;

  return result;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_dashboard_stats() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats() TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_delete_training_session(target_user uuid, target_session uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  legacy_id uuid;
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  select legacy_log_id into legacy_id
  from public.training_sessions
  where id = target_session
    and user_id = target_user;

  delete from public.training_sessions
  where id = target_session
    and user_id = target_user;

  if legacy_id is not null then
    delete from public.workout_logs
    where id = legacy_id
      and user_id = target_user;
  end if;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_delete_training_session(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_training_session(uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_reset_training(target_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  delete from public.community_activity where user_id = target_user;
  delete from public.session_results where user_id = target_user;
  delete from public.training_sessions where user_id = target_user;
  delete from public.workout_logs where user_id = target_user;
  delete from public.planned_workouts where user_id = target_user;

  update public.one_rep_maxes
  set squat=null,bench=null,deadlift=null,press=null,updated_at=now()
  where user_id=target_user;

  update public.training_maxes
  set squat=null,bench=null,deadlift=null,press=null,updated_at=now()
  where user_id=target_user;

  update public.profiles
  set current_week=1,updated_at=now()
  where id=target_user;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_reset_training(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_training(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_reset_user_password(target_user uuid, new_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'extensions'
AS $function$
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  if length(new_password) < 10 then
    raise exception 'Password must be at least 10 characters';
  end if;

  update auth.users
  set encrypted_password = crypt(new_password, gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      updated_at = now()
  where id = target_user;

  if not found then
    raise exception 'User not found';
  end if;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_reset_user_password(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_user_password(uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_set_one_rep_maxes(target_user uuid, new_squat numeric DEFAULT NULL::numeric, new_bench numeric DEFAULT NULL::numeric, new_deadlift numeric DEFAULT NULL::numeric, new_press numeric DEFAULT NULL::numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  insert into public.one_rep_maxes(user_id,squat,bench,deadlift,press,updated_at)
  values(target_user,new_squat,new_bench,new_deadlift,new_press,now())
  on conflict (user_id) do update set
    squat=excluded.squat,
    bench=excluded.bench,
    deadlift=excluded.deadlift,
    press=excluded.press,
    updated_at=now();

  insert into public.training_maxes(user_id,squat,bench,deadlift,press,updated_at)
  values(
    target_user,
    case when new_squat is null then null else round(new_squat*0.85,2) end,
    case when new_bench is null then null else round(new_bench*0.85,2) end,
    case when new_deadlift is null then null else round(new_deadlift*0.85,2) end,
    case when new_press is null then null else round(new_press*0.85,2) end,
    now()
  )
  on conflict (user_id) do update set
    squat=excluded.squat,
    bench=excluded.bench,
    deadlift=excluded.deadlift,
    press=excluded.press,
    updated_at=now();
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_set_one_rep_maxes(uuid,numeric,numeric,numeric,numeric) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_one_rep_maxes(uuid,numeric,numeric,numeric,numeric) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_set_training_maxes(target_user uuid, new_squat numeric DEFAULT NULL::numeric, new_bench numeric DEFAULT NULL::numeric, new_deadlift numeric DEFAULT NULL::numeric, new_press numeric DEFAULT NULL::numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  insert into public.training_maxes(user_id,squat,bench,deadlift,press,updated_at)
  values(target_user,new_squat,new_bench,new_deadlift,new_press,now())
  on conflict (user_id) do update set
    squat = excluded.squat,
    bench = excluded.bench,
    deadlift = excluded.deadlift,
    press = excluded.press,
    updated_at = now();
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_set_training_maxes(uuid,numeric,numeric,numeric,numeric) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_training_maxes(uuid,numeric,numeric,numeric,numeric) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_set_user_program(target_user uuid, new_program text, new_week integer DEFAULT 1)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  update public.profiles
  set
    active_program = new_program,
    current_week = greatest(1, least(new_week, 12)),
    updated_at = now()
  where id = target_user;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_set_user_program(uuid,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_user_program(uuid,text,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_update_training_session(target_user uuid, target_session uuid, new_title text, new_total_volume numeric, new_bodyweight numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  legacy_id uuid;
  next_workout jsonb;
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  select legacy_log_id, workout
    into legacy_id, next_workout
  from public.training_sessions
  where id = target_session
    and user_id = target_user;

  if not found then
    raise exception 'Training session not found';
  end if;

  next_workout = jsonb_set(
    coalesce(next_workout,'{}'::jsonb),
    '{bodyweight}',
    to_jsonb(coalesce(new_bodyweight,0)),
    true
  );

  update public.training_sessions
  set title = coalesce(nullif(trim(new_title),''),title),
      total_volume = greatest(coalesce(new_total_volume,0),0),
      bodyweight = new_bodyweight,
      workout = next_workout,
      updated_at = now()
  where id = target_session
    and user_id = target_user;

  if legacy_id is not null then
    update public.workout_logs
    set workout = jsonb_set(
          coalesce(workout,'{}'::jsonb),
          '{bodyweight}',
          to_jsonb(coalesce(new_bodyweight,0)),
          true
        ),
        updated_at = now()
    where id = legacy_id
      and user_id = target_user;
  end if;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_update_training_session(uuid,uuid,text,numeric,numeric) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_training_session(uuid,uuid,text,numeric,numeric) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_update_user_profile(target_user uuid, new_display_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  update public.profiles
  set display_name=coalesce(nullif(trim(new_display_name),''),display_name),
      updated_at=now()
  where id=target_user;

  if not found then
    raise exception 'User not found';
  end if;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_update_user_profile(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_user_overview_v2()
 RETURNS TABLE(user_id uuid, email text, display_name text, active_program text, current_week integer, workout_count bigint, workouts_this_month bigint, last_workout timestamp with time zone, total_volume numeric, last_sign_in_at timestamp with time zone, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    u.id,
    u.email::text,
    p.display_name,
    p.active_program,
    p.current_week,
    count(ts.id)::bigint,
    count(ts.id) filter (where ts.completed_at>=date_trunc('month',now()))::bigint,
    max(ts.completed_at),
    coalesce(sum(ts.total_volume),0)::numeric,
    u.last_sign_in_at,
    u.created_at
  from auth.users u
  left join public.profiles p on p.id=u.id
  left join public.training_sessions ts on ts.user_id=u.id and ts.completed_at is not null
  group by u.id,u.email,p.display_name,p.active_program,p.current_week,u.last_sign_in_at,u.created_at
  order by greatest(coalesce(max(ts.completed_at),'epoch'::timestamptz),coalesce(u.last_sign_in_at,'epoch'::timestamptz),u.created_at) desc;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_user_overview_v2() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_overview_v2() TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_user_overview()
 RETURNS TABLE(user_id uuid, email text, display_name text, active_program text, current_week integer, community_opt_in boolean, workout_count bigint, last_workout timestamp with time zone, total_volume numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if not public.is_workout_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    u.id,
    u.email::text,
    p.display_name,
    p.active_program,
    p.current_week,
    p.community_opt_in,
    count(ts.id)::bigint,
    max(ts.completed_at),
    coalesce(sum(ts.total_volume),0)::numeric
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.training_sessions ts
    on ts.user_id = u.id
   and ts.completed_at is not null
  group by
    u.id, u.email, p.display_name, p.active_program, p.current_week, p.community_opt_in
  order by coalesce(max(ts.completed_at), u.created_at) desc;
end;
$function$;
REVOKE ALL ON FUNCTION public.admin_user_overview() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_overview() TO authenticated;
CREATE FUNCTION public.complete_program_tracking(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.complete_program_tracking(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.complete_program_tracking(uuid) TO authenticated;
CREATE FUNCTION public.create_program_group(text,text,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.create_program_group(text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_program_group(text,text,text) TO authenticated;
CREATE FUNCTION public.delete_program_group(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.delete_program_group(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.delete_program_group(uuid) TO authenticated;
CREATE FUNCTION public.invite_workset_friend_to_group(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.invite_workset_friend_to_group(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.invite_workset_friend_to_group(uuid,uuid) TO authenticated;
CREATE FUNCTION public.invite_workset_friend_to_session(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.invite_workset_friend_to_session(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.invite_workset_friend_to_session(uuid,uuid) TO authenticated;
CREATE FUNCTION public.invite_workset_user_by_email(uuid,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.invite_workset_user_by_email(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.invite_workset_user_by_email(uuid,text) TO authenticated;
CREATE FUNCTION public.is_program_group_member(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.is_program_group_member(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_program_group_member(uuid) TO authenticated;
CREATE FUNCTION public.is_shared_session_host(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.is_shared_session_host(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_shared_session_host(uuid) TO authenticated;
CREATE FUNCTION public.is_shared_session_member(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.is_shared_session_member(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_shared_session_member(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.is_workout_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$function$;
REVOKE ALL ON FUNCTION public.is_workout_admin() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_workout_admin() TO authenticated;
CREATE FUNCTION public.is_workset_chat_member(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.is_workset_chat_member(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.is_workset_chat_member(uuid) TO authenticated;
CREATE FUNCTION public.join_program_group(text,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.join_program_group(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.join_program_group(text,text) TO authenticated;
CREATE FUNCTION public.leave_program_group(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.leave_program_group(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.leave_program_group(uuid) TO authenticated;
CREATE FUNCTION public.mark_workset_chat_read(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.mark_workset_chat_read(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mark_workset_chat_read(uuid) TO authenticated;
CREATE FUNCTION public.mark_workset_notifications_read(uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.mark_workset_notifications_read(uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mark_workset_notifications_read(uuid[]) TO authenticated;
CREATE FUNCTION public.pause_program_tracking(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.pause_program_tracking(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.pause_program_tracking(uuid) TO authenticated;
CREATE FUNCTION public.remove_workset_friend(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.remove_workset_friend(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.remove_workset_friend(uuid) TO authenticated;
CREATE FUNCTION public.request_workset_friend_by_email(text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.request_workset_friend_by_email(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.request_workset_friend_by_email(text) TO authenticated;
CREATE FUNCTION public.respond_to_together_invite(uuid,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.respond_to_together_invite(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_together_invite(uuid,text) TO authenticated;
CREATE FUNCTION public.respond_workset_program_group_invite(uuid,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.respond_workset_program_group_invite(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.respond_workset_program_group_invite(uuid,text) TO authenticated;
CREATE FUNCTION public.resume_program_tracking_with_option(uuid,boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.resume_program_tracking_with_option(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.resume_program_tracking_with_option(uuid,boolean) TO authenticated;
CREATE FUNCTION public.resume_program_tracking(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.resume_program_tracking(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.resume_program_tracking(uuid) TO authenticated;
CREATE FUNCTION public.send_workset_message(uuid,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.send_workset_message(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.send_workset_message(uuid,text) TO authenticated;
CREATE FUNCTION public.set_program_group_sharing(uuid,boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.set_program_group_sharing(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_program_group_sharing(uuid,boolean) TO authenticated;
CREATE FUNCTION public.shared_session_one_rep_maxes(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.shared_session_one_rep_maxes(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.shared_session_one_rep_maxes(uuid) TO authenticated;
CREATE FUNCTION public.start_program_tracking(text,text,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.start_program_tracking(text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.start_program_tracking(text,text,text) TO authenticated;
CREATE FUNCTION public.start_workset_direct_chat(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.start_workset_direct_chat(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.start_workset_direct_chat(uuid) TO authenticated;
CREATE FUNCTION public.start_workset_group_chat(text,uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.start_workset_group_chat(text,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.start_workset_group_chat(text,uuid[]) TO authenticated;
CREATE FUNCTION public.start_workset_program_chat(uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.start_workset_program_chat(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.start_workset_program_chat(uuid) TO authenticated;
CREATE FUNCTION public.update_my_training_session(uuid,text,jsonb,numeric,numeric,numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Synthetic non-admin stub, not callable in validation'; END $$;
REVOKE ALL ON FUNCTION public.update_my_training_session(uuid,text,jsonb,numeric,numeric,numeric) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.update_my_training_session(uuid,text,jsonb,numeric,numeric,numeric) TO authenticated;
CREATE FUNCTION public.workset_authorize_final_erasure(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_authorize_final_erasure(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_capture_deletion_receipt(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_capture_deletion_receipt(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_check_device_erasure_receipt(text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_check_device_erasure_receipt(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_claim_deletion_notice() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_claim_deletion_notice() FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_complete_deletion_and_notice(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_complete_deletion_and_notice(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_deletion_allow_attempt(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_deletion_allow_attempt(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_deletion_claim() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_deletion_claim() FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_deletion_request_for_session(uuid,uuid,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_deletion_request_for_session(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_deletion_request(uuid,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_deletion_request(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_deletion_session_valid(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_deletion_session_valid(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_deletion_worker(uuid,uuid,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_deletion_worker(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_erasure_inventory(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_erasure_inventory(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_finish_deletion_notice(uuid,uuid,text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_finish_deletion_notice(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_prepare_shared_erasure(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_prepare_shared_erasure(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_prune_device_erasure_receipts() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_prune_device_erasure_receipts() FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_register_device_erasure_receipt(text,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_register_device_erasure_receipt(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_scrub_erasure_actor_refs(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_scrub_erasure_actor_refs(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.workset_verify_erasure_references(uuid,uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RAISE EXCEPTION 'Dormant synthetic stub'; END $$;
REVOKE ALL ON FUNCTION public.workset_verify_erasure_references(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
SET check_function_bodies=true;
-- Synthetic principals/records for functional probes only.
INSERT INTO auth.users(id,email,created_at) VALUES ('a0000000-0000-4000-8000-000000000001','admin@example.invalid',now()),('a0000000-0000-4000-8000-000000000002','member@example.invalid',now()),('a0000000-0000-4000-8000-000000000003','peer@example.invalid',now());
INSERT INTO public.admin_users(user_id,username) VALUES ('a0000000-0000-4000-8000-000000000001','Synthetic admin');
INSERT INTO public.profiles(id,display_name,current_week) SELECT id,'Synthetic',1 FROM auth.users;
INSERT INTO public.training_sessions(id,user_id,title,workout,total_volume,completed_at) VALUES ('a0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000002','Synthetic workout','{}',20,now()),('a0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Synthetic peer workout','{}',30,now());
