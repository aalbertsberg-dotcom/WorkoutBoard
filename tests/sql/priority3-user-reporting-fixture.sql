-- Disposable PG17 fixtures only. No production identities or data.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key, verified boolean not null, active boolean not null);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function public.is_workout_admin() returns boolean language sql stable as $$select auth.uid()='00000000-0000-4000-8000-000000000003'::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid(),public.is_workout_admin() to authenticated;
create table public.profiles(id uuid primary key,community_opt_in boolean);
create table public.community_activity(id uuid primary key,user_id uuid,title text);
create table public.workset_notifications(kind text,related_id uuid,actor_user_id uuid,body text);
create table public.workset_chat_members(chat_id uuid,user_id uuid);
create table public.workset_chat_messages(id uuid primary key,chat_id uuid,sender_user_id uuid,body text);
create schema workset_deletion_gate;
create function workset_deletion_gate.current_account_active() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from auth.users where id=auth.uid() and active)$$;
create function workset_deletion_gate.current_email_verified() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from auth.users where id=auth.uid() and verified)$$;
create schema workset_block_private;
create table workset_block_private.blocks(a uuid,b uuid);
create table workset_block_private.hidden_chats(id uuid);
create function workset_block_private.pair_blocked(a uuid,b uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from workset_block_private.blocks t where (t.a=$1 and t.b=$2) or (t.a=$2 and t.b=$1))$$;
create function workset_block_private.direct_chat_visible(chat uuid) returns boolean language sql stable security definer set search_path='' as $$select not exists(select 1 from workset_block_private.hidden_chats where id=$1)$$;
-- Install the existing reporting schema first, then overlay exact live definitions.
