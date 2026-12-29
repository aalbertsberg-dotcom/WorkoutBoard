-- Disposable supplement to frozen High and Medium fixtures; no live data.
set search_path=public;
create table public."planned_workouts"(
 "id" uuid default gen_random_uuid() not null,
 "user_id" uuid not null,
 "scheduled_date" date not null,
 "title" text not null,
 "source_program_id" uuid,
 "source_program_name" text,
 "source_week" integer,
 "source_day" text,
 "workout" jsonb default '{}'::jsonb not null,
 "status" text default 'planned'::text not null,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null
);
create table public."program_library"(
 "id" uuid default gen_random_uuid() not null,
 "owner_user_id" uuid,
 "slug" text,
 "name" text not null,
 "description" text,
 "source_type" text default 'manual'::text not null,
 "source_url" text,
 "visibility" text default 'private'::text not null,
 "status" text default 'draft'::text not null,
 "weeks_count" integer,
 "plan" jsonb default '{}'::jsonb not null,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null
);
alter table public."training_sessions" add column "legacy_log_id" uuid;
alter table public."training_sessions" add column "user_id" uuid not null;
alter table public."training_sessions" add column "planned_workout_id" uuid;
alter table public."training_sessions" add column "shared_session_id" uuid;
alter table public."training_sessions" add column "title" text not null;
alter table public."training_sessions" add column "program" text;
alter table public."training_sessions" add column "source_program_id" uuid;
alter table public."training_sessions" add column "week" integer;
alter table public."training_sessions" add column "primary_lift" text;
alter table public."training_sessions" add column "session_date" date default CURRENT_DATE not null;
alter table public."training_sessions" add column "workout" jsonb default '{}'::jsonb not null;
alter table public."training_sessions" add column "total_volume" numeric default 0 not null;
alter table public."training_sessions" add column "estimated_1rm" numeric;
alter table public."training_sessions" add column "bodyweight" numeric;
alter table public."training_sessions" add column "started_at" timestamp with time zone;
alter table public."training_sessions" add column "completed_at" timestamp with time zone;
alter table public."training_sessions" add column "created_at" timestamp with time zone default now() not null;
alter table public."training_sessions" add column "updated_at" timestamp with time zone default now() not null;
alter table public.training_sessions alter column id set default gen_random_uuid();
create table public."workout_logs"(
 "id" uuid default gen_random_uuid() not null,
 "user_id" uuid not null,
 "program" text default '12 Week Andy Hybrid'::text not null,
 "week" integer not null,
 "lift" text not null,
 "workout_date" date default CURRENT_DATE not null,
 "workout" jsonb default '{}'::jsonb not null,
 "completed_at" timestamp with time zone,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null
);
create table public."workset_wod_templates"(
 "id" uuid default gen_random_uuid() not null,
 "user_id" uuid not null,
 "title" text not null,
 "format" text not null,
 "minutes" integer,
 "steps" text[] not null,
 "status" text default 'private'::text not null,
 "created_at" timestamp with time zone default now() not null,
 "reviewed_at" timestamp with time zone
);
drop table workset_moderation_private."social_restrictions";
create table workset_moderation_private."social_restrictions"(
 "user_id" uuid not null,
 "report_id" uuid,
 "expires_at" timestamp with time zone not null,
 "imposed_by" uuid
);
drop table workset_moderation_private."text_rules";
create table workset_moderation_private."text_rules"(
 "phrase" text not null
);
alter table public."planned_workouts" add constraint "planned_workouts_pkey" PRIMARY KEY (id);
alter table public."planned_workouts" add constraint "planned_workouts_status_check" CHECK ((status = ANY (ARRAY['planned'::text, 'started'::text, 'completed'::text, 'skipped'::text])));
alter table public."program_library" add constraint "program_library_pkey" PRIMARY KEY (id);
alter table public."program_library" add constraint "program_library_slug_key" UNIQUE (slug);
alter table public."program_library" add constraint "program_library_source_type_check" CHECK ((source_type = ANY (ARRAY['system'::text, 'manual'::text, 'url'::text])));
alter table public."program_library" add constraint "program_library_status_check" CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'archived'::text, 'pending_import'::text])));
alter table public."program_library" add constraint "program_library_visibility_check" CHECK ((visibility = ANY (ARRAY['private'::text, 'community'::text, 'system'::text])));
alter table public."training_sessions" add constraint "training_sessions_legacy_log_id_key" UNIQUE (legacy_log_id);
alter table public."workout_logs" add constraint "workout_logs_lift_check" CHECK ((lift = ANY (ARRAY['Squat'::text, 'Bench'::text, 'Deadlift'::text, 'Press'::text])));
alter table public."workout_logs" add constraint "workout_logs_pkey" PRIMARY KEY (id);
alter table public."workout_logs" add constraint "workout_logs_user_id_program_week_lift_key" UNIQUE (user_id, program, week, lift);
alter table public."workout_logs" add constraint "workout_logs_week_check" CHECK (((week >= 1) AND (week <= 12)));
alter table public."workset_wod_templates" add constraint "workset_wod_templates_format_check" CHECK ((format = ANY (ARRAY['AMRAP'::text, 'EMOM'::text, 'For time'::text, 'Strength'::text, 'Intervals'::text, 'Other'::text])));
alter table public."workset_wod_templates" add constraint "workset_wod_templates_minutes_check" CHECK (((minutes >= 1) AND (minutes <= 240)));
alter table public."workset_wod_templates" add constraint "workset_wod_templates_pkey" PRIMARY KEY (id);
alter table public."workset_wod_templates" add constraint "workset_wod_templates_status_check" CHECK ((status = ANY (ARRAY['private'::text, 'pending'::text, 'approved'::text, 'rejected'::text])));
alter table public."workset_wod_templates" add constraint "workset_wod_templates_steps_check" CHECK ((((cardinality(steps) >= 1) AND (cardinality(steps) <= 40)) AND (array_position(steps, NULL::text) IS NULL) AND (char_length(array_to_string(steps, '
'::text)) <= 6000)));
alter table public."workset_wod_templates" add constraint "workset_wod_templates_title_check" CHECK (((char_length(btrim(title)) >= 1) AND (char_length(btrim(title)) <= 100)));
alter table workset_moderation_private."social_restrictions" add constraint "social_restrictions_pkey" PRIMARY KEY (user_id);
alter table workset_moderation_private."text_rules" add constraint "text_rules_phrase_check" CHECK (((char_length(phrase) >= 3) AND (char_length(phrase) <= 100)));
alter table workset_moderation_private."text_rules" add constraint "text_rules_phrase_check1" CHECK ((phrase = lower(btrim(phrase))));
alter table workset_moderation_private."text_rules" add constraint "text_rules_pkey" PRIMARY KEY (phrase);
alter table public."planned_workouts" add constraint "planned_workouts_source_program_id_fkey" FOREIGN KEY (source_program_id) REFERENCES program_library(id) ON DELETE SET NULL;
alter table public."planned_workouts" add constraint "planned_workouts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."program_library" add constraint "program_library_owner_user_id_fkey" FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."training_sessions" add constraint "training_sessions_legacy_log_id_fkey" FOREIGN KEY (legacy_log_id) REFERENCES workout_logs(id) ON DELETE SET NULL;
alter table public."training_sessions" add constraint "training_sessions_planned_workout_id_fkey" FOREIGN KEY (planned_workout_id) REFERENCES planned_workouts(id) ON DELETE SET NULL;
alter table public."training_sessions" add constraint "training_sessions_shared_session_id_fkey" FOREIGN KEY (shared_session_id) REFERENCES shared_sessions(id) ON DELETE SET NULL;
alter table public."training_sessions" add constraint "training_sessions_source_program_id_fkey" FOREIGN KEY (source_program_id) REFERENCES program_library(id) ON DELETE SET NULL;
alter table public."training_sessions" add constraint "training_sessions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."workout_logs" add constraint "workout_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."workset_wod_templates" add constraint "workset_wod_templates_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table workset_moderation_private."social_restrictions" add constraint "social_restrictions_imposed_by_fkey" FOREIGN KEY (imposed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table workset_moderation_private."social_restrictions" add constraint "social_restrictions_report_id_fkey" FOREIGN KEY (report_id) REFERENCES workset_content_reports(id) ON DELETE SET NULL;
alter table workset_moderation_private."social_restrictions" add constraint "social_restrictions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
set check_function_bodies=off;
-- Installed MD5 a3bfba28fc572912e09671ff5c85c7bb
CREATE OR REPLACE FUNCTION app_private.sync_program_group_completion()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  item record;
  recap uuid;
  matched_name text := coalesce(nullif(trim(new.program),''),nullif(trim(new.workout->>'program'),''),'');
  other_name text := coalesce(nullif(trim(new.workout->>'program'),''),nullif(trim(new.workout#>>'{shared_meta,program_name}'),''),'');
  this_week integer := coalesce(new.week,1);
  this_key text := lower(trim(regexp_replace(
    case when coalesce(new.primary_lift,'') like 'Together:%'
      then coalesce(nullif(new.title,''),'Workout')
      else coalesce(nullif(new.primary_lift,''),nullif(new.title,''),'Workout') end,
    '[[:space:]]+day$', '', 'i')));
begin
  if new.completed_at is null or this_week<1 or this_week>52 then return new; end if;
  for item in
    select m.group_id,m.display_name
    from public.program_group_members m
    join public.program_groups g on g.id=m.group_id
    where m.user_id=new.user_id and m.share_workouts
      and (lower(trim(g.program_name))=lower(matched_name)
        or lower(trim(g.program_name))=lower(other_name))
  loop
    insert into public.program_group_posts(group_id,week,workout_key,title,first_completed_at,updated_at)
    values(item.group_id,this_week,this_key,coalesce(nullif(new.title,''),'Completed workout'),new.completed_at,new.completed_at)
    on conflict(group_id,week,workout_key) do update
      set updated_at=greatest(public.program_group_posts.updated_at,excluded.updated_at)
    returning id into recap;
    insert into public.program_group_results(post_id,user_id,training_session_id,display_name,total_volume,estimated_1rm,completed_at)
    values(recap,new.user_id,new.id,item.display_name,coalesce(new.total_volume,0),new.estimated_1rm,new.completed_at)
    on conflict(post_id,user_id) do update
      set training_session_id=excluded.training_session_id,
          display_name=excluded.display_name,
          total_volume=excluded.total_volume,
          estimated_1rm=excluded.estimated_1rm,
          completed_at=excluded.completed_at
      where public.program_group_results.completed_at<=excluded.completed_at;
  end loop;
  return new;
end;
$function$;
revoke all on function app_private.sync_program_group_completion() from public,anon,authenticated,service_role;
-- Installed MD5 41d590d6590ed68c6544e57a12c555b2
CREATE OR REPLACE FUNCTION public.workset_complete_workout(p_plan jsonb, p_plan_base jsonb, p_session jsonb, p_shared jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 actor uuid:=auth.uid();
 p public.planned_workouts; s public.training_sessions; r public.session_results;
 old_plan public.planned_workouts; old_session public.training_sessions; old_shared public.session_results;
 has_plan boolean; has_session boolean; has_shared boolean;
begin
 p:=jsonb_populate_record(null::public.planned_workouts,p_plan);
 s:=jsonb_populate_record(null::public.training_sessions,p_session);
 if p_shared is not null then r:=jsonb_populate_record(null::public.session_results,p_shared);end if;
 if actor is null or p.user_id is distinct from actor or s.user_id is distinct from actor
  or p.id is null or s.id is null or s.planned_workout_id is distinct from p.id
  or p.status is distinct from 'completed' or s.completed_at is null
  or p.updated_at is null or s.updated_at is null or s.legacy_log_id is not null
  or p.workout is distinct from s.workout or p.scheduled_date is distinct from s.session_date
  or (p_shared is null and s.shared_session_id is not null)
  or (p_shared is not null and (r.user_id is distinct from actor or r.session_id is null
   or r.session_id is distinct from s.shared_session_id or r.updated_at is null
   or r.completed_at is distinct from s.completed_at)) then
  raise exception 'Invalid completion identity' using errcode='42501';
 end if;
 -- Serialize completion calls for this account/plan. Row locks and unique
 -- constraints also protect against older clients writing concurrently.
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||p.id::text,0));
 select * into old_plan from public.planned_workouts where id=p.id and user_id=actor for update;
 has_plan:=found;
 select * into old_session from public.training_sessions where user_id=actor and planned_workout_id=p.id for update;
 has_session:=found;
 if p_shared is not null then
  select * into old_shared from public.session_results where session_id=r.session_id and user_id=actor for update;
  has_shared:=found;
 else has_shared:=false;end if;
 -- Typed comparisons preserve PostgreSQL timestamp precision and normalize
 -- JSON property order. An exact previously committed request is idempotent.
 if has_plan and old_plan is not distinct from p and has_session and old_session is not distinct from s
  and (p_shared is null or (has_shared and old_shared is not distinct from r)) then
  return jsonb_build_object('committed',true,'session_id',s.id);
 end if;
 if has_session or has_shared then raise exception 'Completion already exists; review versions' using errcode='40001';end if;
 if has_plan then
  if old_plan.status not in ('planned','started') or p_plan_base->>'kind' is distinct from 'update'
   or old_plan.updated_at is distinct from (p_plan_base->>'updatedAt')::timestamptz
   or old_plan.title is distinct from p.title or old_plan.scheduled_date is distinct from p.scheduled_date
   or old_plan.created_at is distinct from p.created_at
   or old_plan.source_program_id is distinct from p.source_program_id
   or old_plan.source_program_name is distinct from p.source_program_name
   or old_plan.source_week is distinct from p.source_week or old_plan.source_day is distinct from p.source_day then
   raise exception 'Plan changed; review versions' using errcode='40001';
  end if;
  update public.planned_workouts set status=p.status,workout=p.workout,updated_at=p.updated_at
   where id=p.id and user_id=actor and updated_at=old_plan.updated_at;
  if not found then raise exception 'Plan update not confirmed' using errcode='40001';end if;
 else
  if p_plan_base->>'kind' is distinct from 'insert' then raise exception 'Plan missing; review versions' using errcode='40001';end if;
  insert into public.planned_workouts select (p).*;
 end if;
 insert into public.training_sessions select (s).*;
 if p_shared is not null then insert into public.session_results select (r).*;end if;
 return jsonb_build_object('committed',true,'session_id',s.id);
end
$function$;
revoke all on function public.workset_complete_workout(p_plan jsonb, p_plan_base jsonb, p_session jsonb, p_shared jsonb) from public,anon,authenticated,service_role;
grant execute on function public.workset_complete_workout(p_plan jsonb, p_plan_base jsonb, p_session jsonb, p_shared jsonb) to authenticated;
-- Installed MD5 530f7fe77b5216654c43557a395f27b4
CREATE OR REPLACE FUNCTION public.workset_restrict_reported_member(p_report uuid, p_days integer, p_expected_user uuid)
 RETURNS timestamp with time zone
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select workset_moderation_private.restrict_reported_member(p_report,p_days,p_expected_user)
$function$;
revoke all on function public.workset_restrict_reported_member(p_report uuid, p_days integer, p_expected_user uuid) from public,anon,authenticated,service_role;
grant execute on function public.workset_restrict_reported_member(p_report uuid, p_days integer, p_expected_user uuid) to authenticated;
-- Installed MD5 6979bffadf6d9861cf6225ba73b27c43
CREATE OR REPLACE FUNCTION public.workset_save_classic_workout(p_log jsonb, p_base jsonb, p_history jsonb, p_shared jsonb DEFAULT NULL::jsonb, p_restart_after timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); w public.workout_logs; h public.training_sessions; r public.session_results;
 old_w public.workout_logs; old_h public.training_sessions; old_r public.session_results;
 has_w boolean; has_h boolean; has_r boolean; restart boolean:=false;
begin
 w:=jsonb_populate_record(null::public.workout_logs,p_log);
 h:=jsonb_populate_record(null::public.training_sessions,p_history);
 if p_shared is not null then r:=jsonb_populate_record(null::public.session_results,p_shared);end if;
 if actor is null or w.user_id is distinct from actor or h.user_id is distinct from actor
 or w.program is null or w.week is null or w.lift is null or w.updated_at is null
 or h.updated_at is distinct from w.updated_at or h.workout is distinct from w.workout
 or h.program is distinct from w.program or h.week is distinct from w.week or h.primary_lift is distinct from w.lift
 or h.session_date is distinct from w.workout_date or h.completed_at is distinct from w.completed_at
 or h.planned_workout_id is not null or h.legacy_log_id is not null
 or (p_shared is null and h.shared_session_id is not null)
 or (p_shared is not null and (r.user_id is distinct from actor or r.session_id is null or r.session_id is distinct from h.shared_session_id
 or r.updated_at is distinct from w.updated_at or r.completed_at is distinct from w.completed_at)) then
 raise exception 'Invalid classic workout identity' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||w.program||':'||w.week::text||':'||w.lift,0));
 select * into old_w from public.workout_logs where user_id=actor and program=w.program and week=w.week and lift=w.lift for update;has_w:=found;
 if has_w then
  select * into old_h from public.training_sessions where legacy_log_id=old_w.id and user_id=actor for update;has_h:=found;
  -- A verified revision must refer to the exact original record.
  if p_base->>'kind' is distinct from 'update' or old_w.updated_at is distinct from (p_base->>'updatedAt')::timestamptz or old_w.id::text is distinct from p_base->>'id' then
    raise exception 'Classic workout changed; local draft retained' using errcode='40001';end if;
  restart:=old_w.completed_at is not null and p_restart_after is not null and old_w.completed_at<p_restart_after;
  if old_w.completed_at is not null and not restart then raise exception 'Completed history must use the correction editor' using errcode='40001';end if;
  if has_h and (old_h.updated_at is distinct from old_w.updated_at or (old_h.completed_at is not null and not restart)) then
    raise exception 'Classic history changed; local draft retained' using errcode='40001';end if;
 else
  has_h:=false;
  if p_base->>'kind' is distinct from 'insert' then raise exception 'Classic workout missing; local draft retained' using errcode='40001';end if;
 end if;
 if p_shared is not null then
  select * into old_r from public.session_results where session_id=r.session_id and user_id=actor for update;has_r:=found;
  if has_r and (not has_w or old_r.updated_at is distinct from old_w.updated_at or old_r.completed_at is not null) then
    raise exception 'Shared result changed; local draft retained' using errcode='40001';end if;
 else has_r:=false;end if;
 if has_w then
  if restart and has_h then
   update public.training_sessions set legacy_log_id=null where id=old_h.id and user_id=actor;
   has_h:=false;
  end if;
  update public.workout_logs set workout=w.workout,workout_date=w.workout_date,completed_at=w.completed_at,updated_at=w.updated_at
   where id=old_w.id and user_id=actor returning * into w;
 else
  w.id:=coalesce(w.id,gen_random_uuid());w.created_at:=coalesce(w.created_at,w.updated_at);
  insert into public.workout_logs select (w).* returning * into w;
 end if;
 h.legacy_log_id:=w.id;
 if has_h then
  update public.training_sessions set shared_session_id=h.shared_session_id,title=h.title,program=h.program,week=h.week,primary_lift=h.primary_lift,
   session_date=h.session_date,workout=h.workout,total_volume=h.total_volume,estimated_1rm=h.estimated_1rm,bodyweight=h.bodyweight,
   completed_at=h.completed_at,updated_at=h.updated_at where id=old_h.id and user_id=actor returning * into h;
 else
  h.id:=coalesce(h.id,gen_random_uuid());h.created_at:=coalesce(h.created_at,w.updated_at);h.started_at:=coalesce(h.started_at,w.created_at);
  insert into public.training_sessions select (h).* returning * into h;
 end if;
 if p_shared is not null then
  if has_r then update public.session_results set workout=r.workout,total_volume=r.total_volume,estimated_1rm=r.estimated_1rm,completed_at=r.completed_at,updated_at=r.updated_at where session_id=r.session_id and user_id=actor;
  else insert into public.session_results select (r).*;end if;
 end if;
 return jsonb_build_object('log',to_jsonb(w),'session',to_jsonb(h));
end
$function$;
revoke all on function public.workset_save_classic_workout(p_log jsonb, p_base jsonb, p_history jsonb, p_shared jsonb, p_restart_after timestamp with time zone) from public,anon,authenticated,service_role;
grant execute on function public.workset_save_classic_workout(p_log jsonb, p_base jsonb, p_history jsonb, p_shared jsonb, p_restart_after timestamp with time zone) to authenticated;
-- Installed MD5 30ddbdc9f8fe39963f8cc920c3a4fd2e
CREATE OR REPLACE FUNCTION workset_moderation_private.guard_wod_template()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare step text;
begin
 if tg_op='INSERT' then
  if new.user_id is distinct from auth.uid() or new.status not in ('private','pending') then
   raise exception 'Invalid workout submission' using errcode='42501';
  end if;
  new.reviewed_at:=null;
 elsif tg_op='UPDATE' then
  if not public.is_workout_admin() or not workset_deletion_gate.current_email_verified()
   or not ((old.status='pending' and new.status in ('approved','rejected')) or (old.status='approved' and new.status='rejected')) then
   raise exception 'Only an administrator can approve or remove submitted workouts' using errcode='42501';
  end if;
  if (new.user_id,new.title,new.format,new.minutes,new.steps,new.created_at,new.id)
    is distinct from (old.user_id,old.title,old.format,old.minutes,old.steps,old.created_at,old.id) then
   raise exception 'Review cannot change submitted workout text' using errcode='42501';
  end if;
  new.reviewed_at:=now();
 end if;
 foreach step in array new.steps loop
  if char_length(btrim(step)) not between 1 and 200 then raise exception 'Invalid workout instruction' using errcode='22023'; end if;
 end loop;
 if new.status in ('pending','approved') then
  perform workset_moderation_private.assert_shareable_text(new.title||' '||array_to_string(new.steps,' '));
 end if;
 return new;
end $function$;
revoke all on function workset_moderation_private.guard_wod_template() from public,anon,authenticated,service_role;
-- Installed MD5 7a0fd6cdbb6bd8bce6178e3982ad2b4f
CREATE OR REPLACE FUNCTION workset_moderation_private.restrict_reported_member(p_report uuid, p_days integer, p_expected_user uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); subject uuid; until_time timestamptz;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_days is null or p_days not in (0,1,7,30) then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select reported_user_id into subject from public.workset_content_reports where id=p_report and status='removed' for update;
 if not found or subject=caller then raise exception 'Resolved removal report required' using errcode='22023';end if;
 if p_days=0 then
  delete from workset_moderation_private.social_restrictions where user_id=subject;
  return now();
 end if;
 until_time:=now()+make_interval(days=>p_days);
 insert into workset_moderation_private.social_restrictions values(subject,p_report,until_time,caller)
 on conflict(user_id) do update set expires_at=greatest(workset_moderation_private.social_restrictions.expires_at,excluded.expires_at),report_id=excluded.report_id,imposed_by=excluded.imposed_by
 returning expires_at into until_time;
 return until_time;
end
$function$;
revoke all on function workset_moderation_private.restrict_reported_member(p_report uuid, p_days integer, p_expected_user uuid) from public,anon,authenticated,service_role;
grant execute on function workset_moderation_private.restrict_reported_member(p_report uuid, p_days integer, p_expected_user uuid) to authenticated;
CREATE OR REPLACE FUNCTION workset_moderation_private.wod_visible(p_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 select (select workset_deletion_gate.current_account_active())
 and (select workset_deletion_gate.current_email_verified())
 and exists(select 1 from public.workset_wod_templates w where w.id=p_id and w.status='approved'
 and not workset_block_private.pair_blocked(auth.uid(),w.user_id)
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=w.user_id and d.status<>'active'))
$function$;
revoke all on function workset_moderation_private.wod_visible(uuid) from public,anon,authenticated,service_role;
grant execute on function workset_moderation_private.wod_visible(uuid) to authenticated;
set check_function_bodies=on;
alter table public."planned_workouts" enable row level security;
revoke all on public."planned_workouts" from public,anon,authenticated,service_role;
grant INSERT on public."planned_workouts" to authenticated;
grant SELECT on public."planned_workouts" to authenticated;
grant UPDATE on public."planned_workouts" to authenticated;
grant DELETE on public."planned_workouts" to authenticated;
create policy "planned_workouts_admin_all" on public."planned_workouts" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "planned_workouts_own" on public."planned_workouts" as PERMISSIVE for ALL to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy "workset_active_account_gate" on public."planned_workouts" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
alter table public."program_library" enable row level security;
revoke all on public."program_library" from public,anon,authenticated,service_role;
grant INSERT on public."program_library" to authenticated;
grant SELECT on public."program_library" to authenticated;
grant UPDATE on public."program_library" to authenticated;
grant DELETE on public."program_library" to authenticated;
create policy "program_library_admin_all" on public."program_library" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "program_library_delete" on public."program_library" as PERMISSIVE for DELETE to authenticated using ((owner_user_id = auth.uid()));
create policy "program_library_insert" on public."program_library" as PERMISSIVE for INSERT to authenticated with check ((owner_user_id = auth.uid()));
create policy "program_library_select" on public."program_library" as PERMISSIVE for SELECT to authenticated using (((visibility = ANY (ARRAY['system'::text, 'community'::text])) OR (owner_user_id = auth.uid())));
create policy "program_library_update" on public."program_library" as PERMISSIVE for UPDATE to authenticated using ((owner_user_id = auth.uid())) with check ((owner_user_id = auth.uid()));
create policy "workset_active_account_gate" on public."program_library" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_program_sharing" on public."program_library" as RESTRICTIVE for ALL to authenticated using ((( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) OR (visibility = 'system'::text) OR ((owner_user_id = auth.uid()) AND (visibility = 'private'::text)))) with check ((( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) OR ((owner_user_id = auth.uid()) AND (visibility = 'private'::text))));
alter table public."training_sessions" enable row level security;
revoke all on public."training_sessions" from public,anon,authenticated,service_role;
grant INSERT on public."training_sessions" to authenticated;
grant SELECT on public."training_sessions" to authenticated;
grant UPDATE on public."training_sessions" to authenticated;
grant DELETE on public."training_sessions" to authenticated;
create policy "training_sessions_admin_all" on public."training_sessions" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "training_sessions_own" on public."training_sessions" as PERMISSIVE for ALL to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy "workset_active_account_gate" on public."training_sessions" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_shared_training" on public."training_sessions" as RESTRICTIVE for ALL to authenticated using ((( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) OR ((user_id = auth.uid()) AND (shared_session_id IS NULL)))) with check ((( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) OR ((user_id = auth.uid()) AND (shared_session_id IS NULL))));
CREATE TRIGGER trg_program_group_completion AFTER INSERT OR UPDATE OF completed_at, total_volume, estimated_1rm, program, week, primary_lift, workout ON public.training_sessions FOR EACH ROW EXECUTE FUNCTION app_private.sync_program_group_completion();
alter table public."workout_logs" enable row level security;
revoke all on public."workout_logs" from public,anon,authenticated,service_role;
grant INSERT on public."workout_logs" to authenticated;
grant SELECT on public."workout_logs" to authenticated;
grant UPDATE on public."workout_logs" to authenticated;
grant DELETE on public."workout_logs" to authenticated;
create policy "workout_logs_admin_all" on public."workout_logs" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "workout_logs_own_rows" on public."workout_logs" as PERMISSIVE for ALL to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy "workset_active_account_gate" on public."workout_logs" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
alter table public."workset_wod_templates" enable row level security;
revoke all on public."workset_wod_templates" from public,anon,authenticated,service_role;
grant SELECT on public."workset_wod_templates" to authenticated;
grant DELETE on public."workset_wod_templates" to authenticated;
create policy "workset_wod_active_gate" on public."workset_wod_templates" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_wod_insert" on public."workset_wod_templates" as PERMISSIVE for INSERT to authenticated with check (((user_id = ( SELECT auth.uid() AS uid)) AND ((status = 'private'::text) OR ((status = 'pending'::text) AND ( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)))));
create policy "workset_wod_owner_remove" on public."workset_wod_templates" as PERMISSIVE for DELETE to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "workset_wod_review" on public."workset_wod_templates" as PERMISSIVE for UPDATE to authenticated using (((status = ANY (ARRAY['pending'::text, 'approved'::text])) AND ( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) AND ( SELECT is_workout_admin() AS is_workout_admin))) with check (((status = ANY (ARRAY['approved'::text, 'rejected'::text])) AND ( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) AND ( SELECT is_workout_admin() AS is_workout_admin)));
create policy "workset_wod_select" on public."workset_wod_templates" as PERMISSIVE for SELECT to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) OR ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])) AND ( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) AND ( SELECT is_workout_admin() AS is_workout_admin)) OR ((status = 'approved'::text) AND workset_moderation_private.wod_visible(id))));
CREATE TRIGGER workset_guard_wod_template BEFORE INSERT OR UPDATE ON public.workset_wod_templates FOR EACH ROW EXECUTE FUNCTION workset_moderation_private.guard_wod_template();
alter table workset_moderation_private."social_restrictions" enable row level security;
revoke all on workset_moderation_private."social_restrictions" from public,anon,authenticated,service_role;
alter table workset_moderation_private."text_rules" enable row level security;
revoke all on workset_moderation_private."text_rules" from public,anon,authenticated,service_role;

