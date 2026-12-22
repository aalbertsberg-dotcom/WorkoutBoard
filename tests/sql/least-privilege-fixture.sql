\set ON_ERROR_STOP on
-- Synthetic catalog padding for tables not present in reconciliation fixture.
-- Only tests ACLs on placeholders; no claim of full app schema equivalence.
-- Use actual workout completion RPC with the exact required column shape.
create table public.planned_workouts(id uuid primary key,user_id uuid not null,scheduled_date date not null,title text not null,source_program_id uuid,source_program_name text,source_week integer,source_day text,workout jsonb not null,status text not null,created_at timestamptz not null,updated_at timestamptz not null);
alter table public.training_sessions add column legacy_log_id uuid,add column planned_workout_id uuid,add column title text not null default 'Fixture',add column program text,add column source_program_id uuid,add column week integer,add column primary_lift text,add column session_date date not null default current_date,add column workout jsonb not null default '{}',add column total_volume numeric not null default 0,add column estimated_1rm numeric,add column bodyweight numeric,add column started_at timestamptz,add column completed_at timestamptz,add column created_at timestamptz not null default now(),add column updated_at timestamptz not null default now();
create unique index fixture_owner_plan on public.training_sessions(user_id,planned_workout_id) where planned_workout_id is not null;
alter table public.session_results add column workout jsonb not null default '{}',add column total_volume numeric not null default 0 check(total_volume>=0),add column estimated_1rm numeric,add column completed_at timestamptz,add column updated_at timestamptz not null default now(),add primary key(session_id,user_id);
alter table public.planned_workouts enable row level security;
create policy workset_active_account_gate on public.planned_workouts as restrictive for all to authenticated using((select workset_deletion_gate.current_account_active())) with check((select workset_deletion_gate.current_account_active()));
do $$declare t text;begin
 foreach t in array array['planned_workouts','training_sessions','session_results'] loop
  execute format('grant select,insert,update on public.%I to authenticated',t);
  execute format('create policy fixture_workout_owner on public.%I for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid())',t);
 end loop;
end$$;
\ir ../../docs/workout-atomic-completion.sql

do $$declare t text; p text; r text; priv text[]:=array['TRUNCATE','REFERENCES','TRIGGER'];begin
 if current_setting('server_version_num')::int>=170000 then priv:=priv||array['MAINTAIN'];end if;
 foreach t in array array['admin_users','body_measurements','community_activity','equipment_profiles','exercise_name_aliases','exercise_substitutions','exercise_timer_presets','feedback_submissions','hydration_entries','managed_athletes','nutrition_device_daily','nutrition_entries','nutrition_foods','nutrition_preferences','one_rep_max_history','one_rep_maxes','planned_workouts','profiles','program_group_invites','program_group_member_status','program_group_members','program_group_posts','program_group_results','program_groups','program_library','program_versions','progress_photos','session_participants','session_results','shared_library_items','shared_sessions','together_invites','training_goals','training_maxes','training_sessions','user_program_tracking','whiteboard_drawings','whiteboard_notes','workout_edit_audit','workout_logs','workout_templates','workset_chat_members','workset_chat_messages','workset_chats','workset_content_reports','workset_notifications','workset_user_blocks'] loop
  if to_regclass('public.'||t) is null then
   execute format('create table public.%I(id uuid primary key)',t);
   execute format('alter table public.%I enable row level security',t);
  end if;
 end loop;
 -- Reconcile fixture ACLs to observed exact non-row sets, without changing row grants.
 for t in select c.relname::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' loop
  execute format('revoke %s on table public.%I from anon,authenticated,service_role',array_to_string(priv,', '),t);
  if t=any(array['admin_users','body_measurements','community_activity','equipment_profiles','exercise_substitutions','exercise_timer_presets','feedback_submissions','managed_athletes','one_rep_maxes','planned_workouts','profiles','program_library','program_versions','progress_photos','session_participants','session_results','shared_library_items','shared_sessions','training_goals','training_maxes','training_sessions','user_program_tracking','whiteboard_drawings','whiteboard_notes','workout_edit_audit','workout_logs','workout_templates']) then execute format('grant %s on table public.%I to anon',array_to_string(priv,', '),t);end if;
  if t=any(array['admin_users','body_measurements','community_activity','equipment_profiles','exercise_substitutions','exercise_timer_presets','feedback_submissions','hydration_entries','managed_athletes','nutrition_entries','nutrition_foods','nutrition_preferences','one_rep_maxes','planned_workouts','profiles','program_library','program_versions','progress_photos','session_participants','session_results','shared_library_items','shared_sessions','together_invites','training_goals','training_maxes','training_sessions','user_program_tracking','whiteboard_drawings','whiteboard_notes','workout_edit_audit','workout_logs','workout_templates']) then execute format('grant %s on table public.%I to authenticated',array_to_string(priv,', '),t);end if;
  if t=any(array['admin_users','body_measurements','community_activity','equipment_profiles','exercise_name_aliases','exercise_substitutions','exercise_timer_presets','feedback_submissions','hydration_entries','managed_athletes','nutrition_device_daily','nutrition_entries','nutrition_foods','nutrition_preferences','one_rep_max_history','one_rep_maxes','planned_workouts','profiles','program_group_invites','program_group_member_status','program_group_members','program_group_posts','program_group_results','program_groups','program_library','program_versions','progress_photos','session_participants','session_results','shared_library_items','shared_sessions','together_invites','training_goals','training_maxes','training_sessions','user_program_tracking','whiteboard_drawings','whiteboard_notes','workout_edit_audit','workout_logs','workout_templates','workset_chat_members','workset_chat_messages','workset_chats','workset_content_reports','workset_notifications','workset_user_blocks']) then execute format('grant %s on table public.%I to service_role',array_to_string(priv,', '),t);end if;
 end loop;
