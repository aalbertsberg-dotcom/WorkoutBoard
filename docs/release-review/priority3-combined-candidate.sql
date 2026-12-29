-- P3.4-P3.6 combined REVIEW ONLY. Explicit transaction, no production use without approval.
-- Based on installed P3.2 + P3.3 High/Medium. No account lifecycle changes.
do $preflight$
declare e record;
begin
 for e in select * from (values
 ('app_private.sync_program_group_completion()','a3bfba28fc572912e09671ff5c85c7bb','{postgres=X/postgres}','search_path=""',true),
 ('public.is_workout_admin()','a4edbef05d8113cdc3467a837ab6179c','{postgres=X/postgres,authenticated=X/postgres}','search_path=pg_catalog, pg_temp',true),
 ('public.workset_complete_workout(jsonb, jsonb, jsonb, jsonb)','41d590d6590ed68c6544e57a12c555b2','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',false),
 ('public.workset_restrict_reported_member(uuid, integer, uuid)','530f7fe77b5216654c43557a395f27b4','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',false),
 ('public.workset_save_classic_workout(jsonb, jsonb, jsonb, jsonb, timestamp with time zone)','6979bffadf6d9861cf6225ba73b27c43','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',false),
 ('workset_deletion_gate.current_account_active()','858acc478c71c8b30bdb34b9df45820c','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_deletion_gate.current_email_verified()','082551968d1689c5a0eae54866daad82','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_moderation_private.assert_shareable_text(text)','926a0887896837e58cb772b81a565cd7','{postgres=X/postgres}','search_path=""',true),
 ('workset_moderation_private.guard_social_content()','c1c5d5c12ec307040816f2fa0f1211d3','{postgres=X/postgres}','search_path=""',true),
 ('workset_moderation_private.guard_social_labels()','a8e371a57ea69bafbf93619bfc6abc0d','{postgres=X/postgres}','search_path=""',true),
 ('workset_moderation_private.guard_wod_template()','30ddbdc9f8fe39963f8cc920c3a4fd2e','{postgres=X/postgres}','search_path=""',true),
 ('workset_moderation_private.report_content(text, uuid, text, uuid)','8e3fb6cf80fa81f8240f8c293104c66b','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_moderation_private.resolve_report(uuid, text, uuid)','fb6a4c2216b4de80d9b536a576f40668','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_moderation_private.restrict_reported_member(uuid, integer, uuid)','7a0fd6cdbb6bd8bce6178e3982ad2b4f','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true)
,
 ('public.invite_workset_user_by_email(uuid, text)','851f35b7b3e674b630edbd78466465c6','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('public.request_workset_friend_by_email(text)','18e4a21185657e75e073e263c45e6db3','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true)
,
 ('public.workset_community_members(uuid[])','396e0134198e3a4889af15b59af0afa4','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',false),
 ('public.workset_friend_identities(uuid[])','a5e5c8e8c62b1a2f1c45d810a3c718b7','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',false),
 ('workset_username_private.community_member(uuid, uuid, text)','4ce2b6853c33ff9cc50b1b6db83b0c35','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_username_private.eligible(uuid)','b8eb843bef30c41c563485ac608c5b33','{postgres=X/postgres}','search_path=""',true),
 ('workset_username_private.friend_identity(uuid)','f06487d5ecc6755abb4ea307d1b3371c','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_username_private.safe_display_name(text)','5baee8834eab3a72d5f6a39820364baf','{postgres=X/postgres}','search_path=""',false)
 ) v(signature,body_hash,acl,config,definer) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(e.signature) and md5(prosrc)=e.body_hash
   and proacl::text=e.acl and proconfig=array[e.config] and prosecdef=e.definer and pg_get_userbyid(proowner)='postgres')
  then raise exception 'Combined function drift: %',e.signature;end if;
 end loop;
 for e in select * from (values
 ('public','program_group_member_status','{postgres=arwdDxtm/postgres,authenticated=ard/postgres}','d1f6402b0c166585bbedc97ebc4d5641','d41d8cd98f00b204e9800998ecf8427e'),
 ('public','program_group_members','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','67f694f911aadc46cf18577198ba06a8','7db78ab10e15dbabc29010341e5e33a4'),
 ('public','program_group_posts','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','75d5b93e3f8b542e5f0a694595aa8d17','2310d397d212b17a5ba52d01f972e456'),
 ('public','program_group_results','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','187b4c2e09d390a8ae7c9fbc968685fb','d41d8cd98f00b204e9800998ecf8427e'),
 ('public','session_participants','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','6028e4b51ad3a7667a53d573f1b0a464','cb7d4fcde9b72b2d8d0d10f2c5850dab'),
 ('public','session_results','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','2b68debca885e9823bd85ac32bc382cc','d41d8cd98f00b204e9800998ecf8427e'),
 ('public','shared_sessions','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','e8945a6905a8e7e4eff9f5e583b263bb','d41d8cd98f00b204e9800998ecf8427e'),
 ('public','together_invites','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','93a4eb9cc7fca9bbec122b522d703202','2982ea9c69e3c0f8a079f1d48ee3d2cd'),
 ('public','training_sessions','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','db88f5434aee0ce3162457ce43b96884','f5d7e484e0ea8ac0f8307339477e2220'),
 ('public','workset_content_reports','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','e04db5fadbd1ed60a28ff0216e64cc88','d41d8cd98f00b204e9800998ecf8427e'),
 ('public','workset_friendships','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','1b494accaa5200d2dfc3d8ff3b0e22ca','6396a0329c78c86a9b8d28de230878be'),
 ('public','workset_wod_templates','{postgres=arwdDxtm/postgres,authenticated=rd/postgres}','44e8fe71c611c560f1f77ab3bfdb27f9','1a382fca4354a510859bb2e177c164b3'),
 ('workset_moderation_private','social_restrictions','{postgres=arwdDxtm/postgres}','d41d8cd98f00b204e9800998ecf8427e','d41d8cd98f00b204e9800998ecf8427e'),
 ('workset_moderation_private','text_rules','{postgres=arwdDxtm/postgres}','d41d8cd98f00b204e9800998ecf8427e','d41d8cd98f00b204e9800998ecf8427e')
,
 ('public','program_library','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','12c66235d529144b29496a0910dee30a','d41d8cd98f00b204e9800998ecf8427e')
 ) v(schema_name,table_name,acl,policy_hash,trigger_hash) loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=e.schema_name and c.relname=e.table_name
   and c.relrowsecurity and not c.relforcerowsecurity and c.relacl::text=e.acl and pg_get_userbyid(c.relowner)='postgres'
   and md5(coalesce((select string_agg(to_jsonb(p)::text,E'\n' order by policyname) from pg_policies p where p.schemaname=n.nspname and p.tablename=c.relname),''))=e.policy_hash
   and md5(coalesce((select string_agg(pg_get_triggerdef(t.oid)||':'||t.tgenabled::text,E'\n' order by t.tgname) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal),''))=e.trigger_hash)
  then raise exception 'Combined table drift: %.%',e.schema_name,e.table_name;end if;
 end loop;
 if not exists(select 1 from pg_proc where oid='workset_username_private.safe_display_name(text)'::regprocedure and provolatile='i') or exists(select 1 from pg_depend d join pg_class c on d.classid='pg_class'::regclass and d.objid=c.oid where d.refclassid='pg_proc'::regclass and d.refobjid='workset_username_private.safe_display_name(text)'::regprocedure and c.relkind in ('i','I')) then raise exception 'Identity helper volatility or index drift';end if;
 if to_regprocedure('public.workset_posting_status(uuid)') is not null or to_regprocedure('workset_moderation_private.safe_shared_workout(jsonb)') is not null then raise exception 'Candidate already present';end if;