do $fingerprints$ begin
 if (select md5(prosrc) from pg_proc where oid='app_private.sync_program_group_completion()'::regprocedure) is distinct from 'a3bfba28fc572912e09671ff5c85c7bb' then raise exception 'Fixture body drift: sync_program_group_completion';end if;
 if (select md5(prosrc) from pg_proc where oid='public.workset_complete_workout(jsonb, jsonb, jsonb, jsonb)'::regprocedure) is distinct from '41d590d6590ed68c6544e57a12c555b2' then raise exception 'Fixture body drift: workset_complete_workout';end if;
 if (select md5(prosrc) from pg_proc where oid='public.workset_restrict_reported_member(uuid, integer, uuid)'::regprocedure) is distinct from '530f7fe77b5216654c43557a395f27b4' then raise exception 'Fixture body drift: workset_restrict_reported_member';end if;
 if (select md5(prosrc) from pg_proc where oid='public.workset_save_classic_workout(jsonb, jsonb, jsonb, jsonb, timestamp with time zone)'::regprocedure) is distinct from '6979bffadf6d9861cf6225ba73b27c43' then raise exception 'Fixture body drift: workset_save_classic_workout';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.guard_wod_template()'::regprocedure) is distinct from '30ddbdc9f8fe39963f8cc920c3a4fd2e' then raise exception 'Fixture body drift: guard_wod_template';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.restrict_reported_member(uuid, integer, uuid)'::regprocedure) is distinct from '7a0fd6cdbb6bd8bce6178e3982ad2b4f' then raise exception 'Fixture body drift: restrict_reported_member';end if;
