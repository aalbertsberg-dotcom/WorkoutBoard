\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.profiles(id uuid primary key,display_name text);
create table public.workset_friendships(requester_user_id uuid,addressee_user_id uuid,status text default 'pending',id uuid primary key default gen_random_uuid(),requester_display_name text,addressee_display_name text,created_at timestamptz default now(),responded_at timestamptz);
create table public.program_group_invites(inviter_user_id uuid,recipient_user_id uuid,status text);
create table public.together_invites(sender_user_id uuid,recipient_user_id uuid,status text);
create table public.workset_chats(id uuid primary key,kind text,created_by uuid,direct_pair text);
create table public.workset_chat_members(chat_id uuid,user_id uuid);
create table public.workset_chat_messages(id uuid primary key,chat_id uuid,sender_user_id uuid,body text);
create table public.workset_notifications(actor_user_id uuid,recipient_user_id uuid,body text);
create table public.community_activity(user_id uuid,title text);
-- Deliberately broad fixture policies exercise restrictive AND semantics.
do $$declare t text;begin
 foreach t in array array['workset_friendships','program_group_invites','together_invites','workset_chats','workset_chat_members','workset_chat_messages','workset_notifications','community_activity'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy fixture_read on public.%I for select to authenticated using(true)',t);
 end loop;
end$$;

-- This test loads the exact review candidates into the disposable CI database.
-- No external Supabase, actual account deletion, worker dispatch or provider calls.
create role service_role nologin bypassrls;
create role authenticator nologin;
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
grant execute on function auth.jwt() to authenticated;
create schema storage;
create table storage.objects(id uuid primary key,owner uuid);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;
create policy fixture_storage_owner on storage.objects for select to authenticated using(owner=auth.uid());
alter table public.profiles add column community_opt_in boolean default false,add column community_display_name text;
alter table public.community_activity add column id uuid default gen_random_uuid() primary key,add column display_name text,add column summary jsonb;
alter table public.workset_notifications add column kind text,add column related_id uuid;
alter table public.workset_chats add column title text,add column updated_at timestamptz default now();
create table public.program_groups(id uuid primary key,name text,program_name text);
create table public.program_group_posts(id uuid primary key,title text);
alter table public.program_groups enable row level security;
alter table public.program_group_posts enable row level security;
alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;
create policy fixture_profile_owner on public.profiles for select to authenticated using(id=auth.uid());
create function public.is_workout_admin() returns boolean language sql stable as $$select false$$;
create table public.nutrition_device_daily(user_id uuid primary key);
alter table public.nutrition_device_daily enable row level security;
grant select on public.nutrition_device_daily to authenticated;
create policy fixture_nutrition_owner on public.nutrition_device_daily for select to authenticated using(user_id=auth.uid());

insert into auth.users values
 ('00000000-0000-4000-8000-000000000001','a@example.test'),
 ('00000000-0000-4000-8000-000000000002','b@example.test');
insert into auth.sessions values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001',null),
 ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000002',null),
 ('00000000-0000-4000-8000-000000000033','00000000-0000-4000-8000-000000000001',now()-interval '1 minute');
insert into public.profiles(id,display_name,community_opt_in) values
 ('00000000-0000-4000-8000-000000000001','A',true),('00000000-0000-4000-8000-000000000002','B',true);
insert into public.nutrition_device_daily values ('00000000-0000-4000-8000-000000000001');
insert into storage.objects values ('00000000-0000-4000-8000-000000000044','00000000-0000-4000-8000-000000000001');
insert into public.community_activity(id,user_id,title) values
 ('00000000-0000-4000-8000-000000000055','00000000-0000-4000-8000-000000000002','Benign fixture post');
\ir ../../docs/release-review/phase-2-passive-production.sql

-- Verify all public tables and storage have both RLS and the restrictive gate.
do $$begin
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where c.relkind in ('r','p') and (n.nspname='public' or (n.nspname='storage' and c.relname='objects'))
 and (not c.relrowsecurity or not exists(select 1 from pg_policy p where p.polrelid=c.oid and p.polname='workset_active_account_gate' and not p.polpermissive))) then
  raise exception 'Missing account gate after combined migration';
 end if;
 if has_function_privilege('anon','public.workset_edge_account_active()','EXECUTE') or
 not has_function_privilege('authenticated','public.workset_edge_account_active()','EXECUTE') then
  raise exception 'Edge gate permissions incorrect';
 end if;
 if exists(select 1 from workset_deletion_private.requests) then raise exception 'Lifecycle table unexpectedly populated';end if;
