-- Isolated P3.3 medium supplement. Run AFTER frozen PR190 fixture and approved High candidate.
-- Exact catalog definitions; no live rows. Existing synthetic Auth and training FK shim reused.
set search_path=public;

create table public."community_activity"(
 "id" uuid default gen_random_uuid() not null,
 "user_id" uuid not null,
 "training_session_id" uuid,
 "display_name" text not null,
 "activity_date" date default CURRENT_DATE not null,
 "title" text not null,
 "summary" jsonb default '{}'::jsonb not null,
 "created_at" timestamp with time zone default now() not null
);

create table public."one_rep_max_history"(
 "id" bigint generated always as identity not null,
 "user_id" uuid not null,
 "lift" text not null,
 "old_value" numeric,
 "new_value" numeric,
 "changed_by" uuid,
 "change_source" text not null,
 "recorded_at" timestamp with time zone default now() not null
);

create table public."one_rep_maxes"(
 "user_id" uuid not null,
 "squat" numeric,
 "bench" numeric,
 "deadlift" numeric,
 "press" numeric,
 "updated_at" timestamp with time zone default now() not null
);

create table public."program_group_member_status"(
 "group_id" uuid not null,
 "user_id" uuid not null,
 "activity" text default 'not_tracking'::text not null,
 "week" integer,
 "day_number" integer,
 "workout_title" text,
 "completed_count" integer default 0 not null,
 "total_count" integer default 0 not null,
 "updated_at" timestamp with time zone default now() not null
);