end $fingerprints$;

CREATE INDEX planned_workouts_user_date_idx ON public.planned_workouts USING btree (user_id, scheduled_date);
CREATE INDEX training_sessions_user_date_idx ON public.training_sessions USING btree (user_id, session_date DESC);
CREATE UNIQUE INDEX workset_training_owner_plan_unique ON public.training_sessions USING btree (user_id, planned_workout_id) WHERE (planned_workout_id IS NOT NULL);
CREATE INDEX workset_wod_owner_idx ON public.workset_wod_templates USING btree (user_id, created_at DESC);
CREATE INDEX workset_wod_status_idx ON public.workset_wod_templates USING btree (status, created_at DESC);

-- Installed column ACLs (table-level ACL intentionally SELECT/DELETE only).
grant insert(user_id,title,format,minutes,steps,status),update(status) on public.workset_wod_templates to authenticated;
do $wod_acl$ begin
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.wod_visible(uuid)'::regprocedure) is distinct from 'eee910db041a15e687a2d8cee9745dee' then raise exception 'WOD visibility drift';end if;
end $wod_acl$;

-- Installed identity status projection dependencies. Synthetic Auth fields
-- are nullable as in production. Only status/read paths are tested here.
alter table auth.users add column deleted_at timestamptz,add column banned_until timestamptz;
create schema workset_username_private;
revoke all on schema workset_username_private from public,anon,authenticated,service_role;
grant usage on schema workset_username_private to authenticated;
create table workset_username_private.handles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check(username~'^[a-z][a-z0-9_-]{2,23}$' and username!~'^guest($|[-_])' and username not in ('admin','support','workset')),
 created_at timestamptz not null default now(),lookup_window timestamptz not null default now(),
 lookup_count integer not null default 0 check(lookup_count>=0),changed_at timestamptz
);
alter table workset_username_private.handles enable row level security;
revoke all on workset_username_private.handles from public,anon,authenticated,service_role;
set check_function_bodies=off;
CREATE OR REPLACE FUNCTION public.workset_community_members(p_posts uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then raise exception 'Verified active account required' using errcode='42501';end if;
 if p_posts is null or cardinality(p_posts)>80 then raise exception 'Invalid post list' using errcode='22023';end if;
 select coalesce(jsonb_agg(workset_username_private.community_member(a.id,a.user_id,'status')),'[]'::jsonb) into result
 from public.community_activity a where a.id=any(p_posts);
 return result;
end$function$;
revoke all on function public.workset_community_members(p_posts uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.workset_community_members(p_posts uuid[]) to authenticated;
CREATE OR REPLACE FUNCTION public.workset_friend_identities(p_friendships uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or not workset_deletion_gate.current_account_active()
  or not workset_deletion_gate.current_email_verified() then raise exception 'Verified active account required' using errcode='42501';end if;
 if p_friendships is null or cardinality(p_friendships)>100 then raise exception 'Invalid friendship list' using errcode='22023';end if;
 select coalesce(jsonb_agg(identity) filter(where identity is not null),'[]'::jsonb)
 into result from (
  select workset_username_private.friend_identity(f.id) as identity
  from public.workset_friendships f where f.id=any(p_friendships)
  and f.status in ('pending','accepted')
  and (f.requester_user_id=auth.uid() or f.addressee_user_id=auth.uid())
 ) visible;
 return result;
end
$function$;
revoke all on function public.workset_friend_identities(p_friendships uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.workset_friend_identities(p_friendships uuid[]) to authenticated;
CREATE OR REPLACE FUNCTION workset_username_private.community_member(p_post uuid, p_peer uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); target uuid; own_name text; target_name text; target_display text; f public.workset_friendships%rowtype; state text; calls integer;
begin
 if actor is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then raise exception 'Verified active account required' using errcode='42501';end if;
 if p_action is null or p_action not in ('status','send','cancel','accept','decline','remove') then raise exception 'Invalid action' using errcode='22023';end if;
 select a.user_id into target from public.community_activity a where a.id=p_post and a.user_id=p_peer;
 if target is null or not workset_moderation_private.community_post_visible(p_post) then return jsonb_build_object('status','unavailable');end if;
 -- A visible post can still be reported or blocked when contact is restricted.
 -- Do not reveal the directory entry or permit friendship changes in this case.
 if not workset_username_private.eligible(actor) or not workset_username_private.eligible(target) then
  if p_action='status' then return jsonb_build_object('post_id',p_post,'user_id',target,'username',null,'status','unavailable');end if;
  return jsonb_build_object('status','unavailable');
 end if;
 if target=actor and p_action<>'status' then return jsonb_build_object('status','self');end if;
 -- The existing username sender locks its own handle row before the pair.
 -- Use the same order to avoid deadlocks. Never claim a handle for a peer.
 if p_action='send' then
  perform workset_username_private.ensure_handle();
  update workset_username_private.handles
   set lookup_count=case when lookup_window<=clock_timestamp()-interval '1 minute' then 1 else lookup_count+1 end,
       lookup_window=case when lookup_window<=clock_timestamp()-interval '1 minute' then clock_timestamp() else lookup_window end
   where user_id=actor and (lookup_window<=clock_timestamp()-interval '1 minute' or lookup_count<30)
   returning lookup_count into calls;
  if calls is null then return jsonb_build_object('status','rate_limited');end if;
 end if;
 if p_action<>'status' then
  perform workset_block_private.lock_pair(actor,target);
  if not workset_deletion_gate.current_account_active() or not workset_username_private.eligible(actor)
   or not workset_username_private.eligible(target) or workset_block_private.pair_blocked(actor,target)
   or not workset_moderation_private.community_post_visible(p_post)
   or not exists(select 1 from public.community_activity a where a.id=p_post and a.user_id=target)
  then return jsonb_build_object('status','unavailable');end if;
 end if;
 select h.username into target_name from workset_username_private.handles h where h.user_id=target;
 select coalesce(workset_username_private.safe_display_name(p.community_display_name),workset_username_private.safe_display_name(p.display_name)) into target_display from public.profiles p where p.id=target;
 if target=actor then return jsonb_build_object('post_id',p_post,'user_id',target,'username',target_name,'display_name',target_display,'status','self');end if;
 select * into f from public.workset_friendships
 where (requester_user_id=actor and addressee_user_id=target) or (requester_user_id=target and addressee_user_id=actor);
 if p_action='send' and f.id is null then
  select h.username into own_name from workset_username_private.handles h where h.user_id=actor;
  if own_name is null then return jsonb_build_object('status','unavailable');end if;
  -- No email lookup, no auto-accept on crossing requests. Use stable post owner.
  insert into public.workset_friendships(requester_user_id,addressee_user_id,requester_display_name,addressee_display_name)
   values(actor,target,'@'||own_name,coalesce('@'||target_name,'Community member')) on conflict do nothing;
 elsif p_action='cancel' and f.status='pending' and f.requester_user_id=actor then
  -- Resolve existing request notification via existing status-update trigger before removal.
  update public.workset_friendships set status='declined',responded_at=now() where id=f.id and requester_user_id=actor and status='pending';
  if found then delete from public.workset_friendships where id=f.id and requester_user_id=actor and status='declined';end if;
 elsif p_action in ('accept','decline') and f.status='pending' and f.addressee_user_id=actor then
  perform workset_username_private.respond(f.id,case when p_action='accept' then 'accepted' else 'declined' end);
 elsif p_action='remove' and f.status='accepted' then
  delete from public.workset_friendships where id=f.id and status='accepted' and (requester_user_id=actor or addressee_user_id=actor);
 end if;
 select * into f from public.workset_friendships
 where (requester_user_id=actor and addressee_user_id=target) or (requester_user_id=target and addressee_user_id=actor);
 state:=case when f.id is null then 'none' when f.status='accepted' then 'accepted' when f.status='declined' then 'declined'
 when f.requester_user_id=actor then 'outgoing' else 'incoming' end;
 return jsonb_build_object('post_id',p_post,'user_id',target,'username',target_name,'display_name',target_display,'status',state);
end$function$;
revoke all on function workset_username_private.community_member(p_post uuid, p_peer uuid, p_action text) from public,anon,authenticated,service_role;
grant execute on function workset_username_private.community_member(p_post uuid, p_peer uuid, p_action text) to authenticated;
CREATE OR REPLACE FUNCTION workset_username_private.eligible(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from auth.users u where u.id=p_user and u.is_anonymous is false
   and u.email is not null and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=statement_timestamp()))
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=p_user and d.status<>'active')
 and not exists(select 1 from workset_moderation_private.social_restrictions r where r.user_id=p_user and r.expires_at>statement_timestamp())
$function$;
revoke all on function workset_username_private.eligible(p_user uuid) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION workset_username_private.friend_identity(p_friendship uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); peer uuid; label text; handle text;
begin
 if actor is null or not workset_deletion_gate.current_account_active()
  or not workset_deletion_gate.current_email_verified()
  or not workset_username_private.eligible(actor) then return null;end if;
 select case when f.requester_user_id=actor then f.addressee_user_id else f.requester_user_id end
 into peer from public.workset_friendships f
 where f.id=p_friendship and f.status in ('pending','accepted')
 and (f.requester_user_id=actor or f.addressee_user_id=actor);
 if peer is null or peer=actor or workset_block_private.pair_blocked(actor,peer)
  or not workset_username_private.eligible(peer) then return null;end if;
 select workset_username_private.safe_display_name(p.display_name) into label from public.profiles p where p.id=peer;
 select h.username into handle from workset_username_private.handles h where h.user_id=peer;
 return jsonb_build_object('friendship_id',p_friendship,'user_id',peer,'display_name',label,'username',handle);
end
$function$;
revoke all on function workset_username_private.friend_identity(p_friendship uuid) from public,anon,authenticated,service_role;
grant execute on function workset_username_private.friend_identity(p_friendship uuid) to authenticated;
CREATE OR REPLACE FUNCTION workset_username_private.safe_display_name(p_name text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case when char_length(btrim(p_name)) between 1 and 80
  and position('@' in p_name)=0 and p_name !~ '[[:cntrl:]]'
  and btrim(p_name) !~* '^(member-[0-9a-f]{16}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|member|workset member|community member|unnamed user|you)$'
 then btrim(p_name) else null end
$function$;
revoke all on function workset_username_private.safe_display_name(p_name text) from public,anon,authenticated,service_role;
set check_function_bodies=on;
do $identity_hashes$ begin
 if (select md5(prosrc) from pg_proc where oid='public.workset_community_members(uuid[])'::regprocedure) is distinct from '396e0134198e3a4889af15b59af0afa4' then raise exception 'Identity fixture drift: workset_community_members';end if;
 if (select md5(prosrc) from pg_proc where oid='public.workset_friend_identities(uuid[])'::regprocedure) is distinct from 'a5e5c8e8c62b1a2f1c45d810a3c718b7' then raise exception 'Identity fixture drift: workset_friend_identities';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_username_private.community_member(uuid, uuid, text)'::regprocedure) is distinct from '4ce2b6853c33ff9cc50b1b6db83b0c35' then raise exception 'Identity fixture drift: community_member';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_username_private.eligible(uuid)'::regprocedure) is distinct from 'b8eb843bef30c41c563485ac608c5b33' then raise exception 'Identity fixture drift: eligible';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_username_private.friend_identity(uuid)'::regprocedure) is distinct from 'f06487d5ecc6755abb4ea307d1b3371c' then raise exception 'Identity fixture drift: friend_identity';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_username_private.safe_display_name(text)'::regprocedure) is distinct from '5baee8834eab3a72d5f6a39820364baf' then raise exception 'Identity fixture drift: safe_display_name';end if;
end $identity_hashes$;