end$$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000011"}',false);
do $$begin
 if not public.workset_edge_account_active() then raise exception 'Existing valid session rejected';end if;
 perform public.workset_require_active_data_request();
 if (select count(*) from public.profiles)<>1 or (select count(*) from public.nutrition_device_daily)<>1 or (select count(*) from storage.objects)<>1 or (select count(*) from public.community_activity)<>1 then raise exception 'Existing authorized data inaccessible';end if;
 if public.workset_report_content('community_post','00000000-0000-4000-8000-000000000055','spam',auth.uid()) is null then raise exception 'Report failed';end if;
 if exists(select 1 from public.workset_content_reports) then raise exception 'Report evidence leaked';end if;
 if not public.workset_set_user_block('00000000-0000-4000-8000-000000000002',true,auth.uid(),'Fixture peer') then raise exception 'Block failed';end if;
 if exists(select 1 from public.community_activity) then raise exception 'Blocked content visible';end if;
 if public.workset_set_user_block('00000000-0000-4000-8000-000000000002',false,auth.uid()) then raise exception 'Unblock failed';end if;
 if (select count(*) from public.community_activity)<>1 then raise exception 'Unblock did not restore visibility';end if;
end$$;

-- Wrong-owner, expired and absent session must fail closed without touching accounts.
do $$declare claims text;begin
 foreach claims in array array['{"session_id":"00000000-0000-4000-8000-000000000022"}','{"session_id":"00000000-0000-4000-8000-000000000033"}','{}','{"session_id":"malformed"}'] loop
  perform set_config('request.jwt.claims',claims,false);
  if public.workset_edge_account_active() then raise exception 'Invalid session accepted';end if;
  if exists(select 1 from public.profiles) or exists(select 1 from public.nutrition_device_daily) or exists(select 1 from storage.objects) or exists(select 1 from public.community_activity) then raise exception 'Invalid session can read protected data';end if;
  begin perform public.workset_require_active_data_request();raise exception 'Invalid session passed REST gate';exception when insufficient_privilege then null;end;
 end loop;
end$$;
reset role;
do $$begin
 if (select count(*) from auth.users)<>2 or (select count(*) from auth.sessions)<>3 or exists(select 1 from workset_deletion_private.requests) then raise exception 'Fixture accounts or lifecycle unexpectedly modified';end if;
end$$;
\echo 'Exact passive production phase 2 migration PASS (deletion execution absent)'

-- Verify the dormant Phase 3A data layer with the exact Phase 2 schema.
\ir ../../docs/release-review/phase-3a-dormant-storage.sql
do $$begin
 if exists(select 1 from workset_deletion_private.requests)
 or exists(select 1 from workset_deletion_private.completion_notices)
 or exists(select 1 from workset_deletion_private.reauth_attempts)
 or exists(select 1 from workset_deletion_private.final_erasure_authorizations)
 or exists(select 1 from workset_deletion_private.device_erasure_receipts) then
  raise exception 'Unexpected data in dormant tables';
 end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('workset_deletion_request','workset_deletion_claim','workset_deletion_worker','workset_deletion_request_for_session','workset_authorize_final_erasure','workset_complete_deletion_and_notice')) then
  raise exception 'Deletion execution unexpectedly enabled';
 end if;
end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000011"}',false);
do $$begin
 if not public.workset_edge_account_active() or (select count(*) from public.nutrition_device_daily)<>1 then raise exception 'Dormant storage altered existing user access';end if;
end$$;
reset role;
\echo 'Phase 3A dormant data layer PASS (no account deletion, email or scheduler activated)'