create table public."workset_content_reports"(
 "id" uuid default gen_random_uuid() not null,
 "reporter_user_id" uuid not null,
 "reported_user_id" uuid not null,
 "content_kind" text not null,
 "content_id" uuid not null,
 "reason" text not null,
 "evidence" text not null,
 "status" text default 'pending'::text not null,
 "resolved_at" timestamp with time zone,
 "resolved_by" uuid,
 "created_at" timestamp with time zone default now() not null
);
alter table public."community_activity" add constraint "community_activity_pkey" PRIMARY KEY (id);
alter table public."community_activity" add constraint "community_activity_training_session_id_key" UNIQUE (training_session_id);
alter table public."one_rep_max_history" add constraint "one_rep_max_history_change_source_check" CHECK ((change_source = ANY (ARRAY['user'::text, 'admin'::text, 'server'::text, 'baseline'::text])));
alter table public."one_rep_max_history" add constraint "one_rep_max_history_lift_check" CHECK ((lift = ANY (ARRAY['Squat'::text, 'Bench'::text, 'Deadlift'::text, 'Press'::text])));
alter table public."one_rep_max_history" add constraint "one_rep_max_history_new_value_check" CHECK ((new_value >= (0)::numeric));
alter table public."one_rep_max_history" add constraint "one_rep_max_history_old_value_check" CHECK ((old_value >= (0)::numeric));
alter table public."one_rep_max_history" add constraint "one_rep_max_history_pkey" PRIMARY KEY (id);
alter table public."one_rep_maxes" add constraint "one_rep_maxes_pkey" PRIMARY KEY (user_id);
alter table public."program_group_member_status" add constraint "program_group_member_status_activity_check" CHECK ((activity = ANY (ARRAY['next'::text, 'started'::text, 'complete'::text, 'not_tracking'::text])));
alter table public."program_group_member_status" add constraint "program_group_member_status_check" CHECK ((total_count >= completed_count));
alter table public."program_group_member_status" add constraint "program_group_member_status_completed_count_check" CHECK ((completed_count >= 0));
alter table public."program_group_member_status" add constraint "program_group_member_status_day_number_check" CHECK (((day_number >= 1) AND (day_number <= 365)));
alter table public."program_group_member_status" add constraint "program_group_member_status_pkey" PRIMARY KEY (group_id, user_id);
alter table public."program_group_member_status" add constraint "program_group_member_status_week_check" CHECK (((week >= 1) AND (week <= 520)));
alter table public."program_group_member_status" add constraint "program_group_member_status_workout_title_check" CHECK ((char_length(workout_title) <= 160));
alter table public."workset_content_reports" add constraint "workset_content_reports_check" CHECK ((reporter_user_id <> reported_user_id));
alter table public."workset_content_reports" add constraint "workset_content_reports_content_kind_check" CHECK (((content_kind = ANY (ARRAY['message'::text, 'community_post'::text, 'user'::text])) AND ((content_kind <> 'user'::text) OR ((content_id = reported_user_id) AND (evidence = ''::text)))));
alter table public."workset_content_reports" add constraint "workset_content_reports_evidence_check" CHECK ((char_length(evidence) <= 2000));
alter table public."workset_content_reports" add constraint "workset_content_reports_pkey" PRIMARY KEY (id);
alter table public."workset_content_reports" add constraint "workset_content_reports_reason_check" CHECK ((reason = ANY (ARRAY['harassment'::text, 'spam'::text, 'inappropriate'::text, 'other'::text])));
alter table public."workset_content_reports" add constraint "workset_content_reports_reporter_user_id_content_kind_conte_key" UNIQUE (reporter_user_id, content_kind, content_id);
alter table public."workset_content_reports" add constraint "workset_content_reports_status_check" CHECK ((((content_kind = 'user'::text) AND (status = ANY (ARRAY['pending'::text, 'dismissed'::text, 'reviewed'::text]))) OR ((content_kind = ANY (ARRAY['message'::text, 'community_post'::text])) AND (status = ANY (ARRAY['pending'::text, 'dismissed'::text, 'removed'::text])))));
alter table public."community_activity" add constraint "community_activity_training_session_id_fkey" FOREIGN KEY (training_session_id) REFERENCES training_sessions(id) ON DELETE CASCADE;
alter table public."community_activity" add constraint "community_activity_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."one_rep_max_history" add constraint "one_rep_max_history_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."one_rep_maxes" add constraint "one_rep_maxes_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."program_group_member_status" add constraint "program_group_member_status_group_id_user_id_fkey" FOREIGN KEY (group_id, user_id) REFERENCES program_group_members(group_id, user_id) ON DELETE CASCADE;
alter table public."workset_content_reports" add constraint "workset_content_reports_reported_user_id_fkey" FOREIGN KEY (reported_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."workset_content_reports" add constraint "workset_content_reports_reporter_user_id_fkey" FOREIGN KEY (reporter_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."workset_content_reports" add constraint "workset_content_reports_resolved_by_fkey" FOREIGN KEY (resolved_by) REFERENCES auth.users(id) ON DELETE SET NULL;

set check_function_bodies=off;

-- Installed MD5 f600d66bc3a329667abc3288826e4b4e
CREATE OR REPLACE FUNCTION app_private.audit_one_rep_max_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  lift_name text;
  old_weight numeric;
  new_weight numeric;
  actor uuid := auth.uid();
  source_name text;
begin
  source_name := case
    when actor is null then 'server'
    when actor = new.user_id then 'user'
    else 'admin'
  end;
  for lift_name in select unnest(array['Squat','Bench','Deadlift','Press']) loop
    new_weight := case lift_name
      when 'Squat' then new.squat when 'Bench' then new.bench
      when 'Deadlift' then new.deadlift when 'Press' then new.press end;
    old_weight := null;
    if tg_op = 'UPDATE' then
      old_weight := case lift_name
        when 'Squat' then old.squat when 'Bench' then old.bench
        when 'Deadlift' then old.deadlift when 'Press' then old.press end;
    end if;
    if old_weight is distinct from new_weight then
      insert into public.one_rep_max_history (
        user_id,lift,old_value,new_value,changed_by,change_source
      ) values (new.user_id,lift_name,old_weight,new_weight,actor,source_name);
    end if;
  end loop;
  return new;
end;
$function$;
revoke all on function app_private.audit_one_rep_max_change() from public,anon,authenticated,service_role;

-- Installed MD5 b5d0c14ea54afacedccc4f5bd3eb4f70
CREATE OR REPLACE FUNCTION public.shared_session_one_rep_maxes(target_session uuid)
 RETURNS TABLE(user_id uuid, display_name text, squat numeric, bench numeric, deadlift numeric, press numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (public.is_shared_session_member(target_session) or public.is_workout_admin()) then
    raise exception 'Shared session membership required';
  end if;

  return query
  select
    sp.user_id,
    sp.display_name,
    orm.squat,
    orm.bench,
    orm.deadlift,
    orm.press
  from public.session_participants sp
  left join public.one_rep_maxes orm on orm.user_id=sp.user_id
  where sp.session_id=target_session
  order by sp.joined_at;
end;
$function$;
revoke all on function public.shared_session_one_rep_maxes(target_session uuid) from public,anon,authenticated,service_role;
grant execute on function public.shared_session_one_rep_maxes(target_session uuid) to authenticated;

-- Installed MD5 7f02c5a9a2dcbd22f698b47316894f73
CREATE OR REPLACE FUNCTION public.workset_report_content(p_kind text, p_target uuid, p_reason text, p_expected_user uuid)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select workset_moderation_private.report_content(p_kind,p_target,p_reason,p_expected_user)
$function$;
revoke all on function public.workset_report_content(p_kind text, p_target uuid, p_reason text, p_expected_user uuid) from public,anon,authenticated,service_role;
grant execute on function public.workset_report_content(p_kind text, p_target uuid, p_reason text, p_expected_user uuid) to authenticated;

-- Installed MD5 2da0438d7648a41ea769f6e83a75987a
CREATE OR REPLACE FUNCTION public.workset_resolve_content_report(p_report uuid, p_action text, p_expected_user uuid)
 RETURNS text
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select workset_moderation_private.resolve_report(p_report,p_action,p_expected_user)
$function$;
revoke all on function public.workset_resolve_content_report(p_report uuid, p_action text, p_expected_user uuid) from public,anon,authenticated,service_role;
grant execute on function public.workset_resolve_content_report(p_report uuid, p_action text, p_expected_user uuid) to authenticated;

-- Installed MD5 749298ec0e4249c4b4d7914e30da1f6b
CREATE OR REPLACE FUNCTION workset_moderation_private.community_post_visible(p_post uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select workset_deletion_gate.current_account_active() and exists(
  select 1 from public.community_activity a
  left join public.profiles p on p.id=a.user_id
  where a.id=p_post
    and (a.user_id=auth.uid() or p.community_opt_in is true)
    and not workset_block_private.pair_blocked(auth.uid(),a.user_id)
 )
$function$;
revoke all on function workset_moderation_private.community_post_visible(p_post uuid) from public,anon,authenticated,service_role;
grant execute on function workset_moderation_private.community_post_visible(p_post uuid) to authenticated;

-- Installed MD5 8e3fb6cf80fa81f8240f8c293104c66b
CREATE OR REPLACE FUNCTION workset_moderation_private.report_content(p_kind text, p_target uuid, p_reason text, p_expected_user uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); subject uuid; snapshot text; receipt uuid;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or p_target is null
 or p_kind is null or p_kind not in ('message','community_post','user')
 or p_reason is null or p_reason not in ('harassment','spam','inappropriate','other') then
  raise exception 'Invalid report' using errcode='42501';
 end if;
 -- Serialize reports from each account for retry and daily-limit safety.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-report:'||caller::text,0));
 select r.id into receipt from public.workset_content_reports r
 where r.reporter_user_id=caller and r.content_kind=p_kind and r.content_id=p_target;
 if found then return receipt; end if;
 if p_kind='message' then
  select m.sender_user_id,left(m.body,2000) into subject,snapshot
  from public.workset_chat_messages m
  where m.id=p_target and not workset_block_private.pair_blocked(caller,m.sender_user_id)
  and workset_block_private.direct_chat_visible(m.chat_id) and exists(select 1 from public.workset_chat_members cm
    where cm.chat_id=m.chat_id and cm.user_id=caller);
 elsif p_kind='user' then
  -- A user-level report is scoped to a currently visible social interaction.
  -- Never copy profile fields, workout data, or conversation text into its evidence.
  if p_target<>caller and not workset_block_private.pair_blocked(caller,p_target) and (
   exists(select 1 from public.community_activity a
    join public.profiles p on p.id=a.user_id and p.community_opt_in is true
    where a.user_id=p_target)
   or exists(select 1 from public.workset_chat_messages m
    where m.sender_user_id=p_target
      and workset_block_private.direct_chat_visible(m.chat_id)
      and exists(select 1 from public.workset_chat_members cm
       where cm.chat_id=m.chat_id and cm.user_id=caller))
  ) then
   subject:=p_target; snapshot:='';
  end if;
 else
  select a.user_id,left(coalesce(a.title,''),2000) into subject,snapshot
  from public.community_activity a join public.profiles p on p.id=a.user_id and p.community_opt_in is true
  where a.id=p_target and not workset_block_private.pair_blocked(caller,a.user_id);
 end if;
 if subject is null or subject=caller then raise exception 'Content unavailable for reporting' using errcode='42501'; end if;
 if (select count(*) from public.workset_content_reports r where r.reporter_user_id=caller and r.created_at>=now()-interval '24 hours')>=20 then
  raise exception 'Report limit reached. Contact support for urgent additional reports.' using errcode='22023';
 end if;
 insert into public.workset_content_reports(reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence)
 values(caller,subject,p_kind,p_target,p_reason,coalesce(snapshot,'')) returning id into receipt;
 return receipt;
end
$function$;
revoke all on function workset_moderation_private.report_content(p_kind text, p_target uuid, p_reason text, p_expected_user uuid) from public,anon,authenticated,service_role;
grant execute on function workset_moderation_private.report_content(p_kind text, p_target uuid, p_reason text, p_expected_user uuid) to authenticated;

-- Installed MD5 fb6a4c2216b4de80d9b536a576f40668
CREATE OR REPLACE FUNCTION workset_moderation_private.resolve_report(p_report uuid, p_action text, p_expected_user uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); report public.workset_content_reports%rowtype; chat uuid; removed_body text;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_action is null or p_action not in ('dismissed','removed','reviewed') then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select * into report from public.workset_content_reports where id=p_report for update;
 if not found then raise exception 'Report unavailable' using errcode='22023'; end if;
 if (report.content_kind='user' and p_action='removed')
  or (report.content_kind<>'user' and p_action='reviewed') then
  raise exception 'Invalid decision for report kind' using errcode='22023';
 end if;
 if report.status<>'pending' then
  if report.status=p_action then return report.status; end if;
  raise exception 'Report already resolved' using errcode='22023';
 end if;
 if p_action='removed' then
  if report.content_kind='message' then
   delete from public.workset_chat_messages where id=report.content_id and sender_user_id=report.reported_user_id
   returning chat_id,body into chat,removed_body;
   -- Remove stale previews of this specific message without touching other chats.
   if chat is not null then
    delete from public.workset_notifications where kind='message' and related_id=chat
     and actor_user_id=report.reported_user_id and body=left(removed_body,140);
   end if;
  elsif report.content_kind='community_post' then
   -- Only the shared post, never the underlying completed workout.
   delete from public.community_activity where id=report.content_id and user_id=report.reported_user_id;
  end if;
 end if;
 update public.workset_content_reports set status=p_action,resolved_at=now(),resolved_by=caller where id=p_report;
 return p_action;
end
$function$;
revoke all on function workset_moderation_private.resolve_report(p_report uuid, p_action text, p_expected_user uuid) from public,anon,authenticated,service_role;
grant execute on function workset_moderation_private.resolve_report(p_report uuid, p_action text, p_expected_user uuid) to authenticated;

set check_function_bodies=on;

alter table public."community_activity" enable row level security;
revoke all on public."community_activity" from public,anon,authenticated,service_role;
grant INSERT on public."community_activity" to authenticated;
grant SELECT on public."community_activity" to authenticated;
grant UPDATE on public."community_activity" to authenticated;
grant DELETE on public."community_activity" to authenticated;
create policy "blocked_community_visibility" on public."community_activity" as RESTRICTIVE for SELECT to authenticated using ((NOT workset_block_private.blocked_peer(user_id)));
create policy "community_activity_admin_all" on public."community_activity" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "community_activity_delete" on public."community_activity" as PERMISSIVE for DELETE to authenticated using ((user_id = auth.uid()));
create policy "community_activity_insert" on public."community_activity" as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.community_opt_in = true))))));
create policy "community_activity_read" on public."community_activity" as PERMISSIVE for SELECT to authenticated using (true);
create policy "community_activity_update" on public."community_activity" as PERMISSIVE for UPDATE to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy "workset_active_account_gate" on public."community_activity" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_community_opt_in_visibility" on public."community_activity" as RESTRICTIVE for SELECT to authenticated using (((user_id = auth.uid()) OR workset_moderation_private.community_post_visible(id)));
create policy "workset_verified_community" on public."community_activity" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_moderation_post_guard BEFORE INSERT OR UPDATE OF title, display_name, summary ON public.community_activity FOR EACH ROW EXECUTE FUNCTION workset_moderation_private.guard_social_content();