end$$;

-- Snapshot all non-target ACLs, function ACL/definitions, policies and triggers.
create temp table lp_acl_before as
select c.oid,r,has_table_privilege(r,c.oid,'SELECT') s,has_table_privilege(r,c.oid,'INSERT') i,has_table_privilege(r,c.oid,'UPDATE') u,has_table_privilege(r,c.oid,'DELETE') d,
case when r='service_role' then c.relacl::text end as original_acl,
(select md5(coalesce(string_agg(a.attname||':'||coalesce(a.attacl::text,''),',' order by a.attnum),'')) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped) as columns,
c.relrowsecurity,c.relforcerowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join unnest(array['anon','authenticated','service_role']) r where n.nspname='public' and c.relkind='r';
create temp table lp_other_before as select
(select md5(coalesce(string_agg(to_jsonb(p)::text,',' order by schemaname,tablename,policyname),'')) from pg_policies p) policies,
(select md5(coalesce(string_agg(pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),',' order by p.oid),'')) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind in ('f','p') and (n.nspname='public' or n.nspname like 'workset_%')) functions,
(select md5(coalesce(string_agg(pg_get_triggerdef(t.oid),',' order by t.oid),'')) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public') triggers;
create temp table lp_service_before as select c.oid,p,has_table_privilege('service_role',c.oid,p) permitted
from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join unnest(case when current_setting('server_version_num')::int>=170000 then array['TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] else array['TRUNCATE','REFERENCES','TRIGGER'] end) p where n.nspname='public' and c.relkind='r';
\ir ../../docs/release-review/public-nonrow-privileges-candidate.sql
do $$begin
 if exists(select 1 from lp_acl_before b join pg_class c on c.oid=b.oid where
 (b.s,b.i,b.u,b.d,b.relrowsecurity,b.relforcerowsecurity) is distinct from
 (has_table_privilege(b.r,c.oid,'SELECT'),has_table_privilege(b.r,c.oid,'INSERT'),has_table_privilege(b.r,c.oid,'UPDATE'),has_table_privilege(b.r,c.oid,'DELETE'),c.relrowsecurity,c.relforcerowsecurity)
 or b.columns is distinct from (select md5(coalesce(string_agg(a.attname||':'||coalesce(a.attacl::text,''),',' order by a.attnum),'')) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped)) then raise exception 'Row/column ACL or RLS drift';end if;
 if exists(select 1 from lp_service_before b where b.permitted is distinct from has_table_privilege('service_role',b.oid,b.p)) then raise exception 'service_role changed';end if;
 if exists(select 1 from lp_other_before b where
 b.policies is distinct from (select md5(coalesce(string_agg(to_jsonb(p)::text,',' order by schemaname,tablename,policyname),'')) from pg_policies p)
 or b.functions is distinct from (select md5(coalesce(string_agg(pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),',' order by p.oid),'')) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind in ('f','p') and (n.nspname='public' or n.nspname like 'workset_%'))
 or b.triggers is distinct from (select md5(coalesce(string_agg(pg_get_triggerdef(t.oid),',' order by t.oid),'')) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public')) then raise exception 'Policy/function/trigger drift';end if;
end$$;
create table public.lp_future_table_probe(id uuid primary key);
alter table public.lp_future_table_probe enable row level security;
do $$declare r text;p text;priv text[]:=array['TRUNCATE','REFERENCES','TRIGGER'];begin
 if current_setting('server_version_num')::int>=170000 then priv:=priv||array['MAINTAIN'];end if;
 foreach p in array priv loop
  foreach r in array array['anon','authenticated'] loop
   if has_table_privilege(r,'public.lp_future_table_probe',p) then raise exception 'Future table inherited % for %',p,r;end if;
  end loop;
  if not has_table_privilege('service_role','public.lp_future_table_probe',p) then raise exception 'service_role future grant changed';end if;
 end loop;
end$$;
drop table public.lp_future_table_probe;
\echo 'PASS scoped ACL revocations, unchanged DML/columns/RLS/functions/triggers/service_role and future postgres table defaults'