end $preflight$;


-- The existing rules are intentionally unchanged. No rule or user data backfill.
-- Explicit shared text is rejected; propagated member labels use a neutral fallback.
create function workset_moderation_private.safe_shared_labels()
returns trigger language plpgsql security definer set search_path='' as $labels$
declare field text; incoming jsonb:=to_jsonb(new); previous jsonb;
begin
 if tg_op='UPDATE' then previous:=to_jsonb(old);end if;
 foreach field in array tg_argv loop
  if tg_op='INSERT' or incoming->field is distinct from previous->field then
   begin
    perform workset_moderation_private.assert_shareable_text(incoming->>field);
   exception when invalid_parameter_value then
    incoming:=jsonb_set(incoming,array[field],to_jsonb('WorkSet member'::text),false);
   end;
  end if;
 end loop;
 new:=jsonb_populate_record(new,incoming);
 return new;
end $labels$;
revoke all on function workset_moderation_private.safe_shared_labels() from public,anon,authenticated,service_role;

-- Shared result JSON is an optional projection. Do not modify personal history.
-- Withhold an entire unsafe shared payload (including keys), retain numeric
-- result columns, and return a deterministic marker for retries.
create function workset_moderation_private.safe_shared_workout(p_workout jsonb)
returns jsonb language plpgsql security definer set search_path='' as $shared$
declare value jsonb;
begin
 if p_workout is null then return p_workout;end if;
 begin
  for value in select jsonb_path_query(p_workout,'$.** ? (@.type() == "string")') loop
   perform workset_moderation_private.assert_shareable_text(value #>> '{}');
  end loop;
  for value in select jsonb_path_query(p_workout,'$.** ? (@.type() == "object").keyvalue().key') loop
   perform workset_moderation_private.assert_shareable_text(value #>> '{}');
  end loop;
 exception when invalid_parameter_value then
  return '{"workset_shared_text_withheld":true}'::jsonb;
 end;
 return p_workout;
end $shared$;
revoke all on function workset_moderation_private.safe_shared_workout(jsonb) from public,anon,authenticated,service_role;
-- Invoker workout RPCs already use authenticated access to this private schema.
-- This helper operates solely on caller-supplied JSON, with no user-data reads.
grant execute on function workset_moderation_private.safe_shared_workout(jsonb) to authenticated;
create function workset_moderation_private.guard_shared_workout()
returns trigger language plpgsql security definer set search_path='' as $guard$
begin
 if tg_op='INSERT' or new.workout is distinct from old.workout then
  new.workout:=workset_moderation_private.safe_shared_workout(new.workout);
 end if;
 return new;
end $guard$;
revoke all on function workset_moderation_private.guard_shared_workout() from public,anon,authenticated,service_role;
create trigger workset_filter_shared_session_note before insert or update of session_note,program on public.shared_sessions for each row execute function workset_moderation_private.guard_social_labels('session_note','program');
create trigger workset_filter_program_status_title before insert or update of workout_title on public.program_group_member_status for each row execute function workset_moderation_private.guard_social_labels('workout_title');
create trigger workset_filter_session_participant_label before insert or update of display_name on public.session_participants for each row execute function workset_moderation_private.safe_shared_labels('display_name');
create trigger workset_filter_program_member_label before insert or update of display_name on public.program_group_members for each row execute function workset_moderation_private.safe_shared_labels('display_name');
create trigger workset_filter_program_result_label before insert or update of display_name on public.program_group_results for each row execute function workset_moderation_private.safe_shared_labels('display_name');
create trigger workset_filter_friend_labels before insert or update of requester_display_name,addressee_display_name on public.workset_friendships for each row execute function workset_moderation_private.safe_shared_labels('requester_display_name','addressee_display_name');
create trigger workset_filter_live_invite_label before insert or update of sender_display_name on public.together_invites for each row execute function workset_moderation_private.safe_shared_labels('sender_display_name');
create trigger workset_filter_shared_result before insert or update of workout on public.session_results for each row execute function workset_moderation_private.guard_shared_workout();

-- Public/community program publication is a user-visible surface; do not scan private drafts.
create function workset_moderation_private.guard_community_program()
returns trigger language plpgsql security definer set search_path='' as $program$
begin
 if new.visibility='system' and auth.uid() is not null and not public.is_workout_admin() then
  raise exception 'System programs require administrator authorization' using errcode='42501';
 end if;
 if new.visibility is distinct from 'community' then return new;end if;
 if tg_op='UPDATE' and (new.visibility,new.name,new.description,new.source_url,new.slug,new.plan)
    is not distinct from (old.visibility,old.name,old.description,old.source_url,old.slug,old.plan) then return new;end if;
 if exists(select 1 from workset_moderation_private.social_restrictions where user_id=new.owner_user_id and expires_at>now()) then
  raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
 end if;
 perform workset_moderation_private.assert_shareable_text(new.name);
 perform workset_moderation_private.assert_shareable_text(new.description);
 perform workset_moderation_private.assert_shareable_text(new.source_url);
 perform workset_moderation_private.assert_shareable_text(new.slug);
 if workset_moderation_private.safe_shared_workout(new.plan) is distinct from new.plan then
  raise exception 'This content cannot be shared. Please revise it.' using errcode='22023';
 end if;
 return new;
end $program$;
revoke all on function workset_moderation_private.guard_community_program() from public,anon,authenticated,service_role;
create trigger workset_filter_community_program before insert or update of visibility,name,description,source_url,slug,plan on public.program_library for each row execute function workset_moderation_private.guard_community_program();

-- Self-only posting restriction status, or report-scoped admin lookup.
-- No evidence, reporter identity, or unrelated account records returned.
create function workset_moderation_private.posting_status(p_report uuid)
returns jsonb language plpgsql security definer set search_path='' as $status$
declare caller uuid:=auth.uid(); subject uuid; expires timestamptz;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501';
 end if;
 subject:=caller;
 if p_report is not null then
  if not public.is_workout_admin() then raise exception 'Administrator authorization required' using errcode='42501';end if;
  select reported_user_id into subject from public.workset_content_reports where id=p_report and status in ('reviewed','removed');
  if not found then raise exception 'Resolved eligible report required' using errcode='22023';end if;
 end if;
 select expires_at into expires from workset_moderation_private.social_restrictions where user_id=subject and expires_at>now();
 return jsonb_build_object('restricted',expires is not null,'expires_at',expires);
end $status$;
revoke all on function workset_moderation_private.posting_status(uuid) from public,anon,authenticated,service_role;
grant execute on function workset_moderation_private.posting_status(uuid) to authenticated;
create function public.workset_posting_status(p_report uuid default null)
returns jsonb language sql security invoker set search_path='' as $wrapper$
 select workset_moderation_private.posting_status(p_report)
$wrapper$;
revoke all on function public.workset_posting_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.workset_posting_status(uuid) to authenticated;

CREATE OR REPLACE FUNCTION workset_moderation_private.restrict_reported_member(p_report uuid, p_days integer, p_expected_user uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); subject uuid; until_time timestamptz;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_days is null or p_days not in (0,1,7,30) then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select reported_user_id into subject from public.workset_content_reports where id=p_report and ((content_kind='user' and status='reviewed') or (content_kind<>'user' and status='removed')) for update;
 if not found or subject=caller then raise exception 'Resolved eligible report required' using errcode='22023';end if;
 -- Serialize sanctions across different reports for the same subject.
 perform pg_advisory_xact_lock(hashtextextended('workset-sanction:'||subject::text,0));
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
  if not public.is_workout_admin() or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified()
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
  if exists(select 1 from workset_moderation_private.social_restrictions where user_id=new.user_id and expires_at>now()) then
   raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
  end if;
  perform workset_moderation_private.assert_shareable_text(new.title||' '||array_to_string(new.steps,' '));
 end if;
 return new;
end $function$;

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
  -- A private completion must succeed even when its optional recap cannot be shared.
  if exists(select 1 from workset_moderation_private.social_restrictions where user_id=new.user_id and expires_at>now()) then return new; end if;
  begin
   perform workset_moderation_private.assert_shareable_text(new.title);
   perform workset_moderation_private.assert_shareable_text(this_key);
  exception when invalid_parameter_value then return new;
  end;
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
 shared_text_withheld boolean:=false; filtered_workout jsonb;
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
 -- Only sanitize the optional shared copy, never the private typed rows.
 if p_shared is not null then
  filtered_workout:=workset_moderation_private.safe_shared_workout(r.workout);
  shared_text_withheld:=filtered_workout is distinct from r.workout;
  r.workout:=filtered_workout;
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
  return jsonb_build_object('committed',true,'session_id',s.id,'shared_text_withheld',shared_text_withheld);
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
 return jsonb_build_object('committed',true,'session_id',s.id,'shared_text_withheld',shared_text_withheld);
end
$function$;

CREATE OR REPLACE FUNCTION public.workset_save_classic_workout(p_log jsonb, p_base jsonb, p_history jsonb, p_shared jsonb DEFAULT NULL::jsonb, p_restart_after timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); w public.workout_logs; h public.training_sessions; r public.session_results;
 old_w public.workout_logs; old_h public.training_sessions; old_r public.session_results;
 has_w boolean; has_h boolean; has_r boolean; restart boolean:=false;
 shared_text_withheld boolean:=false; filtered_workout jsonb;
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
 -- Only sanitize the optional shared copy, never the private typed rows.
 if p_shared is not null then
  filtered_workout:=workset_moderation_private.safe_shared_workout(r.workout);
  shared_text_withheld:=filtered_workout is distinct from r.workout;
  r.workout:=filtered_workout;
 end if;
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
 return jsonb_build_object('log',to_jsonb(w),'session',to_jsonb(h),'shared_text_withheld',shared_text_withheld);
end
$function$;

CREATE OR REPLACE FUNCTION public.invite_workset_user_by_email(target_session uuid, target_email text)
 RETURNS TABLE(invite_id uuid, recipient_display_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  recipient uuid;
  recipient_name text;
  sender_name text;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

  if not exists (
    select 1 from public.shared_sessions s
    where s.id = target_session
      and s.host_user_id = caller
      and s.status = 'open'
  ) then
    raise exception 'Only the host can invite users to an open session';
  end if;

  select u.id, coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into recipient, recipient_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(target_email))
  limit 1;

  if recipient is null then raise exception 'No Workset account found for that email'; end if;
  begin perform workset_moderation_private.assert_shareable_text(recipient_name);
  exception when invalid_parameter_value then recipient_name:='WorkSet member';end;
  if recipient = caller then raise exception 'You are already the host'; end if;

  select coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into sender_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = caller;

  insert into public.together_invites (
    session_id,sender_user_id,recipient_user_id,sender_display_name,status,created_at,responded_at
  )
  values (
    target_session,caller,recipient,coalesce(sender_name,'Workset user'),'pending',now(),null
  )
  on conflict (session_id,recipient_user_id)
  do update set
    sender_user_id=excluded.sender_user_id,
    sender_display_name=excluded.sender_display_name,
    status='pending',
    created_at=now(),
    responded_at=null
  returning id into invite_id;

  return query select invite_id, recipient_name;
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_workset_friend_by_email(target_email text)
 RETURNS TABLE(friendship_id uuid, friendship_status text, friend_user_id uuid, friend_display_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  target_user uuid;
  target_name text;
  caller_name text;
  existing public.workset_friendships%rowtype;
  created_id uuid;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

  select u.id, coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into target_user,target_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where lower(u.email)=lower(trim(target_email))
  limit 1;

  if target_user is null then raise exception 'No Workset account found for that email'; end if;
  begin perform workset_moderation_private.assert_shareable_text(target_name);
  exception when invalid_parameter_value then target_name:='WorkSet member';end;
  if target_user=caller then raise exception 'You cannot add yourself as a friend'; end if;
  -- A pre-existing accepted friendship must not bypass a block on the read/return path.
  perform workset_block_private.lock_pair(caller,target_user);
  if workset_block_private.pair_blocked(caller,target_user) then raise exception 'No Workset account found for that email' using errcode='42501'; end if;

  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1))
    into caller_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where u.id=caller;

  select * into existing
  from public.workset_friendships f
  where (f.requester_user_id=caller and f.addressee_user_id=target_user)
     or (f.requester_user_id=target_user and f.addressee_user_id=caller)
  limit 1;

  if existing.id is not null then
    if existing.status='accepted' then
      return query select existing.id,'accepted'::text,target_user,target_name;
      return;
    end if;

    if existing.status='pending' and existing.requester_user_id=target_user and existing.addressee_user_id=caller then
      update public.workset_friendships
      set status='accepted',responded_at=now()
      where id=existing.id;
      return query select existing.id,'accepted'::text,target_user,target_name;
      return;
    end if;

    update public.workset_friendships
    set requester_user_id=caller,
        addressee_user_id=target_user,
        requester_display_name=coalesce(caller_name,'Workset user'),
        addressee_display_name=coalesce(target_name,'Workset user'),
        status='pending',
        created_at=now(),
        responded_at=null
    where id=existing.id;
    return query select existing.id,'pending'::text,target_user,target_name;
    return;
  end if;

  insert into public.workset_friendships(
    requester_user_id,addressee_user_id,requester_display_name,addressee_display_name
  )
  values(caller,target_user,coalesce(caller_name,'Workset user'),coalesce(target_name,'Workset user'))
  returning id into created_id;

  return query select created_id,'pending'::text,target_user,target_name;
end;
$function$;

CREATE OR REPLACE FUNCTION workset_moderation_private.assert_shareable_text(p_text text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare normalized text; compact text;
begin
 normalized:=' '||btrim(regexp_replace(lower(normalize(coalesce(p_text,''),NFKC)),'[^[:alnum:]]+',' ','g'))||' ';
 -- Preserve original boundary matching; additionally ignore specific invisible
 -- formatting characters inside a phrase. Do not strip script joiners or accents.
 compact:=' '||btrim(regexp_replace(lower(translate(normalize(coalesce(p_text,''),NFKC),U&'\200B\2060\FEFF\00AD','')),'[^[:alnum:]]+',' ','g'))||' ';
 if exists(select 1 from workset_moderation_private.text_rules r where strpos(normalized,' '||r.phrase||' ')>0 or strpos(compact,' '||r.phrase||' ')>0) then
  raise exception 'This content cannot be shared. Please revise it.' using errcode='22023';
 end if;
end $function$;

CREATE OR REPLACE FUNCTION workset_username_private.safe_display_name(p_name text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare label text;
begin
 select case when char_length(btrim(p_name)) between 1 and 80
  and position('@' in p_name)=0 and p_name !~ '[[:cntrl:]]'
  and btrim(p_name) !~* '^(member-[0-9a-f]{16}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|member|workset member|community member|unnamed user|you)$'
 then btrim(p_name) else null end into label;
 if label is null then return null;end if;
 begin perform workset_moderation_private.assert_shareable_text(label);
 exception when invalid_parameter_value then return null;end;
 return label;
end
$function$;

do $postflight$
declare e record;
begin
 for e in select * from (values
 ('workset_moderation_private.restrict_reported_member(uuid, integer, uuid)',$expected$
declare caller uuid:=auth.uid(); subject uuid; until_time timestamptz;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_days is null or p_days not in (0,1,7,30) then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select reported_user_id into subject from public.workset_content_reports where id=p_report and ((content_kind='user' and status='reviewed') or (content_kind<>'user' and status='removed')) for update;
 if not found or subject=caller then raise exception 'Resolved eligible report required' using errcode='22023';end if;
 -- Serialize sanctions across different reports for the same subject.
 perform pg_advisory_xact_lock(hashtextextended('workset-sanction:'||subject::text,0));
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
$expected$,'{postgres=X/postgres,authenticated=X/postgres}',true),
 ('workset_moderation_private.guard_wod_template()',$expected$
declare step text;
begin
 if tg_op='INSERT' then
  if new.user_id is distinct from auth.uid() or new.status not in ('private','pending') then
   raise exception 'Invalid workout submission' using errcode='42501';
  end if;
  new.reviewed_at:=null;
 elsif tg_op='UPDATE' then
  if not public.is_workout_admin() or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified()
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
  if exists(select 1 from workset_moderation_private.social_restrictions where user_id=new.user_id and expires_at>now()) then
   raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
  end if;
  perform workset_moderation_private.assert_shareable_text(new.title||' '||array_to_string(new.steps,' '));
 end if;
 return new;
end $expected$,'{postgres=X/postgres}',true),
 ('app_private.sync_program_group_completion()',$expected$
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
  -- A private completion must succeed even when its optional recap cannot be shared.
  if exists(select 1 from workset_moderation_private.social_restrictions where user_id=new.user_id and expires_at>now()) then return new; end if;
  begin
   perform workset_moderation_private.assert_shareable_text(new.title);
   perform workset_moderation_private.assert_shareable_text(this_key);
  exception when invalid_parameter_value then return new;
  end;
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
$expected$,'{postgres=X/postgres}',true),
 ('public.workset_complete_workout(jsonb, jsonb, jsonb, jsonb)',$expected$
declare
 actor uuid:=auth.uid();
 p public.planned_workouts; s public.training_sessions; r public.session_results;
 old_plan public.planned_workouts; old_session public.training_sessions; old_shared public.session_results;
 has_plan boolean; has_session boolean; has_shared boolean;
 shared_text_withheld boolean:=false; filtered_workout jsonb;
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
 -- Only sanitize the optional shared copy, never the private typed rows.
 if p_shared is not null then
  filtered_workout:=workset_moderation_private.safe_shared_workout(r.workout);
  shared_text_withheld:=filtered_workout is distinct from r.workout;
  r.workout:=filtered_workout;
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
  return jsonb_build_object('committed',true,'session_id',s.id,'shared_text_withheld',shared_text_withheld);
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
 return jsonb_build_object('committed',true,'session_id',s.id,'shared_text_withheld',shared_text_withheld);
end
$expected$,'{postgres=X/postgres,authenticated=X/postgres}',false),
 ('public.workset_save_classic_workout(jsonb, jsonb, jsonb, jsonb, timestamp with time zone)',$expected$
declare actor uuid:=auth.uid(); w public.workout_logs; h public.training_sessions; r public.session_results;
 old_w public.workout_logs; old_h public.training_sessions; old_r public.session_results;
 has_w boolean; has_h boolean; has_r boolean; restart boolean:=false;
 shared_text_withheld boolean:=false; filtered_workout jsonb;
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
 -- Only sanitize the optional shared copy, never the private typed rows.
 if p_shared is not null then
  filtered_workout:=workset_moderation_private.safe_shared_workout(r.workout);
  shared_text_withheld:=filtered_workout is distinct from r.workout;
  r.workout:=filtered_workout;
 end if;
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
 return jsonb_build_object('log',to_jsonb(w),'session',to_jsonb(h),'shared_text_withheld',shared_text_withheld);
end
$expected$,'{postgres=X/postgres,authenticated=X/postgres}',false)
,
 ('public.invite_workset_user_by_email(uuid, text)',$expected$
declare
  caller uuid := auth.uid();
  recipient uuid;
  recipient_name text;
  sender_name text;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

  if not exists (
    select 1 from public.shared_sessions s
    where s.id = target_session
      and s.host_user_id = caller
      and s.status = 'open'
  ) then
    raise exception 'Only the host can invite users to an open session';
  end if;

  select u.id, coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into recipient, recipient_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(target_email))
  limit 1;

  if recipient is null then raise exception 'No Workset account found for that email'; end if;
  begin perform workset_moderation_private.assert_shareable_text(recipient_name);
  exception when invalid_parameter_value then recipient_name:='WorkSet member';end;
  if recipient = caller then raise exception 'You are already the host'; end if;

  select coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into sender_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = caller;

  insert into public.together_invites (
    session_id,sender_user_id,recipient_user_id,sender_display_name,status,created_at,responded_at
  )
  values (
    target_session,caller,recipient,coalesce(sender_name,'Workset user'),'pending',now(),null
  )
  on conflict (session_id,recipient_user_id)
  do update set
    sender_user_id=excluded.sender_user_id,
    sender_display_name=excluded.sender_display_name,
    status='pending',
    created_at=now(),
    responded_at=null
  returning id into invite_id;

  return query select invite_id, recipient_name;
end;
$expected$,'{postgres=X/postgres,authenticated=X/postgres}',true),
 ('public.request_workset_friend_by_email(text)',$expected$
declare
  caller uuid := auth.uid();
  target_user uuid;
  target_name text;
  caller_name text;
  existing public.workset_friendships%rowtype;
  created_id uuid;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

  select u.id, coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into target_user,target_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where lower(u.email)=lower(trim(target_email))
  limit 1;

  if target_user is null then raise exception 'No Workset account found for that email'; end if;
  begin perform workset_moderation_private.assert_shareable_text(target_name);
  exception when invalid_parameter_value then target_name:='WorkSet member';end;
  if target_user=caller then raise exception 'You cannot add yourself as a friend'; end if;
  -- A pre-existing accepted friendship must not bypass a block on the read/return path.
  perform workset_block_private.lock_pair(caller,target_user);
  if workset_block_private.pair_blocked(caller,target_user) then raise exception 'No Workset account found for that email' using errcode='42501'; end if;

  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1))
    into caller_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where u.id=caller;

  select * into existing
  from public.workset_friendships f
  where (f.requester_user_id=caller and f.addressee_user_id=target_user)
     or (f.requester_user_id=target_user and f.addressee_user_id=caller)
  limit 1;

  if existing.id is not null then
    if existing.status='accepted' then
      return query select existing.id,'accepted'::text,target_user,target_name;
      return;
    end if;

    if existing.status='pending' and existing.requester_user_id=target_user and existing.addressee_user_id=caller then
      update public.workset_friendships
      set status='accepted',responded_at=now()
      where id=existing.id;
      return query select existing.id,'accepted'::text,target_user,target_name;
      return;
    end if;

    update public.workset_friendships
    set requester_user_id=caller,
        addressee_user_id=target_user,
        requester_display_name=coalesce(caller_name,'Workset user'),
        addressee_display_name=coalesce(target_name,'Workset user'),
        status='pending',
        created_at=now(),
        responded_at=null
    where id=existing.id;
    return query select existing.id,'pending'::text,target_user,target_name;
    return;
  end if;

  insert into public.workset_friendships(
    requester_user_id,addressee_user_id,requester_display_name,addressee_display_name
  )
  values(caller,target_user,coalesce(caller_name,'Workset user'),coalesce(target_name,'Workset user'))
  returning id into created_id;

  return query select created_id,'pending'::text,target_user,target_name;
end;
$expected$,'{postgres=X/postgres,authenticated=X/postgres}',true),
 ('workset_moderation_private.assert_shareable_text(text)',$expected$
declare normalized text; compact text;
begin
 normalized:=' '||btrim(regexp_replace(lower(normalize(coalesce(p_text,''),NFKC)),'[^[:alnum:]]+',' ','g'))||' ';
 -- Preserve original boundary matching; additionally ignore specific invisible
 -- formatting characters inside a phrase. Do not strip script joiners or accents.
 compact:=' '||btrim(regexp_replace(lower(translate(normalize(coalesce(p_text,''),NFKC),U&'\200B\2060\FEFF\00AD','')),'[^[:alnum:]]+',' ','g'))||' ';
 if exists(select 1 from workset_moderation_private.text_rules r where strpos(normalized,' '||r.phrase||' ')>0 or strpos(compact,' '||r.phrase||' ')>0) then
  raise exception 'This content cannot be shared. Please revise it.' using errcode='22023';
 end if;
end $expected$,'{postgres=X/postgres}',true)
,
 ('workset_username_private.safe_display_name(text)',$expected$
declare label text;
begin
 select case when char_length(btrim(p_name)) between 1 and 80
  and position('@' in p_name)=0 and p_name !~ '[[:cntrl:]]'
  and btrim(p_name) !~* '^(member-[0-9a-f]{16}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|member|workset member|community member|unnamed user|you)$'
 then btrim(p_name) else null end into label;
 if label is null then return null;end if;
 begin perform workset_moderation_private.assert_shareable_text(label);
 exception when invalid_parameter_value then return null;end;
 return label;
end
$expected$,'{postgres=X/postgres}',false)
 ) v(signature,body,acl,definer) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(e.signature) and prosrc=e.body and proacl::text=e.acl and prosecdef=e.definer and pg_get_userbyid(proowner)='postgres' and proconfig=array['search_path=""'])
  then raise exception 'Combined postflight mismatch: %',e.signature;end if;
 end loop;
 if not exists(select 1 from pg_proc where oid='workset_username_private.safe_display_name(text)'::regprocedure and provolatile='s') then raise exception 'Identity helper volatility mismatch';end if;
 if (select count(*) from pg_trigger where not tgisinternal and tgenabled='O' and tgname in ('workset_filter_shared_session_note','workset_filter_program_status_title','workset_filter_session_participant_label','workset_filter_program_member_label','workset_filter_program_result_label','workset_filter_friend_labels','workset_filter_live_invite_label','workset_filter_shared_result','workset_filter_community_program'))<>9 then raise exception 'Combined trigger mismatch';end if;
 if exists(select 1 from unnest(array['anon','service_role']) r where has_function_privilege(r,'public.workset_posting_status(uuid)','execute') or has_function_privilege(r,'workset_moderation_private.safe_shared_workout(jsonb)','execute') or has_function_privilege(r,'workset_moderation_private.posting_status(uuid)','execute'))
 or not has_function_privilege('authenticated','public.workset_posting_status(uuid)','execute') then raise exception 'Combined new ACL mismatch';end if;
end $postflight$;