alter table public."one_rep_max_history" enable row level security;
revoke all on public."one_rep_max_history" from public,anon,authenticated,service_role;
grant SELECT on public."one_rep_max_history" to authenticated;
create policy "one_rep_max_history_read" on public."one_rep_max_history" as PERMISSIVE for SELECT to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) OR is_workout_admin()));
create policy "workset_active_account_gate" on public."one_rep_max_history" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));

alter table public."one_rep_maxes" enable row level security;
revoke all on public."one_rep_maxes" from public,anon,authenticated,service_role;
grant INSERT on public."one_rep_maxes" to authenticated;
grant SELECT on public."one_rep_maxes" to authenticated;
grant UPDATE on public."one_rep_maxes" to authenticated;
grant DELETE on public."one_rep_maxes" to authenticated;
create policy "one_rep_maxes_admin_all" on public."one_rep_maxes" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "one_rep_maxes_own_rows" on public."one_rep_maxes" as PERMISSIVE for ALL to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy "workset_active_account_gate" on public."one_rep_maxes" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
CREATE TRIGGER one_rep_max_change_audit AFTER INSERT OR UPDATE OF squat, bench, deadlift, press ON public.one_rep_maxes FOR EACH ROW EXECUTE FUNCTION app_private.audit_one_rep_max_change();