-- Extend the disposable fixture with the columns referenced by the canonical
-- shared-record dependency inventory. No real user schema export or data.
alter table public.program_groups add column owner_user_id uuid;
alter table public.program_group_posts add column group_id uuid;
alter table public.workset_chats add column program_group_id uuid;
alter table public.program_group_invites add column group_id uuid;
alter table public.together_invites add column session_id uuid;
alter table public.community_activity add column training_session_id uuid;
create table public.shared_sessions(id uuid primary key,host_user_id uuid);
create table public.training_sessions(id uuid primary key,user_id uuid);
create table public.program_group_members(group_id uuid,user_id uuid,joined_at timestamptz);
create table public.program_group_results(post_id uuid,training_session_id uuid,user_id uuid);
create table public.session_participants(session_id uuid,user_id uuid,joined_at timestamptz);
create table public.session_results(session_id uuid,user_id uuid);
create table public.workout_edit_audit(session_id uuid,user_id uuid);
create table public.progress_photos(id uuid primary key,user_id uuid);
create table public.one_rep_max_history(id uuid primary key,user_id uuid);
alter table auth.users add column banned_until timestamptz;
alter table storage.objects add column bucket_id text,add column name text,add column owner_id text;
-- The new fixture-only relations are protected; do not create exposed
-- unprotected tables even in this catalog-level acceptance.
do $$declare t text;begin
 foreach t in array array['shared_sessions','training_sessions','program_group_members','program_group_results','session_participants','session_results','workout_edit_audit','progress_photos','one_rep_max_history'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy workset_active_account_gate on public.%I as restrictive for all to authenticated using ((select workset_deletion_gate.current_account_active())) with check ((select workset_deletion_gate.current_account_active()))',t);
 end loop;
end$$;
\ir ../../docs/release-review/phase-3b-dormant-functions.sql
do $$begin
 if exists(select 1 from workset_deletion_private.requests) or (select count(*) from auth.users)<>2 or (select count(*) from auth.sessions)<>3 then raise exception 'Dormant definitions modified accounts';end if;
 if has_schema_privilege('service_role','workset_private','USAGE') then raise exception 'Internal helper schema exposed';end if;
end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000011"}',false);
do $$begin
 if not public.workset_edge_account_active() or (select count(*) from public.nutrition_device_daily)<>1 then raise exception 'Dormant definitions altered existing user access';end if;
end$$;
reset role;
\echo 'Phase 3B canonical definitions compiled, permissions denied, Auth trigger detached (no execution)'

-- Stopped-program history: fixture mirrors production status check, owner
-- policies and the already installed active-session gate.
create table public.user_program_tracking(id uuid primary key,user_id uuid not null references auth.users(id),status text not null,completed_at timestamptz,updated_at timestamptz default now(),constraint user_program_tracking_status_check check(status in ('tracking','paused','completed')));
alter table public.user_program_tracking enable row level security;
grant select,update on public.user_program_tracking to authenticated;
create policy fixture_tracking_read on public.user_program_tracking for select to authenticated using(user_id=auth.uid());
create policy fixture_tracking_update on public.user_program_tracking for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy workset_active_account_gate on public.user_program_tracking as restrictive for all to authenticated using ((select workset_deletion_gate.current_account_active())) with check ((select workset_deletion_gate.current_account_active()));
insert into public.user_program_tracking(id,user_id,status) values
 ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000001','paused'),
 ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000002','paused'),
 ('00000000-0000-4000-8000-000000000103','00000000-0000-4000-8000-000000000001','tracking'),
 ('00000000-0000-4000-8000-000000000104','00000000-0000-4000-8000-000000000001','paused');
\ir ../../docs/release-review/program-stop-preserve-history.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000011"}',false);
select public.cancel_program_tracking('00000000-0000-4000-8000-000000000101');
do $$begin
 if (select status from public.user_program_tracking where id='00000000-0000-4000-8000-000000000101') is distinct from 'cancelled' then raise exception 'Stopped history not preserved';end if;
 begin
  perform public.cancel_program_tracking('00000000-0000-4000-8000-000000000102');
  raise exception 'Cross-owner transition unexpectedly succeeded';
 exception when no_data_found then null;end;
 begin
  perform public.cancel_program_tracking('00000000-0000-4000-8000-000000000103');
  raise exception 'Active tracking transition unexpectedly succeeded';
 exception when no_data_found then null;end;
end$$;
select set_config('request.jwt.claims','{"session_id":"00000000-0000-4000-8000-000000000033"}',false);
do $$begin
 begin
  perform public.cancel_program_tracking('00000000-0000-4000-8000-000000000104');
  raise exception 'Expired-session transition unexpectedly succeeded';
 exception when no_data_found then null;end;
end$$;
reset role;
do $$begin
 if (select count(*) from public.user_program_tracking)<>4 or
 (select count(*) from public.user_program_tracking where status='cancelled')<>1 or
 (select count(*) from public.user_program_tracking where status='paused')<>2 then raise exception 'Tracking history altered unexpectedly';end if;
 if has_function_privilege('anon','public.cancel_program_tracking(uuid)','execute') or has_function_privilege('service_role','public.cancel_program_tracking(uuid)','execute') or not has_function_privilege('authenticated','public.cancel_program_tracking(uuid)','execute') then raise exception 'Invalid transition privileges';end if;
end$$;
\echo 'Stopped-program history preserved; cross-owner, active-run and expired-session transitions denied'
