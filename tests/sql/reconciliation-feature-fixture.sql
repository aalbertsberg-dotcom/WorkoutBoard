\set ON_ERROR_STOP on
\if :local_stack
-- Real local Supabase supplies Auth, roles and auth.uid()/auth.jwt().
\else
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator nologin;
create schema auth;
create table auth.users(id uuid primary key,email text,is_anonymous boolean not null default false,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid(),auth.jwt() to authenticated;
\endif
-- Reproduce the observed production public default ACL, including PG17 MAINTAIN.
alter default privileges for role postgres in schema public revoke all on tables from public,anon,authenticated,service_role;
alter default privileges for role postgres in schema public grant delete,truncate,references,trigger on tables to anon,authenticated,service_role;
do $$begin
 if current_setting('server_version_num')::int>=170000 then
 execute 'alter default privileges for role postgres in schema public grant maintain on tables to anon,authenticated,service_role';
 end if;
end$$;
create table public.profiles(id uuid primary key,display_name text);
create table public.workset_friendships(requester_user_id uuid not null references auth.users(id) on delete cascade,addressee_user_id uuid not null references auth.users(id) on delete cascade,status text not null default 'pending' check(status in ('pending','accepted','declined')),id uuid primary key default gen_random_uuid(),requester_display_name text not null,addressee_display_name text not null,created_at timestamptz not null default now(),responded_at timestamptz,check(requester_user_id<>addressee_user_id));
create unique index workset_friendships_pair_unique on public.workset_friendships(least(requester_user_id,addressee_user_id),greatest(requester_user_id,addressee_user_id));
create table public.program_group_invites(inviter_user_id uuid,recipient_user_id uuid,status text);
create table public.together_invites(sender_user_id uuid,recipient_user_id uuid,status text, sender_display_name text,created_at timestamptz,responded_at timestamptz,id uuid default gen_random_uuid());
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
\if :local_stack
\else
create schema storage;
create table storage.objects(id uuid primary key,owner uuid,bucket_id text,name text,owner_id text);
\endif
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
create table public.admin_users(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from public,anon,authenticated,service_role;
create function public.is_workout_admin() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.admin_users where user_id=auth.uid())$$;
revoke all on function public.is_workout_admin() from public,anon,authenticated,service_role;
grant execute on function public.is_workout_admin() to authenticated;
create table public.nutrition_device_daily(user_id uuid primary key);
alter table public.nutrition_device_daily enable row level security;
grant select on public.nutrition_device_daily to authenticated;
create policy fixture_nutrition_owner on public.nutrition_device_daily for select to authenticated using(user_id=auth.uid());

-- Production-like schema and gates; synthetic fixture only, no hosted calls.
alter table public.program_groups add column owner_user_id uuid;
alter table public.program_group_posts add column group_id uuid;
alter table public.workset_chats add column program_group_id uuid;
alter table public.program_group_invites add column group_id uuid;
alter table public.together_invites add column session_id uuid;
alter table public.together_invites add unique(session_id,recipient_user_id);
alter table public.community_activity add column training_session_id uuid;
create table public.shared_sessions(id uuid primary key,host_user_id uuid,status text);
create table public.training_sessions(id uuid primary key,user_id uuid,shared_session_id uuid);
create table public.program_group_members(group_id uuid,user_id uuid,joined_at timestamptz);
create table public.program_group_results(post_id uuid,training_session_id uuid,user_id uuid);
create table public.session_participants(session_id uuid,user_id uuid,joined_at timestamptz);
create table public.session_results(session_id uuid,user_id uuid);
create table public.workout_edit_audit(session_id uuid,user_id uuid);
create table public.progress_photos(id uuid primary key,user_id uuid);
create table public.one_rep_max_history(id uuid primary key,user_id uuid,changed_by uuid);
create table public.program_library(id uuid primary key,owner_user_id uuid,visibility text);
alter table public.profiles add column community_share_bodyweight boolean default false;
do $$declare t text;begin
 foreach t in array array['shared_sessions','training_sessions','program_group_members','program_group_results','session_participants','session_results','workout_edit_audit','progress_photos','one_rep_max_history','program_library'] loop
  execute format('alter table public.%I enable row level security',t);
 end loop;
end$$;
-- Match the existing relationship owner policy and old email RPC implementation.
drop policy fixture_read on public.workset_friendships;
\ir ../../supabase/migrations/20261110_workset_friends.sql
-- Emulate existing non-row ACL even when the legacy migration revoked anon.
grant truncate,references,trigger on public.workset_friendships to authenticated,service_role;
\ir ../../docs/release-review/phase-2-passive-production.sql
\ir ../../docs/release-review/phase-3a-dormant-storage.sql
\ir ../../docs/release-review/phase-3b-dormant-functions.sql
\ir ../../docs/release-review/guest-verification-access-candidate.sql
-- Role defaults in this fixture deliberately match the observed public table
-- defaults; existing friendship extra grants must be revoked by the candidate.
revoke insert,update,delete on public.workset_friendships from public,anon,authenticated,service_role;
grant select on public.workset_friendships to authenticated;
\ir ../../supabase/batch-f/wod_approval.sql
\ir ../../docs/username-friend-requests.sql
\echo 'Hardened feature migrations applied in disposable database'