alter table public."program_group_member_status" enable row level security;
revoke all on public."program_group_member_status" from public,anon,authenticated,service_role;
grant INSERT on public."program_group_member_status" to authenticated;
grant SELECT on public."program_group_member_status" to authenticated;
grant DELETE on public."program_group_member_status" to authenticated;
create policy "team_status_member_read" on public."program_group_member_status" as PERMISSIVE for SELECT to authenticated using (is_program_group_member(group_id));
create policy "team_status_self_delete" on public."program_group_member_status" as PERMISSIVE for DELETE to authenticated using (((( SELECT auth.uid() AS uid) = user_id) AND is_program_group_member(group_id)));
create policy "team_status_self_insert" on public."program_group_member_status" as PERMISSIVE for INSERT to authenticated with check (((( SELECT auth.uid() AS uid) = user_id) AND is_program_group_member(group_id)));
create policy "team_status_self_update" on public."program_group_member_status" as PERMISSIVE for UPDATE to authenticated using (((( SELECT auth.uid() AS uid) = user_id) AND is_program_group_member(group_id))) with check (((( SELECT auth.uid() AS uid) = user_id) AND is_program_group_member(group_id)));
create policy "workset_active_account_gate" on public."program_group_member_status" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on public."program_group_member_status" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));

alter table public."workset_content_reports" enable row level security;
revoke all on public."workset_content_reports" from public,anon,authenticated,service_role;
grant SELECT on public."workset_content_reports" to authenticated;
create policy "workset_active_account_gate" on public."workset_content_reports" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_reports_admin_read" on public."workset_content_reports" as PERMISSIVE for SELECT to authenticated using (( SELECT is_workout_admin() AS is_workout_admin));
create policy "workset_verified_community" on public."workset_content_reports" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));

do $fingerprints$ begin
 if (select md5(prosrc) from pg_proc where oid='app_private.audit_one_rep_max_change()'::regprocedure) is distinct from 'f600d66bc3a329667abc3288826e4b4e' then raise exception 'Fixture body drift: app_private.audit_one_rep_max_change';end if;
 if (select md5(prosrc) from pg_proc where oid='public.shared_session_one_rep_maxes(uuid)'::regprocedure) is distinct from 'b5d0c14ea54afacedccc4f5bd3eb4f70' then raise exception 'Fixture body drift: public.shared_session_one_rep_maxes';end if;
 if (select md5(prosrc) from pg_proc where oid='public.workset_report_content(text, uuid, text, uuid)'::regprocedure) is distinct from '7f02c5a9a2dcbd22f698b47316894f73' then raise exception 'Fixture body drift: public.workset_report_content';end if;
 if (select md5(prosrc) from pg_proc where oid='public.workset_resolve_content_report(uuid, text, uuid)'::regprocedure) is distinct from '2da0438d7648a41ea769f6e83a75987a' then raise exception 'Fixture body drift: public.workset_resolve_content_report';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.community_post_visible(uuid)'::regprocedure) is distinct from '749298ec0e4249c4b4d7914e30da1f6b' then raise exception 'Fixture body drift: workset_moderation_private.community_post_visible';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.report_content(text, uuid, text, uuid)'::regprocedure) is distinct from '8e3fb6cf80fa81f8240f8c293104c66b' then raise exception 'Fixture body drift: workset_moderation_private.report_content';end if;
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.resolve_report(uuid, text, uuid)'::regprocedure) is distinct from 'fb6a4c2216b4de80d9b536a576f40668' then raise exception 'Fixture body drift: workset_moderation_private.resolve_report';end if;
end $fingerprints$;
