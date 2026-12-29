-- P3.3 disposable reproduction fixture. No live rows copied.
-- Public table columns, constraints, RLS, ACLs, trigger bodies and selected RPCs
-- extracted read-only from installed catalog. Auth/JWT and unrelated parent
-- tables below are synthetic interfaces only, NOT a full Supabase instance.
-- Run only in a fresh disposable database.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema workset_deletion_private;
create schema workset_deletion_gate;
create schema workset_block_private;
create schema workset_moderation_private;
create schema app_private;
create table auth.users(id uuid primary key,email text,is_anonymous boolean not null default false,email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
create table workset_deletion_private.requests(account_id uuid primary key,status text not null,lease_token uuid,lease_until timestamptz);
create table workset_moderation_private.text_rules(phrase text primary key);
create table workset_moderation_private.social_restrictions(user_id uuid primary key,expires_at timestamptz not null);
-- FK-only synthetic parent: no workout data or training implementation needed.
create table public.training_sessions(id uuid primary key);
set search_path=public;
revoke all on schema "app_private" from public,anon,authenticated,service_role;
revoke all on schema "auth" from public,anon,authenticated,service_role;
grant usage on schema "auth" to authenticated;
grant usage on schema "auth" to anon;
grant usage on schema "auth" to service_role;
revoke all on schema "workset_block_private" from public,anon,authenticated,service_role;
grant usage on schema "workset_block_private" to authenticated;
revoke all on schema "workset_deletion_gate" from public,anon,authenticated,service_role;
grant usage on schema "workset_deletion_gate" to authenticated;
revoke all on schema "workset_deletion_private" from public,anon,authenticated,service_role;
grant usage on schema "workset_deletion_private" to service_role;
revoke all on schema "workset_moderation_private" from public,anon,authenticated,service_role;
grant usage on schema "workset_moderation_private" to authenticated;

create table "public"."admin_users"(
 "user_id" uuid not null,
 "username" text not null,
 "created_at" timestamp with time zone default now() not null
);

create table "public"."profiles"(
 "id" uuid not null,
 "display_name" text,
 "current_week" integer default 1 not null,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null,
 "community_opt_in" boolean default false not null,
 "community_display_name" text,
 "community_share_bodyweight" boolean default false not null,
 "active_program" text default 'andy-hybrid-12'::text not null,
 "favorite_programs" text[] default '{}'::text[] not null,
 "workset_email_invites" boolean default true not null
);

create table "public"."program_group_invites"(
 "id" uuid default gen_random_uuid() not null,
 "group_id" uuid not null,
 "inviter_user_id" uuid not null,
 "recipient_user_id" uuid not null,
 "status" text default 'pending'::text not null,
 "created_at" timestamp with time zone default now() not null,
 "responded_at" timestamp with time zone
);

create table "public"."program_group_members"(
 "group_id" uuid not null,
 "user_id" uuid not null,
 "display_name" text not null,
 "share_workouts" boolean default true not null,
 "joined_at" timestamp with time zone default now() not null
);

create table "public"."program_group_posts"(
 "id" uuid default gen_random_uuid() not null,
 "group_id" uuid not null,
 "week" integer not null,
 "workout_key" text not null,
 "title" text not null,
 "first_completed_at" timestamp with time zone not null,
 "updated_at" timestamp with time zone not null
);

create table "public"."program_group_results"(
 "post_id" uuid not null,
 "user_id" uuid not null,
 "training_session_id" uuid not null,
 "display_name" text not null,
 "total_volume" numeric default 0 not null,
 "estimated_1rm" numeric,
 "completed_at" timestamp with time zone not null
);

create table "public"."program_groups"(
 "id" uuid default gen_random_uuid() not null,
 "owner_user_id" uuid not null,
 "name" text not null,
 "program_name" text not null,
 "join_code" text default upper(substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 12)) not null,
 "created_at" timestamp with time zone default now() not null
);

create table "public"."session_participants"(
 "session_id" uuid not null,
 "user_id" uuid not null,
 "display_name" text not null,
 "joined_at" timestamp with time zone default now() not null
);

create table "public"."session_results"(
 "session_id" uuid not null,
 "user_id" uuid not null,
 "workout" jsonb default '{}'::jsonb not null,
 "total_volume" numeric default 0 not null,
 "estimated_1rm" numeric,
 "completed_at" timestamp with time zone,
 "updated_at" timestamp with time zone default now() not null
);

create table "public"."shared_sessions"(
 "id" uuid default gen_random_uuid() not null,
 "join_code" text not null,
 "host_user_id" uuid not null,
 "program" text not null,
 "week" integer not null,
 "lift" text not null,
 "status" text default 'open'::text not null,
 "created_at" timestamp with time zone default now() not null,
 "completed_at" timestamp with time zone,
 "timer_started_at" timestamp with time zone,
 "timer_elapsed_seconds" integer default 0 not null,
 "session_note" text
);

create table "public"."together_invites"(
 "id" uuid default gen_random_uuid() not null,
 "session_id" uuid not null,
 "sender_user_id" uuid not null,
 "recipient_user_id" uuid not null,
 "sender_display_name" text not null,
 "status" text default 'pending'::text not null,
 "created_at" timestamp with time zone default now() not null,
 "responded_at" timestamp with time zone
);

create table "public"."workset_chat_members"(
 "chat_id" uuid not null,
 "user_id" uuid not null,
 "joined_at" timestamp with time zone default now() not null,
 "last_read_at" timestamp with time zone default now() not null
);

create table "public"."workset_chat_messages"(
 "id" uuid default gen_random_uuid() not null,
 "chat_id" uuid not null,
 "sender_user_id" uuid not null,
 "body" text not null,
 "created_at" timestamp with time zone default now() not null
);

create table "public"."workset_chats"(
 "id" uuid default gen_random_uuid() not null,
 "kind" text not null,
 "title" text default ''::text not null,
 "created_by" uuid not null,
 "direct_pair" text,
 "program_group_id" uuid,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null
);

create table "public"."workset_friendships"(
 "id" uuid default gen_random_uuid() not null,
 "requester_user_id" uuid not null,
 "addressee_user_id" uuid not null,
 "requester_display_name" text not null,
 "addressee_display_name" text not null,
 "status" text default 'pending'::text not null,
 "created_at" timestamp with time zone default now() not null,
 "responded_at" timestamp with time zone
);

create table "public"."workset_notifications"(
 "id" uuid default gen_random_uuid() not null,
 "recipient_user_id" uuid not null,
 "actor_user_id" uuid,
 "kind" text not null,
 "title" text not null,
 "body" text default ''::text not null,
 "related_id" uuid not null,
 "read_at" timestamp with time zone,
 "email_sent_at" timestamp with time zone,
 "email_claimed_at" timestamp with time zone,
 "created_at" timestamp with time zone default now() not null,
 "resolved_at" timestamp with time zone
);

create table "public"."workset_user_blocks"(
 "blocker_user_id" uuid not null,
 "blocked_user_id" uuid not null,
 "blocked_display_name" text default 'WorkSet member'::text not null,
 "created_at" timestamp with time zone default now() not null
);
alter table "public"."admin_users" add constraint "admin_users_pkey" PRIMARY KEY (user_id);
alter table "public"."admin_users" add constraint "admin_users_username_key" UNIQUE (username);
alter table "public"."profiles" add constraint "profiles_current_week_check" CHECK (((current_week >= 1) AND (current_week <= 12)));
alter table "public"."profiles" add constraint "profiles_pkey" PRIMARY KEY (id);
alter table "public"."program_group_invites" add constraint "program_group_invites_check" CHECK ((inviter_user_id <> recipient_user_id));
alter table "public"."program_group_invites" add constraint "program_group_invites_group_id_recipient_user_id_key" UNIQUE (group_id, recipient_user_id);
alter table "public"."program_group_invites" add constraint "program_group_invites_pkey" PRIMARY KEY (id);
alter table "public"."program_group_invites" add constraint "program_group_invites_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'declined'::text])));
alter table "public"."program_group_members" add constraint "program_group_members_pkey" PRIMARY KEY (group_id, user_id);
alter table "public"."program_group_posts" add constraint "program_group_posts_group_id_week_workout_key_key" UNIQUE (group_id, week, workout_key);
alter table "public"."program_group_posts" add constraint "program_group_posts_pkey" PRIMARY KEY (id);
alter table "public"."program_group_posts" add constraint "program_group_posts_week_check" CHECK (((week >= 1) AND (week <= 52)));
alter table "public"."program_group_results" add constraint "program_group_results_pkey" PRIMARY KEY (post_id, user_id);
alter table "public"."program_groups" add constraint "program_groups_join_code_key" UNIQUE (join_code);
alter table "public"."program_groups" add constraint "program_groups_name_check" CHECK (((char_length(TRIM(BOTH FROM name)) >= 2) AND (char_length(TRIM(BOTH FROM name)) <= 80)));
alter table "public"."program_groups" add constraint "program_groups_pkey" PRIMARY KEY (id);
alter table "public"."program_groups" add constraint "program_groups_program_name_check" CHECK (((char_length(TRIM(BOTH FROM program_name)) >= 2) AND (char_length(TRIM(BOTH FROM program_name)) <= 160)));
alter table "public"."session_participants" add constraint "session_participants_pkey" PRIMARY KEY (session_id, user_id);
alter table "public"."session_results" add constraint "session_results_pkey" PRIMARY KEY (session_id, user_id);
alter table "public"."shared_sessions" add constraint "shared_sessions_join_code_key" UNIQUE (join_code);
alter table "public"."shared_sessions" add constraint "shared_sessions_lift_check" CHECK ((lift = ANY (ARRAY['Squat'::text, 'Bench'::text, 'Deadlift'::text, 'Press'::text])));
alter table "public"."shared_sessions" add constraint "shared_sessions_pkey" PRIMARY KEY (id);
alter table "public"."shared_sessions" add constraint "shared_sessions_status_check" CHECK ((status = ANY (ARRAY['open'::text, 'completed'::text])));
alter table "public"."shared_sessions" add constraint "shared_sessions_week_check" CHECK (((week >= 1) AND (week <= 12)));
alter table "public"."together_invites" add constraint "together_invites_pkey" PRIMARY KEY (id);
alter table "public"."together_invites" add constraint "together_invites_session_id_recipient_user_id_key" UNIQUE (session_id, recipient_user_id);
alter table "public"."together_invites" add constraint "together_invites_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'declined'::text])));
alter table "public"."workset_chat_members" add constraint "workset_chat_members_pkey" PRIMARY KEY (chat_id, user_id);
alter table "public"."workset_chat_messages" add constraint "workset_chat_messages_body_check" CHECK (((length(btrim(body)) >= 1) AND (length(btrim(body)) <= 2000)));
alter table "public"."workset_chat_messages" add constraint "workset_chat_messages_pkey" PRIMARY KEY (id);
alter table "public"."workset_chats" add constraint "workset_chats_check" CHECK ((((kind = 'direct'::text) AND (direct_pair IS NOT NULL) AND (program_group_id IS NULL)) OR ((kind = 'program'::text) AND (program_group_id IS NOT NULL) AND (direct_pair IS NULL)) OR ((kind = 'group'::text) AND (direct_pair IS NULL) AND (program_group_id IS NULL))));
alter table "public"."workset_chats" add constraint "workset_chats_direct_pair_key" UNIQUE (direct_pair);
alter table "public"."workset_chats" add constraint "workset_chats_kind_check" CHECK ((kind = ANY (ARRAY['direct'::text, 'group'::text, 'program'::text])));
alter table "public"."workset_chats" add constraint "workset_chats_pkey" PRIMARY KEY (id);
alter table "public"."workset_chats" add constraint "workset_chats_program_group_id_key" UNIQUE (program_group_id);
alter table "public"."workset_friendships" add constraint "workset_friendships_not_self" CHECK ((requester_user_id <> addressee_user_id));
alter table "public"."workset_friendships" add constraint "workset_friendships_pkey" PRIMARY KEY (id);
alter table "public"."workset_friendships" add constraint "workset_friendships_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'declined'::text])));
alter table "public"."workset_notifications" add constraint "workset_notifications_kind_check" CHECK ((kind = ANY (ARRAY['friend_request'::text, 'friend_accepted'::text, 'live_invite'::text, 'program_invite'::text, 'chat_added'::text, 'message'::text])));
alter table "public"."workset_notifications" add constraint "workset_notifications_pkey" PRIMARY KEY (id);
alter table "public"."workset_notifications" add constraint "workset_notifications_recipient_user_id_kind_related_id_key" UNIQUE (recipient_user_id, kind, related_id);
alter table "public"."workset_user_blocks" add constraint "workset_user_blocks_blocked_display_name_check" CHECK (((char_length(blocked_display_name) >= 1) AND (char_length(blocked_display_name) <= 80)));
alter table "public"."workset_user_blocks" add constraint "workset_user_blocks_check" CHECK ((blocker_user_id <> blocked_user_id));
alter table "public"."workset_user_blocks" add constraint "workset_user_blocks_pkey" PRIMARY KEY (blocker_user_id, blocked_user_id);
alter table "public"."admin_users" add constraint "admin_users_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."profiles" add constraint "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."program_group_invites" add constraint "program_group_invites_group_id_fkey" FOREIGN KEY (group_id) REFERENCES program_groups(id) ON DELETE CASCADE;
alter table "public"."program_group_invites" add constraint "program_group_invites_inviter_user_id_fkey" FOREIGN KEY (inviter_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."program_group_invites" add constraint "program_group_invites_recipient_user_id_fkey" FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."program_group_members" add constraint "program_group_members_group_id_fkey" FOREIGN KEY (group_id) REFERENCES program_groups(id) ON DELETE CASCADE;
alter table "public"."program_group_members" add constraint "program_group_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."program_group_posts" add constraint "program_group_posts_group_id_fkey" FOREIGN KEY (group_id) REFERENCES program_groups(id) ON DELETE CASCADE;
alter table "public"."program_group_results" add constraint "program_group_results_post_id_fkey" FOREIGN KEY (post_id) REFERENCES program_group_posts(id) ON DELETE CASCADE;
alter table "public"."program_group_results" add constraint "program_group_results_training_session_id_fkey" FOREIGN KEY (training_session_id) REFERENCES training_sessions(id) ON DELETE CASCADE;
alter table "public"."program_group_results" add constraint "program_group_results_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."program_groups" add constraint "program_groups_owner_user_id_fkey" FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."session_participants" add constraint "session_participants_session_id_fkey" FOREIGN KEY (session_id) REFERENCES shared_sessions(id) ON DELETE CASCADE;
alter table "public"."session_participants" add constraint "session_participants_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."session_results" add constraint "session_results_session_id_fkey" FOREIGN KEY (session_id) REFERENCES shared_sessions(id) ON DELETE CASCADE;
alter table "public"."session_results" add constraint "session_results_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."shared_sessions" add constraint "shared_sessions_host_user_id_fkey" FOREIGN KEY (host_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."together_invites" add constraint "together_invites_recipient_user_id_fkey" FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."together_invites" add constraint "together_invites_sender_user_id_fkey" FOREIGN KEY (sender_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."together_invites" add constraint "together_invites_session_id_fkey" FOREIGN KEY (session_id) REFERENCES shared_sessions(id) ON DELETE CASCADE;
alter table "public"."workset_chat_members" add constraint "workset_chat_members_chat_id_fkey" FOREIGN KEY (chat_id) REFERENCES workset_chats(id) ON DELETE CASCADE;
alter table "public"."workset_chat_members" add constraint "workset_chat_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."workset_chat_messages" add constraint "workset_chat_messages_chat_id_fkey" FOREIGN KEY (chat_id) REFERENCES workset_chats(id) ON DELETE CASCADE;
alter table "public"."workset_chat_messages" add constraint "workset_chat_messages_sender_user_id_fkey" FOREIGN KEY (sender_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."workset_chats" add constraint "workset_chats_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."workset_chats" add constraint "workset_chats_program_group_id_fkey" FOREIGN KEY (program_group_id) REFERENCES program_groups(id) ON DELETE CASCADE;
alter table "public"."workset_friendships" add constraint "workset_friendships_addressee_user_id_fkey" FOREIGN KEY (addressee_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."workset_friendships" add constraint "workset_friendships_requester_user_id_fkey" FOREIGN KEY (requester_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."workset_notifications" add constraint "workset_notifications_actor_user_id_fkey" FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table "public"."workset_notifications" add constraint "workset_notifications_recipient_user_id_fkey" FOREIGN KEY (recipient_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."workset_user_blocks" add constraint "workset_user_blocks_blocked_user_id_fkey" FOREIGN KEY (blocked_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."workset_user_blocks" add constraint "workset_user_blocks_blocker_user_id_fkey" FOREIGN KEY (blocker_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

set check_function_bodies=off;

-- Installed body MD5: 71a11e79ca253e72c885bf92655351f5
CREATE OR REPLACE FUNCTION app_private.workset_chat_member_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare chat_row public.workset_chats%rowtype;
begin
 select * into chat_row from public.workset_chats where id=new.chat_id;
 if new.user_id<>chat_row.created_by then
   perform app_private.workset_notify(new.user_id,chat_row.created_by,'chat_added',
     'Added to a conversation',
     case when chat_row.kind='direct' then 'A friend started a private conversation.'
       else 'You were added to '||chat_row.title||'.' end,new.chat_id);
 end if;
 return new;
end;
$function$;
revoke all on function "app_private"."workset_chat_member_notification"() from public,anon,authenticated,service_role;
grant execute on function "app_private"."workset_chat_member_notification"() to public;

-- Installed body MD5: 0e6af8d11838aa40e95a8eb7f1d2b888
CREATE OR REPLACE FUNCTION app_private.workset_friend_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.status='pending' and (tg_op='INSERT' or old.status is distinct from 'pending'
   or old.created_at is distinct from new.created_at) then
   perform app_private.workset_notify(new.addressee_user_id,new.requester_user_id,
    'friend_request','New friend request',
    new.requester_display_name||' wants to connect on WorkSet.',new.id);
 elsif new.status='accepted' and tg_op='UPDATE' and old.status is distinct from 'accepted' then
   perform app_private.workset_notify(new.requester_user_id,new.addressee_user_id,
    'friend_accepted','Friend request accepted',
    new.addressee_display_name||' accepted your friend request.',new.id);
 end if;
 return new;
end;
$function$;
revoke all on function "app_private"."workset_friend_notification"() from public,anon,authenticated,service_role;
grant execute on function "app_private"."workset_friend_notification"() to public;

-- Installed body MD5: 31b85bebd4c2ad8cea126067c77d515e
CREATE OR REPLACE FUNCTION app_private.workset_group_invite_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare group_name text;
begin
 if new.status='pending' and (tg_op='INSERT' or old.status is distinct from 'pending'
   or old.created_at is distinct from new.created_at) then
  select g.name into group_name from public.program_groups g where g.id=new.group_id;
  perform app_private.workset_notify(new.recipient_user_id,new.inviter_user_id,
   'program_invite','Program group invitation',
   'Join '||coalesce(group_name,'a WorkSet group')||
   '. Accepting will share your future completed workouts for this program with group members. You can turn sharing off.',
   new.id);
 end if;
 return new;
end;
$function$;
revoke all on function "app_private"."workset_group_invite_notification"() from public,anon,authenticated,service_role;

-- Installed body MD5: e11d519dccef8716670fb6cc9508fcc5
CREATE OR REPLACE FUNCTION app_private.workset_live_invite_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.status='pending' and (tg_op='INSERT' or old.status is distinct from 'pending'
   or old.created_at is distinct from new.created_at) then
  perform app_private.workset_notify(new.recipient_user_id,new.sender_user_id,
   'live_invite','Workout invitation',
   new.sender_display_name||' invited you to train together.',new.id);
 end if;
 return new;
end;
$function$;
revoke all on function "app_private"."workset_live_invite_notification"() from public,anon,authenticated,service_role;
grant execute on function "app_private"."workset_live_invite_notification"() to public;

-- Installed body MD5: 0174e0715bce70edc0b8a51c5b89c4eb
CREATE OR REPLACE FUNCTION app_private.workset_message_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare member_id uuid;chat_title text;sender_name text;
begin
 select nullif(c.title,'') into chat_title from public.workset_chats c where c.id=new.chat_id;
 select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1),'Friend') into sender_name
  from auth.users u left join public.profiles p on p.id=u.id where u.id=new.sender_user_id;
 for member_id in select user_id from public.workset_chat_members where chat_id=new.chat_id and user_id<>new.sender_user_id loop
  perform app_private.workset_notify(member_id,new.sender_user_id,'message',
    coalesce(chat_title,'New message from '||sender_name),left(new.body,140),new.chat_id);
 end loop;
 return new;
end;
$function$;
revoke all on function "app_private"."workset_message_notification"() from public,anon,authenticated,service_role;
grant execute on function "app_private"."workset_message_notification"() to public;

-- Installed body MD5: c780e4e35baecc17b590e435d1161556
CREATE OR REPLACE FUNCTION app_private.workset_notify(p_recipient uuid, p_actor uuid, p_kind text, p_title text, p_body text, p_related uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if p_recipient is null or p_related is null or p_recipient=p_actor then return; end if;
 insert into public.workset_notifications(
  recipient_user_id,actor_user_id,kind,title,body,related_id)
 values(p_recipient,p_actor,p_kind,left(p_title,140),left(p_body,280),p_related)
 on conflict(recipient_user_id,kind,related_id) do update
 set actor_user_id=excluded.actor_user_id,title=excluded.title,body=excluded.body,
     created_at=now(),read_at=null,resolved_at=null,
     email_sent_at=case when public.workset_notifications.email_sent_at>now()-interval '24 hours'
       then public.workset_notifications.email_sent_at else null end,
     email_claimed_at=null;
end;
$function$;
revoke all on function "app_private"."workset_notify"(p_recipient uuid, p_actor uuid, p_kind text, p_title text, p_body text, p_related uuid) from public,anon,authenticated,service_role;

-- Installed body MD5: f1ded0273211a00f134320ffdadffa6d
CREATE OR REPLACE FUNCTION app_private.workset_resolve_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k text;receiver uuid;
begin
 if new.status='pending' or old.status=new.status then return new; end if;
 if tg_table_name='workset_friendships' then
   k:='friend_request';receiver:=new.addressee_user_id;
 elsif tg_table_name='together_invites' then
   k:='live_invite';receiver:=new.recipient_user_id;
 elsif tg_table_name='program_group_invites' then
   k:='program_invite';receiver:=new.recipient_user_id;
 else return new;
 end if;
 update public.workset_notifications
 set resolved_at=now(),read_at=coalesce(read_at,now())
 where recipient_user_id=receiver and kind=k and related_id=new.id;
 return new;
end;
$function$;
revoke all on function "app_private"."workset_resolve_notification"() from public,anon,authenticated,service_role;

-- Installed body MD5: 3ac983534cfd30800a654e1c4f16bdb4
CREATE OR REPLACE FUNCTION app_private.workset_sync_program_chat_members()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target_chat uuid;group_key uuid; member_key uuid;
begin
 if tg_op='INSERT' then group_key:=new.group_id;member_key:=new.user_id;
 else group_key:=old.group_id;member_key:=old.user_id; end if;
 select id into target_chat from public.workset_chats where program_group_id=group_key;
 if target_chat is null then return null; end if;
 if tg_op='INSERT' then
   insert into public.workset_chat_members(chat_id,user_id) values(target_chat,member_key) on conflict do nothing;
 else
   delete from public.workset_chat_members where chat_id=target_chat and user_id=member_key;
 end if;
 return null;
end;
$function$;
revoke all on function "app_private"."workset_sync_program_chat_members"() from public,anon,authenticated,service_role;
grant execute on function "app_private"."workset_sync_program_chat_members"() to public;

-- Installed body MD5: 697470bbaa39623fe1ae93dad06240cc
CREATE OR REPLACE FUNCTION public.create_program_group(group_name text, group_program text, member_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare group_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if length(trim(coalesce(group_name,''))) not between 2 and 80 or
     length(trim(coalesce(group_program,''))) not between 2 and 160 then
    raise exception 'Enter a group name and a program';
  end if;
  insert into public.program_groups(owner_user_id,name,program_name)
  values(auth.uid(),trim(group_name),trim(group_program)) returning id into group_id;
  insert into public.program_group_members(group_id,user_id,display_name)
  values(group_id,auth.uid(),left(coalesce(nullif(trim(member_name),''),'Member'),80));
  return group_id;
end;
$function$;
revoke all on function "public"."create_program_group"(group_name text, group_program text, member_name text) from public,anon,authenticated,service_role;
grant execute on function "public"."create_program_group"(group_name text, group_program text, member_name text) to authenticated;

-- Installed body MD5: f5b50079300506b8974d3c281d1ecea1
CREATE OR REPLACE FUNCTION public.invite_workset_friend_to_group(target_group uuid, friend_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); invite_id uuid;
begin
 if caller is null then raise exception 'Sign in required'; end if;
 if not exists(select 1 from public.program_groups g where g.id=target_group and g.owner_user_id=caller)
 then raise exception 'Only the group owner can invite friends'; end if;
 if friend_user_id=caller then raise exception 'You are already in this group'; end if;
 if not exists(select 1 from public.workset_friendships f
  where f.status='accepted' and
  ((f.requester_user_id=caller and f.addressee_user_id=friend_user_id) or
   (f.addressee_user_id=caller and f.requester_user_id=friend_user_id)))
 then raise exception 'Invite an accepted WorkSet friend'; end if;
 if exists(select 1 from public.program_group_members m where m.group_id=target_group and m.user_id=friend_user_id)
 then raise exception 'Already a group member'; end if;
 insert into public.program_group_invites(group_id,inviter_user_id,recipient_user_id)
 values(target_group,caller,friend_user_id)
 on conflict(group_id,recipient_user_id) do update set
 inviter_user_id=excluded.inviter_user_id,status='pending',responded_at=null,created_at=now()
 returning id into invite_id;
 return invite_id;
end;
$function$;
revoke all on function "public"."invite_workset_friend_to_group"(target_group uuid, friend_user_id uuid) from public,anon,authenticated,service_role;
grant execute on function "public"."invite_workset_friend_to_group"(target_group uuid, friend_user_id uuid) to authenticated;

-- Installed body MD5: da91ee3e65509a19954527ab34403795
CREATE OR REPLACE FUNCTION public.invite_workset_friend_to_session(target_session uuid, friend_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  sender_name text;
  invite_id uuid;
begin
  if caller is null then raise exception 'Authentication required'; end if;

  if not exists (
    select 1 from public.shared_sessions s
    where s.id=target_session
      and s.host_user_id=caller
      and s.status='open'
  ) then
    raise exception 'Only the host can invite friends to an open session';
  end if;

  if not exists (
    select 1 from public.workset_friendships f
    where f.status='accepted'
      and (
        (f.requester_user_id=caller and f.addressee_user_id=friend_user_id)
        or
        (f.requester_user_id=friend_user_id and f.addressee_user_id=caller)
      )
  ) then
    raise exception 'That user is not in your Workset friends';
  end if;

  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1))
    into sender_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where u.id=caller;

  insert into public.together_invites(
    session_id,sender_user_id,recipient_user_id,sender_display_name,status,created_at,responded_at
  )
  values(
    target_session,caller,friend_user_id,coalesce(sender_name,'Workset user'),'pending',now(),null
  )
  on conflict(session_id,recipient_user_id)
  do update set
    sender_user_id=excluded.sender_user_id,
    sender_display_name=excluded.sender_display_name,
    status='pending',
    created_at=now(),
    responded_at=null
  returning id into invite_id;

  return invite_id;
end;
$function$;
revoke all on function "public"."invite_workset_friend_to_session"(target_session uuid, friend_user_id uuid) from public,anon,authenticated,service_role;
grant execute on function "public"."invite_workset_friend_to_session"(target_session uuid, friend_user_id uuid) to authenticated;

-- Installed body MD5: 454aa21fd988cbaffdf458559818f8d1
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
  if caller is null then raise exception 'Authentication required'; end if;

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
revoke all on function "public"."invite_workset_user_by_email"(target_session uuid, target_email text) from public,anon,authenticated,service_role;
grant execute on function "public"."invite_workset_user_by_email"(target_session uuid, target_email text) to authenticated;

-- Installed body MD5: ed3ecf842f1fb36efde8f85f4247b5e6
CREATE OR REPLACE FUNCTION public.is_program_group_member(target_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null and exists(
    select 1 from public.program_group_members m
    where m.group_id=target_group and m.user_id=auth.uid()
  );
$function$;
revoke all on function "public"."is_program_group_member"(target_group uuid) from public,anon,authenticated,service_role;
grant execute on function "public"."is_program_group_member"(target_group uuid) to authenticated;

-- Installed body MD5: 66584080d2d436cbfeb24105f932f82a
CREATE OR REPLACE FUNCTION public.is_shared_session_member(target_session uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS E'\r\n  select exists (\r\n    select 1\r\n    from public.session_participants\r\n    where session_id = target_session\r\n      and user_id = auth.uid()\r\n  );\r\n';
revoke all on function "public"."is_shared_session_member"(target_session uuid) from public,anon,authenticated,service_role;
grant execute on function "public"."is_shared_session_member"(target_session uuid) to authenticated;

-- Installed body MD5: a4edbef05d8113cdc3467a837ab6179c
CREATE OR REPLACE FUNCTION public.is_workout_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS E'\r\n  select exists (\r\n    select 1\r\n    from public.admin_users\r\n    where user_id = auth.uid()\r\n  );\r\n';
revoke all on function "public"."is_workout_admin"() from public,anon,authenticated,service_role;
grant execute on function "public"."is_workout_admin"() to authenticated;

-- Installed body MD5: fbebf25ca9b55b9dc8033325ec3ef496
CREATE OR REPLACE FUNCTION public.is_workset_chat_member(target_chat uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() is not null and exists(
  select 1 from public.workset_chat_members cm where cm.chat_id=target_chat and cm.user_id=auth.uid()
 );
$function$;
revoke all on function "public"."is_workset_chat_member"(target_chat uuid) from public,anon,authenticated,service_role;
grant execute on function "public"."is_workset_chat_member"(target_chat uuid) to authenticated;

-- Installed body MD5: 42868dc0175ba468440096093470f267
CREATE OR REPLACE FUNCTION public.join_program_group(group_code text, member_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select id into target from public.program_groups
  where join_code=upper(trim(coalesce(group_code,'')));
  if target is null then raise exception 'No group found for that code'; end if;
  insert into public.program_group_members(group_id,user_id,display_name,share_workouts)
  values(target,auth.uid(),left(coalesce(nullif(trim(member_name),''),'Member'),80),true)
  on conflict(group_id,user_id) do nothing;
  return target;
end;
$function$;
revoke all on function "public"."join_program_group"(group_code text, member_name text) from public,anon,authenticated,service_role;
grant execute on function "public"."join_program_group"(group_code text, member_name text) to authenticated;

-- Installed body MD5: 6f3ab47d4ed4517b07230d4b09d62f75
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
  if caller is null then raise exception 'Authentication required'; end if;

  select u.id, coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into target_user,target_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where lower(u.email)=lower(trim(target_email))
  limit 1;

  if target_user is null then raise exception 'No Workset account found for that email'; end if;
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
revoke all on function "public"."request_workset_friend_by_email"(target_email text) from public,anon,authenticated,service_role;
grant execute on function "public"."request_workset_friend_by_email"(target_email text) to authenticated;

-- Installed body MD5: d0f471c5799bc00f05c3322188c1459d
CREATE OR REPLACE FUNCTION public.respond_to_together_invite(target_invite uuid, response text)
 RETURNS TABLE(session_id uuid, join_code text, invite_status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  inv public.together_invites%rowtype;
  code text;
  member_name text;
begin
  if caller is null then raise exception 'Authentication required'; end if;
  if response not in ('accepted','declined') then raise exception 'Invalid invite response'; end if;

  select * into inv
  from public.together_invites
  where id=target_invite and recipient_user_id=caller;

  if inv.id is null then raise exception 'Invite not found'; end if;

  if response='accepted' then
    select s.join_code into code
    from public.shared_sessions s
    where s.id=inv.session_id and s.status='open';

    if code is null then raise exception 'This session is no longer open'; end if;

    select coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
      into member_name
    from auth.users u
    left join public.profiles p on p.id=u.id
    where u.id=caller;

    insert into public.session_participants(session_id,user_id,display_name)
    values(inv.session_id,caller,coalesce(member_name,'Workset user'))
    on conflict on constraint session_participants_pkey
    do update set display_name=excluded.display_name;
  end if;

  update public.together_invites
  set status=response, responded_at=now()
  where id=inv.id;

  if code is null then
    select s.join_code into code from public.shared_sessions s where s.id=inv.session_id;
  end if;

  return query select inv.session_id, code, response;
end;
$function$;
revoke all on function "public"."respond_to_together_invite"(target_invite uuid, response text) from public,anon,authenticated,service_role;
grant execute on function "public"."respond_to_together_invite"(target_invite uuid, response text) to authenticated;

-- Installed body MD5: 64d39ad484699d686f888b4b4760d2d9
CREATE OR REPLACE FUNCTION public.respond_workset_program_group_invite(target_invite uuid, response text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();inv public.program_group_invites%rowtype; nm text;
begin
 if caller is null then raise exception 'Sign in required'; end if;
 if response not in ('accepted','declined') then raise exception 'Invalid response'; end if;
 select * into inv from public.program_group_invites
 where id=target_invite and recipient_user_id=caller and status='pending' for update;
 if not found then raise exception 'Invitation no longer pending'; end if;
 if response='accepted' then
  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1),'Member')
   into nm from auth.users u left join public.profiles p on p.id=u.id where u.id=caller;
  insert into public.program_group_members(group_id,user_id,display_name,share_workouts)
  values(inv.group_id,caller,left(coalesce(nm,'Member'),80),true)
  on conflict(group_id,user_id) do nothing;
 end if;
 update public.program_group_invites set status=response,responded_at=now() where id=inv.id;
 return inv.group_id;
end;
$function$;
revoke all on function "public"."respond_workset_program_group_invite"(target_invite uuid, response text) from public,anon,authenticated,service_role;
grant execute on function "public"."respond_workset_program_group_invite"(target_invite uuid, response text) to authenticated;

-- Installed body MD5: 577a9d0f71b92a4c5f0c02f10c63e29c
CREATE OR REPLACE FUNCTION public.send_workset_message(target_chat uuid, message_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();message_id uuid;content text:=btrim(coalesce(message_body,''));
begin
 if caller is null then raise exception 'Sign in required'; end if;
 if not exists(select 1 from public.workset_chat_members where chat_id=target_chat and user_id=caller)
 then raise exception 'Not a conversation member'; end if;
 if length(content)<1 or length(content)>2000 then raise exception 'Messages must be 1-2000 characters'; end if;
 if exists(select 1 from public.workset_chat_messages
  where chat_id=target_chat and sender_user_id=caller and created_at>now()-interval '500 milliseconds')
 then raise exception 'Please slow down'; end if;
 insert into public.workset_chat_messages(chat_id,sender_user_id,body)
 values(target_chat,caller,content) returning id into message_id;
 update public.workset_chats set updated_at=now() where id=target_chat;
 return message_id;
end;
$function$;
revoke all on function "public"."send_workset_message"(target_chat uuid, message_body text) from public,anon,authenticated,service_role;
grant execute on function "public"."send_workset_message"(target_chat uuid, message_body text) to authenticated;

-- Installed body MD5: c95089703e50a87fe614eaa3e546e3e6
CREATE OR REPLACE FUNCTION public.start_workset_direct_chat(friend_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); pair_key text; chat uuid;
begin
 if caller is null then raise exception 'Sign in required'; end if;
 if caller=friend_user_id or friend_user_id is null then raise exception 'Choose a friend'; end if;
 if not exists(select 1 from public.workset_friendships f where f.status='accepted'
  and ((f.requester_user_id=caller and f.addressee_user_id=friend_user_id)
   or(f.addressee_user_id=caller and f.requester_user_id=friend_user_id)))
 then raise exception 'You can message accepted friends'; end if;
 pair_key:=least(caller::text,friend_user_id::text)||':'||greatest(caller::text,friend_user_id::text);
 insert into public.workset_chats(kind,title,created_by,direct_pair)
 values('direct','',caller,pair_key)
 on conflict(direct_pair) do update set direct_pair=excluded.direct_pair returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id) values(chat,caller),(chat,friend_user_id)
 on conflict do nothing;
 return chat;
end;
$function$;
revoke all on function "public"."start_workset_direct_chat"(friend_user_id uuid) from public,anon,authenticated,service_role;
grant execute on function "public"."start_workset_direct_chat"(friend_user_id uuid) to authenticated;

-- Installed body MD5: fa3c6fe9bc5357b949fb7515e1cf03c6
CREATE OR REPLACE FUNCTION public.start_workset_group_chat(group_title text, friend_ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();chat uuid; friend uuid; count_members integer;
begin
 if caller is null then raise exception 'Sign in required'; end if;
 if length(btrim(coalesce(group_title,''))) not between 2 and 80 then raise exception 'Name the conversation'; end if;
 select count(distinct x) into count_members from unnest(friend_ids) x where x is not null and x<>caller;
 if count_members<2 or count_members>20 then raise exception 'Choose 2 to 20 friends'; end if;
 for friend in select distinct x from unnest(friend_ids) x where x is not null and x<>caller loop
   if not exists(select 1 from public.workset_friendships f where f.status='accepted'
     and ((f.requester_user_id=caller and f.addressee_user_id=friend)
      or(f.addressee_user_id=caller and f.requester_user_id=friend)))
   then raise exception 'All recipients must be accepted friends'; end if;
 end loop;
 insert into public.workset_chats(kind,title,created_by) values('group',btrim(group_title),caller)
 returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id) values(chat,caller);
 insert into public.workset_chat_members(chat_id,user_id)
 select chat,x from (select distinct u as x from unnest(friend_ids) u where u<>caller) q;
 return chat;
end;
$function$;
revoke all on function "public"."start_workset_group_chat"(group_title text, friend_ids uuid[]) from public,anon,authenticated,service_role;
grant execute on function "public"."start_workset_group_chat"(group_title text, friend_ids uuid[]) to authenticated;

-- Installed body MD5: 4e20cd9bf2bf1e927eb4507ad99e851a
CREATE OR REPLACE FUNCTION public.start_workset_program_chat(target_group uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();chat uuid;group_name text;
begin
 if caller is null then raise exception 'Sign in required'; end if;
 if not exists(select 1 from public.program_group_members where group_id=target_group and user_id=caller)
 then raise exception 'Join this group before messaging'; end if;
 select name into group_name from public.program_groups where id=target_group;
 insert into public.workset_chats(kind,title,created_by,program_group_id)
 values('program',coalesce(group_name,'Program group'),caller,target_group)
 on conflict(program_group_id) do update set title=excluded.title returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id)
 select chat,m.user_id from public.program_group_members m where m.group_id=target_group
 on conflict do nothing;
 return chat;
end;
$function$;
revoke all on function "public"."start_workset_program_chat"(target_group uuid) from public,anon,authenticated,service_role;
grant execute on function "public"."start_workset_program_chat"(target_group uuid) to authenticated;

-- Installed body MD5: b16fcd1ea24b7337c8a6418a9be731a3
CREATE OR REPLACE FUNCTION public.workset_set_user_block(p_peer uuid, p_block boolean, p_expected_user uuid, p_label text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select workset_block_private.set_block(p_peer,p_block,p_expected_user,p_label)
$function$;
revoke all on function "public"."workset_set_user_block"(p_peer uuid, p_block boolean, p_expected_user uuid, p_label text) from public,anon,authenticated,service_role;
grant execute on function "public"."workset_set_user_block"(p_peer uuid, p_block boolean, p_expected_user uuid, p_label text) to authenticated;

-- Installed body MD5: f0db20e4428f034898da11d59b1c1ec2
CREATE OR REPLACE FUNCTION workset_block_private.blocked_peer(p_peer uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() is not null and workset_block_private.pair_blocked(auth.uid(),p_peer)
$function$;
revoke all on function "workset_block_private"."blocked_peer"(p_peer uuid) from public,anon,authenticated,service_role;
grant execute on function "workset_block_private"."blocked_peer"(p_peer uuid) to authenticated;

-- Installed body MD5: 85441435fe08cee645000f6290f9004e
CREATE OR REPLACE FUNCTION workset_block_private.direct_chat_visible(p_chat uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() is not null
 and exists(select 1 from public.workset_chat_members cm where cm.chat_id=p_chat and cm.user_id=auth.uid())
 and not exists(select 1 from public.workset_chats c join public.workset_chat_members cm on cm.chat_id=c.id
 where c.id=p_chat and c.kind='direct' and workset_block_private.pair_blocked(auth.uid(),cm.user_id))
$function$;
revoke all on function "workset_block_private"."direct_chat_visible"(p_chat uuid) from public,anon,authenticated,service_role;
grant execute on function "workset_block_private"."direct_chat_visible"(p_chat uuid) to authenticated;

-- Installed body MD5: 0e2ddecf08d1b1cbf342dd8aa476c537
CREATE OR REPLACE FUNCTION workset_block_private.guard_chat_member()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare creator uuid; kind_value text;
begin
 select c.created_by,c.kind into creator,kind_value from public.workset_chats c where c.id=new.chat_id;
 if kind_value in ('direct','group') and creator<>new.user_id then
  perform workset_block_private.lock_pair(creator,new.user_id);
  if workset_block_private.pair_blocked(creator,new.user_id) then raise exception 'Member unavailable' using errcode='42501'; end if;
 end if;
 return new;
end
$function$;
revoke all on function "workset_block_private"."guard_chat_member"() from public,anon,authenticated,service_role;

-- Installed body MD5: aa32298216171dd4f04d1a1f8878da03
CREATE OR REPLACE FUNCTION workset_block_private.guard_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid; b uuid;
begin
 if new.status not in ('pending','accepted') then return new; end if;
 if tg_table_name='workset_friendships' then a:=new.requester_user_id;b:=new.addressee_user_id;
 elsif tg_table_name='program_group_invites' then a:=new.inviter_user_id;b:=new.recipient_user_id;
 else a:=new.sender_user_id;b:=new.recipient_user_id; end if;
 perform workset_block_private.lock_pair(a,b);
 if workset_block_private.pair_blocked(a,b) then raise exception 'Member unavailable' using errcode='42501'; end if;
 return new;
end
$function$;
revoke all on function "workset_block_private"."guard_contact"() from public,anon,authenticated,service_role;

-- Installed body MD5: 21d6bc66b4bcf791b387e2e7101dd685
CREATE OR REPLACE FUNCTION workset_block_private.guard_direct_chat()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid;b uuid; departing boolean:=false;
begin
 if new.kind<>'direct' then return new; end if;
 if tg_op='UPDATE' and old.kind='direct' and old.id=new.id then
  if old.direct_pair='deleted:'||old.id::text then
   raise exception 'Conversation retired' using errcode='42501';
  end if;
  if current_setting('role',true)='service_role'
    and old.direct_pair ~ '^[0-9a-fA-F-]{36}:[0-9a-fA-F-]{36}$'
    and (to_jsonb(new)-array['created_by','direct_pair','updated_at'])=(to_jsonb(old)-array['created_by','direct_pair','updated_at']) then
   a:=split_part(old.direct_pair,':',1)::uuid;b:=split_part(old.direct_pair,':',2)::uuid;
   -- The canonical worker already checks its account and lease. The trigger
   -- additionally requires a live purging participant and exact preservation.
   select exists(select 1 from workset_deletion_private.requests r
    where r.account_id in (a,b) and r.status='purging' and r.lease_token is not null
    and r.lease_until>clock_timestamp()) into departing;
   if departing and new.direct_pair='deleted:'||old.id::text and new.created_by=old.created_by then
    return new;
   end if;
   if new.direct_pair=old.direct_pair and new.created_by<>old.created_by
     and exists(select 1 from workset_deletion_private.requests r where r.account_id=old.created_by
       and r.status='purging' and r.lease_token is not null and r.lease_until>clock_timestamp())
     and exists(select 1 from public.workset_chat_members m where m.chat_id=old.id and m.user_id=new.created_by)
     and new.created_by in (a,b) then
    return new;
   end if;
  end if;
 end if;
 if new.direct_pair is null or new.direct_pair !~ '^[0-9a-fA-F-]{36}:[0-9a-fA-F-]{36}$' then
  raise exception 'Invalid direct conversation' using errcode='42501';
 end if;
 a:=split_part(new.direct_pair,':',1)::uuid;b:=split_part(new.direct_pair,':',2)::uuid;
 perform workset_block_private.lock_pair(a,b);
 if workset_block_private.pair_blocked(a,b) then raise exception 'Member unavailable' using errcode='42501';end if;
 return new;
end $function$;
revoke all on function "workset_block_private"."guard_direct_chat"() from public,anon,authenticated,service_role;

-- Installed body MD5: 6f88da1051802361b221616f9aaf34c1
CREATE OR REPLACE FUNCTION workset_block_private.guard_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare peer uuid;chat_kind text;
begin
 select kind into chat_kind from public.workset_chats where id=new.chat_id;
 if chat_kind='direct' then
  for peer in select user_id from public.workset_chat_members where chat_id=new.chat_id and user_id<>new.sender_user_id order by user_id loop
   perform workset_block_private.lock_pair(new.sender_user_id,peer);
   if workset_block_private.pair_blocked(new.sender_user_id,peer) then raise exception 'Member unavailable' using errcode='42501'; end if;
  end loop;
 end if;
 return new;
end
$function$;
revoke all on function "workset_block_private"."guard_message"() from public,anon,authenticated,service_role;

-- Installed body MD5: 625a66f05dbb48b22d4ddffe8f1e9760
CREATE OR REPLACE FUNCTION workset_block_private.guard_retired_chat_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from public.workset_chats c where c.id=new.chat_id
  and c.kind='direct' and c.direct_pair='deleted:'||c.id::text) then
  raise exception 'Conversation retired' using errcode='42501';
 end if;
 return new;
end $function$;
revoke all on function "workset_block_private"."guard_retired_chat_contact"() from public,anon,authenticated,service_role;

-- Installed body MD5: 3e1949ab5c219b62010f97d0bd012c0f
CREATE OR REPLACE FUNCTION workset_block_private.lock_pair(a uuid, b uuid)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-block:'||least(a,b)::text||':'||greatest(a,b)::text,0))
$function$;
revoke all on function "workset_block_private"."lock_pair"(a uuid, b uuid) from public,anon,authenticated,service_role;

-- Installed body MD5: 99f86d757cc5997a7ea4f4d68b9d8653
CREATE OR REPLACE FUNCTION workset_block_private.pair_blocked(a uuid, b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from public.workset_user_blocks x where (x.blocker_user_id=a and x.blocked_user_id=b) or (x.blocker_user_id=b and x.blocked_user_id=a))
$function$;
revoke all on function "workset_block_private"."pair_blocked"(a uuid, b uuid) from public,anon,authenticated,service_role;

-- Installed body MD5: f02ce3c7b0c463282ae5d35524ad768c
CREATE OR REPLACE FUNCTION workset_block_private.set_block(p_peer uuid, p_block boolean, p_expected_user uuid, p_label text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or p_peer is null or p_peer=caller or p_block is null
 or not exists(select 1 from auth.users u where u.id=p_peer) then raise exception 'Member unavailable' using errcode='42501'; end if;
 perform workset_block_private.lock_pair(caller,p_peer);
 if p_block then
  insert into public.workset_user_blocks(blocker_user_id,blocked_user_id,blocked_display_name)
  values(caller,p_peer,case when nullif(btrim(p_label),'') is not null and strpos(p_label,'@')=0 then left(btrim(p_label),80) else 'WorkSet member' end) on conflict do nothing;
 else
  delete from public.workset_user_blocks where blocker_user_id=caller and blocked_user_id=p_peer;
 end if;
 return p_block;
end
$function$;
revoke all on function "workset_block_private"."set_block"(p_peer uuid, p_block boolean, p_expected_user uuid, p_label text) from public,anon,authenticated,service_role;
grant execute on function "workset_block_private"."set_block"(p_peer uuid, p_block boolean, p_expected_user uuid, p_label text) to authenticated;

-- Installed body MD5: 286e58ac99c4b980f5e8818038b85ace
CREATE OR REPLACE FUNCTION workset_block_private.suppress_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.actor_user_id is not null then
  perform workset_block_private.lock_pair(new.actor_user_id,new.recipient_user_id);
  if workset_block_private.pair_blocked(new.actor_user_id,new.recipient_user_id) then return null; end if;
 end if;
 return new;
end
$function$;
revoke all on function "workset_block_private"."suppress_notification"() from public,anon,authenticated,service_role;

-- Installed body MD5: 858acc478c71c8b30bdb34b9df45820c
CREATE OR REPLACE FUNCTION workset_deletion_gate.current_account_active()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); session_claim text:=auth.jwt()->>'session_id';
begin
 if actor is null or session_claim is null or session_claim !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 return exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.id=session_claim::uuid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp()))
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=actor and d.status<>'active');
end $function$;
revoke all on function "workset_deletion_gate"."current_account_active"() from public,anon,authenticated,service_role;
grant execute on function "workset_deletion_gate"."current_account_active"() to authenticated;

-- Installed body MD5: 082551968d1689c5a0eae54866daad82
CREATE OR REPLACE FUNCTION workset_deletion_gate.current_email_verified()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false' and exists (
  select 1 from auth.users u where u.id=auth.uid()
   and u.is_anonymous is false and u.email is not null and u.email_confirmed_at is not null
 )
$function$;
revoke all on function "workset_deletion_gate"."current_email_verified"() from public,anon,authenticated,service_role;
grant execute on function "workset_deletion_gate"."current_email_verified"() to authenticated;

-- Installed body MD5: 926a0887896837e58cb772b81a565cd7
CREATE OR REPLACE FUNCTION workset_moderation_private.assert_shareable_text(p_text text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare normalized text;
begin
 normalized:=' '||btrim(regexp_replace(lower(normalize(coalesce(p_text,''),NFKC)),'[^[:alnum:]]+',' ','g'))||' ';
 if exists(select 1 from workset_moderation_private.text_rules r where strpos(normalized,' '||r.phrase||' ')>0) then
  raise exception 'This content cannot be shared. Please revise it.' using errcode='22023';
 end if;
end $function$;
revoke all on function "workset_moderation_private"."assert_shareable_text"(p_text text) from public,anon,authenticated,service_role;

-- Installed body MD5: c1c5d5c12ec307040816f2fa0f1211d3
CREATE OR REPLACE FUNCTION workset_moderation_private.guard_social_content()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid; field text; value jsonb; incoming jsonb:=to_jsonb(new); previous jsonb;
begin
 if tg_op='UPDATE' then previous:=to_jsonb(old); end if;
 if tg_table_name='workset_chat_messages' then
  actor:=new.sender_user_id;
  if tg_op='UPDATE' and new.body is not distinct from old.body then return new;end if;
  perform workset_moderation_private.assert_shareable_text(new.body);
 elsif tg_table_name='community_activity' then
  actor:=new.user_id;
  if tg_op='UPDATE' and (incoming->'title',incoming->'display_name',incoming->'summary') is not distinct from (previous->'title',previous->'display_name',previous->'summary') then return new;end if;
  foreach field in array array['title','display_name'] loop
   if tg_op='INSERT' or incoming->field is distinct from previous->field then
    perform workset_moderation_private.assert_shareable_text(incoming->>field);
   end if;
  end loop;
  if tg_op='INSERT' or incoming->'summary' is distinct from previous->'summary' then
   -- Scan string values individually, never JSON keys or numbers.
   for value in select jsonb_path_query(incoming->'summary','$.** ? (@.type() == "string")') loop
    perform workset_moderation_private.assert_shareable_text(value #>> '{}');
   end loop;
  end if;
 else
  raise exception 'Unexpected social filter surface' using errcode='22023';
 end if;
 if exists(select 1 from workset_moderation_private.social_restrictions where user_id=actor and expires_at>now()) then
  raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
 end if;
 return new;
end $function$;
revoke all on function "workset_moderation_private"."guard_social_content"() from public,anon,authenticated,service_role;

-- Installed body MD5: a8e371a57ea69bafbf93619bfc6abc0d
CREATE OR REPLACE FUNCTION workset_moderation_private.guard_social_labels()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare field text; incoming jsonb:=to_jsonb(new); previous jsonb;
begin
 if tg_op='UPDATE' then previous:=to_jsonb(old);end if;
 foreach field in array tg_argv loop
  if tg_op='INSERT' or incoming->field is distinct from previous->field then
   perform workset_moderation_private.assert_shareable_text(incoming->>field);
  end if;
 end loop;
 return new;
end $function$;
revoke all on function "workset_moderation_private"."guard_social_labels"() from public,anon,authenticated,service_role;

set check_function_bodies=on;

alter table "public"."admin_users" enable row level security;
revoke all on "public"."admin_users" from public,anon,authenticated,service_role;
create policy "admin_users_admin_select" on "public"."admin_users" as PERMISSIVE for SELECT to authenticated using (is_workout_admin());
create policy "workset_active_account_gate" on "public"."admin_users" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."admin_users" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));

alter table "public"."profiles" enable row level security;
revoke all on "public"."profiles" from public,anon,authenticated,service_role;
grant INSERT on "public"."profiles" to authenticated;
grant SELECT on "public"."profiles" to authenticated;
grant UPDATE on "public"."profiles" to authenticated;
grant DELETE on "public"."profiles" to authenticated;
create policy "profiles_admin_all" on "public"."profiles" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "profiles_own_rows" on "public"."profiles" as PERMISSIVE for ALL to authenticated using ((id = auth.uid())) with check ((id = auth.uid()));
create policy "workset_active_account_gate" on "public"."profiles" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_profile_sharing" on "public"."profiles" as RESTRICTIVE for ALL to authenticated using ((( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) OR (id = auth.uid()))) with check ((( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified) OR ((id = auth.uid()) AND (community_opt_in IS FALSE) AND (community_share_bodyweight IS FALSE))));
CREATE TRIGGER workset_moderation_community_name BEFORE INSERT OR UPDATE OF community_display_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION workset_moderation_private.guard_social_labels('community_display_name');

alter table "public"."program_group_invites" enable row level security;
revoke all on "public"."program_group_invites" from public,anon,authenticated,service_role;
grant SELECT on "public"."program_group_invites" to authenticated;
create policy "blocked_group_invite_visibility" on "public"."program_group_invites" as RESTRICTIVE for SELECT to authenticated using (((NOT workset_block_private.blocked_peer(inviter_user_id)) AND (NOT workset_block_private.blocked_peer(recipient_user_id))));
create policy "program_group_invites_parties_read" on "public"."program_group_invites" as PERMISSIVE for SELECT to authenticated using (((recipient_user_id = ( SELECT auth.uid() AS uid)) OR (inviter_user_id = ( SELECT auth.uid() AS uid))));
create policy "workset_active_account_gate" on "public"."program_group_invites" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."program_group_invites" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_block_group_invite_guard BEFORE INSERT OR UPDATE ON public.program_group_invites FOR EACH ROW EXECUTE FUNCTION workset_block_private.guard_contact();
CREATE TRIGGER workset_group_invite_alert AFTER INSERT OR UPDATE ON public.program_group_invites FOR EACH ROW EXECUTE FUNCTION app_private.workset_group_invite_notification();
CREATE TRIGGER workset_resolve_program_invite AFTER UPDATE OF status ON public.program_group_invites FOR EACH ROW EXECUTE FUNCTION app_private.workset_resolve_notification();

alter table "public"."program_group_members" enable row level security;
revoke all on "public"."program_group_members" from public,anon,authenticated,service_role;
grant SELECT on "public"."program_group_members" to authenticated;
create policy "group_members_read" on "public"."program_group_members" as PERMISSIVE for SELECT to authenticated using (is_program_group_member(group_id));
create policy "workset_active_account_gate" on "public"."program_group_members" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."program_group_members" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_program_chat_sync AFTER INSERT OR DELETE ON public.program_group_members FOR EACH ROW EXECUTE FUNCTION app_private.workset_sync_program_chat_members();

alter table "public"."program_group_posts" enable row level security;
revoke all on "public"."program_group_posts" from public,anon,authenticated,service_role;
grant SELECT on "public"."program_group_posts" to authenticated;
create policy "group_posts_read" on "public"."program_group_posts" as PERMISSIVE for SELECT to authenticated using (is_program_group_member(group_id));
create policy "workset_active_account_gate" on "public"."program_group_posts" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."program_group_posts" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_moderation_group_post_labels BEFORE INSERT OR UPDATE OF title ON public.program_group_posts FOR EACH ROW EXECUTE FUNCTION workset_moderation_private.guard_social_labels('title');

alter table "public"."program_group_results" enable row level security;
revoke all on "public"."program_group_results" from public,anon,authenticated,service_role;
grant SELECT on "public"."program_group_results" to authenticated;
create policy "group_results_read" on "public"."program_group_results" as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM program_group_posts p
  WHERE ((p.id = program_group_results.post_id) AND is_program_group_member(p.group_id)))));
create policy "workset_active_account_gate" on "public"."program_group_results" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."program_group_results" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));

alter table "public"."program_groups" enable row level security;
revoke all on "public"."program_groups" from public,anon,authenticated,service_role;
grant SELECT on "public"."program_groups" to authenticated;
create policy "group_member_read" on "public"."program_groups" as PERMISSIVE for SELECT to authenticated using (is_program_group_member(id));
create policy "workset_active_account_gate" on "public"."program_groups" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."program_groups" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_moderation_group_labels BEFORE INSERT OR UPDATE OF name, program_name ON public.program_groups FOR EACH ROW EXECUTE FUNCTION workset_moderation_private.guard_social_labels('name', 'program_name');

alter table "public"."session_participants" enable row level security;
revoke all on "public"."session_participants" from public,anon,authenticated,service_role;
grant INSERT on "public"."session_participants" to authenticated;
grant SELECT on "public"."session_participants" to authenticated;
grant UPDATE on "public"."session_participants" to authenticated;
grant DELETE on "public"."session_participants" to authenticated;
create policy "session_participants_admin_all" on "public"."session_participants" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "session_participants_delete" on "public"."session_participants" as PERMISSIVE for DELETE to authenticated using ((user_id = auth.uid()));
create policy "session_participants_insert" on "public"."session_participants" as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM shared_sessions
  WHERE ((shared_sessions.id = session_participants.session_id) AND (shared_sessions.status = 'open'::text))))));
create policy "session_participants_select" on "public"."session_participants" as PERMISSIVE for SELECT to authenticated using (((user_id = auth.uid()) OR is_shared_session_member(session_id)));
create policy "workset_active_account_gate" on "public"."session_participants" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."session_participants" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));

alter table "public"."session_results" enable row level security;
revoke all on "public"."session_results" from public,anon,authenticated,service_role;
grant INSERT on "public"."session_results" to authenticated;
grant SELECT on "public"."session_results" to authenticated;
grant UPDATE on "public"."session_results" to authenticated;
grant DELETE on "public"."session_results" to authenticated;
create policy "session_results_admin_all" on "public"."session_results" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "session_results_delete" on "public"."session_results" as PERMISSIVE for DELETE to authenticated using ((user_id = auth.uid()));
create policy "session_results_insert" on "public"."session_results" as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND is_shared_session_member(session_id)));
create policy "session_results_select" on "public"."session_results" as PERMISSIVE for SELECT to authenticated using (is_shared_session_member(session_id));
create policy "session_results_update" on "public"."session_results" as PERMISSIVE for UPDATE to authenticated using (((user_id = auth.uid()) AND is_shared_session_member(session_id))) with check (((user_id = auth.uid()) AND is_shared_session_member(session_id)));
create policy "workset_active_account_gate" on "public"."session_results" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."session_results" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));

alter table "public"."shared_sessions" enable row level security;
revoke all on "public"."shared_sessions" from public,anon,authenticated,service_role;
grant INSERT on "public"."shared_sessions" to authenticated;
grant SELECT on "public"."shared_sessions" to authenticated;
grant UPDATE on "public"."shared_sessions" to authenticated;
grant DELETE on "public"."shared_sessions" to authenticated;
create policy "shared_sessions_admin_all" on "public"."shared_sessions" as PERMISSIVE for ALL to authenticated using (is_workout_admin()) with check (is_workout_admin());
create policy "shared_sessions_delete" on "public"."shared_sessions" as PERMISSIVE for DELETE to authenticated using ((host_user_id = auth.uid()));
create policy "shared_sessions_insert" on "public"."shared_sessions" as PERMISSIVE for INSERT to authenticated with check ((host_user_id = auth.uid()));
create policy "shared_sessions_select" on "public"."shared_sessions" as PERMISSIVE for SELECT to authenticated using (((status = 'open'::text) OR (host_user_id = auth.uid()) OR is_shared_session_member(id)));
create policy "shared_sessions_update" on "public"."shared_sessions" as PERMISSIVE for UPDATE to authenticated using ((host_user_id = auth.uid())) with check ((host_user_id = auth.uid()));
create policy "workset_active_account_gate" on "public"."shared_sessions" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."shared_sessions" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));

alter table "public"."together_invites" enable row level security;
revoke all on "public"."together_invites" from public,anon,authenticated,service_role;
grant SELECT on "public"."together_invites" to authenticated;
create policy "blocked_live_invite_visibility" on "public"."together_invites" as RESTRICTIVE for SELECT to authenticated using (((NOT workset_block_private.blocked_peer(sender_user_id)) AND (NOT workset_block_private.blocked_peer(recipient_user_id))));
create policy "together_invites_select_own" on "public"."together_invites" as PERMISSIVE for SELECT to authenticated using (((( SELECT auth.uid() AS uid) IS NOT NULL) AND ((( SELECT auth.uid() AS uid) = recipient_user_id) OR (( SELECT auth.uid() AS uid) = sender_user_id))));
create policy "workset_active_account_gate" on "public"."together_invites" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."together_invites" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_block_live_invite_guard BEFORE INSERT OR UPDATE ON public.together_invites FOR EACH ROW EXECUTE FUNCTION workset_block_private.guard_contact();
CREATE TRIGGER workset_live_invite_alert AFTER INSERT OR UPDATE ON public.together_invites FOR EACH ROW EXECUTE FUNCTION app_private.workset_live_invite_notification();
CREATE TRIGGER workset_resolve_live_invite AFTER UPDATE OF status ON public.together_invites FOR EACH ROW EXECUTE FUNCTION app_private.workset_resolve_notification();

alter table "public"."workset_chat_members" enable row level security;
revoke all on "public"."workset_chat_members" from public,anon,authenticated,service_role;
grant SELECT on "public"."workset_chat_members" to authenticated;
create policy "blocked_member_visibility" on "public"."workset_chat_members" as RESTRICTIVE for SELECT to authenticated using (workset_block_private.direct_chat_visible(chat_id));
create policy "workset_active_account_gate" on "public"."workset_chat_members" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_chat_members_member_read" on "public"."workset_chat_members" as PERMISSIVE for SELECT to authenticated using (is_workset_chat_member(chat_id));
create policy "workset_verified_community" on "public"."workset_chat_members" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_block_chat_member_guard BEFORE INSERT ON public.workset_chat_members FOR EACH ROW EXECUTE FUNCTION workset_block_private.guard_chat_member();
CREATE TRIGGER workset_chat_member_alert AFTER INSERT ON public.workset_chat_members FOR EACH ROW EXECUTE FUNCTION app_private.workset_chat_member_notification();
CREATE TRIGGER workset_retired_member_guard BEFORE INSERT ON public.workset_chat_members FOR EACH ROW EXECUTE FUNCTION workset_block_private.guard_retired_chat_contact();

alter table "public"."workset_chat_messages" enable row level security;
revoke all on "public"."workset_chat_messages" from public,anon,authenticated,service_role;
grant SELECT on "public"."workset_chat_messages" to authenticated;
create policy "blocked_message_visibility" on "public"."workset_chat_messages" as RESTRICTIVE for SELECT to authenticated using ((workset_block_private.direct_chat_visible(chat_id) AND (NOT workset_block_private.blocked_peer(sender_user_id))));
create policy "workset_active_account_gate" on "public"."workset_chat_messages" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_messages_member_read" on "public"."workset_chat_messages" as PERMISSIVE for SELECT to authenticated using (is_workset_chat_member(chat_id));
create policy "workset_verified_community" on "public"."workset_chat_messages" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_block_message_guard BEFORE INSERT ON public.workset_chat_messages FOR EACH ROW EXECUTE FUNCTION workset_block_private.guard_message();
CREATE TRIGGER workset_message_alert AFTER INSERT ON public.workset_chat_messages FOR EACH ROW EXECUTE FUNCTION app_private.workset_message_notification();
CREATE TRIGGER workset_moderation_message_guard BEFORE INSERT OR UPDATE OF body ON public.workset_chat_messages FOR EACH ROW EXECUTE FUNCTION workset_moderation_private.guard_social_content();
CREATE TRIGGER workset_retired_message_guard BEFORE INSERT ON public.workset_chat_messages FOR EACH ROW EXECUTE FUNCTION workset_block_private.guard_retired_chat_contact();

alter table "public"."workset_chats" enable row level security;
revoke all on "public"."workset_chats" from public,anon,authenticated,service_role;
grant SELECT on "public"."workset_chats" to authenticated;
create policy "blocked_chat_visibility" on "public"."workset_chats" as RESTRICTIVE for SELECT to authenticated using (workset_block_private.direct_chat_visible(id));
create policy "workset_active_account_gate" on "public"."workset_chats" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_chats_member_read" on "public"."workset_chats" as PERMISSIVE for SELECT to authenticated using (is_workset_chat_member(id));
create policy "workset_verified_community" on "public"."workset_chats" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_block_direct_chat_guard BEFORE INSERT OR UPDATE ON public.workset_chats FOR EACH ROW EXECUTE FUNCTION workset_block_private.guard_direct_chat();
CREATE TRIGGER workset_moderation_chat_labels BEFORE INSERT OR UPDATE OF title ON public.workset_chats FOR EACH ROW EXECUTE FUNCTION workset_moderation_private.guard_social_labels('title');

alter table "public"."workset_friendships" enable row level security;
revoke all on "public"."workset_friendships" from public,anon,authenticated,service_role;
grant SELECT on "public"."workset_friendships" to authenticated;
create policy "blocked_friend_visibility" on "public"."workset_friendships" as RESTRICTIVE for SELECT to authenticated using (((NOT workset_block_private.blocked_peer(requester_user_id)) AND (NOT workset_block_private.blocked_peer(addressee_user_id))));
create policy "workset_active_account_gate" on "public"."workset_friendships" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_friendships_select_own" on "public"."workset_friendships" as PERMISSIVE for SELECT to authenticated using (((( SELECT auth.uid() AS uid) IS NOT NULL) AND ((requester_user_id = ( SELECT auth.uid() AS uid)) OR (addressee_user_id = ( SELECT auth.uid() AS uid)))));
create policy "workset_verified_community" on "public"."workset_friendships" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_block_friend_guard BEFORE INSERT OR UPDATE ON public.workset_friendships FOR EACH ROW EXECUTE FUNCTION workset_block_private.guard_contact();
CREATE TRIGGER workset_friend_alert AFTER INSERT OR UPDATE ON public.workset_friendships FOR EACH ROW EXECUTE FUNCTION app_private.workset_friend_notification();
CREATE TRIGGER workset_resolve_friend_request AFTER UPDATE OF status ON public.workset_friendships FOR EACH ROW EXECUTE FUNCTION app_private.workset_resolve_notification();

alter table "public"."workset_notifications" enable row level security;
revoke all on "public"."workset_notifications" from public,anon,authenticated,service_role;
grant SELECT on "public"."workset_notifications" to authenticated;
create policy "blocked_notification_visibility" on "public"."workset_notifications" as RESTRICTIVE for SELECT to authenticated using ((NOT workset_block_private.blocked_peer(actor_user_id)));
create policy "workset_active_account_gate" on "public"."workset_notifications" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_notifications_recipient_read" on "public"."workset_notifications" as PERMISSIVE for SELECT to authenticated using ((recipient_user_id = ( SELECT auth.uid() AS uid)));
create policy "workset_verified_community" on "public"."workset_notifications" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));
CREATE TRIGGER workset_block_notification_guard BEFORE INSERT OR UPDATE ON public.workset_notifications FOR EACH ROW EXECUTE FUNCTION workset_block_private.suppress_notification();

alter table "public"."workset_user_blocks" enable row level security;
revoke all on "public"."workset_user_blocks" from public,anon,authenticated,service_role;
grant SELECT on "public"."workset_user_blocks" to authenticated;
create policy "blocks_owner_read" on "public"."workset_user_blocks" as PERMISSIVE for SELECT to authenticated using ((blocker_user_id = ( SELECT auth.uid() AS uid)));
create policy "workset_active_account_gate" on "public"."workset_user_blocks" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_account_active() AS current_account_active)) with check (( SELECT workset_deletion_gate.current_account_active() AS current_account_active));
create policy "workset_verified_community" on "public"."workset_user_blocks" as RESTRICTIVE for ALL to authenticated using (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified)) with check (( SELECT workset_deletion_gate.current_email_verified() AS current_email_verified));

-- Verify every installed body was copied byte-for-byte into the fixture.
do $fingerprints$ begin
 if (select md5(prosrc) from pg_proc where oid='app_private.workset_chat_member_notification()'::regprocedure) is distinct from '71a11e79ca253e72c885bf92655351f5' then raise exception 'Fixture body drift: app_private.workset_chat_member_notification'; end if;
 if (select md5(prosrc) from pg_proc where oid='app_private.workset_friend_notification()'::regprocedure) is distinct from '0e6af8d11838aa40e95a8eb7f1d2b888' then raise exception 'Fixture body drift: app_private.workset_friend_notification'; end if;
 if (select md5(prosrc) from pg_proc where oid='app_private.workset_group_invite_notification()'::regprocedure) is distinct from '31b85bebd4c2ad8cea126067c77d515e' then raise exception 'Fixture body drift: app_private.workset_group_invite_notification'; end if;
 if (select md5(prosrc) from pg_proc where oid='app_private.workset_live_invite_notification()'::regprocedure) is distinct from 'e11d519dccef8716670fb6cc9508fcc5' then raise exception 'Fixture body drift: app_private.workset_live_invite_notification'; end if;
 if (select md5(prosrc) from pg_proc where oid='app_private.workset_message_notification()'::regprocedure) is distinct from '0174e0715bce70edc0b8a51c5b89c4eb' then raise exception 'Fixture body drift: app_private.workset_message_notification'; end if;
 if (select md5(prosrc) from pg_proc where oid='app_private.workset_notify(uuid, uuid, text, text, text, uuid)'::regprocedure) is distinct from 'c780e4e35baecc17b590e435d1161556' then raise exception 'Fixture body drift: app_private.workset_notify'; end if;
 if (select md5(prosrc) from pg_proc where oid='app_private.workset_resolve_notification()'::regprocedure) is distinct from 'f1ded0273211a00f134320ffdadffa6d' then raise exception 'Fixture body drift: app_private.workset_resolve_notification'; end if;
 if (select md5(prosrc) from pg_proc where oid='app_private.workset_sync_program_chat_members()'::regprocedure) is distinct from '3ac983534cfd30800a654e1c4f16bdb4' then raise exception 'Fixture body drift: app_private.workset_sync_program_chat_members'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.create_program_group(text, text, text)'::regprocedure) is distinct from '697470bbaa39623fe1ae93dad06240cc' then raise exception 'Fixture body drift: public.create_program_group'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.invite_workset_friend_to_group(uuid, uuid)'::regprocedure) is distinct from 'f5b50079300506b8974d3c281d1ecea1' then raise exception 'Fixture body drift: public.invite_workset_friend_to_group'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.invite_workset_friend_to_session(uuid, uuid)'::regprocedure) is distinct from 'da91ee3e65509a19954527ab34403795' then raise exception 'Fixture body drift: public.invite_workset_friend_to_session'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.invite_workset_user_by_email(uuid, text)'::regprocedure) is distinct from '454aa21fd988cbaffdf458559818f8d1' then raise exception 'Fixture body drift: public.invite_workset_user_by_email'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.is_program_group_member(uuid)'::regprocedure) is distinct from 'ed3ecf842f1fb36efde8f85f4247b5e6' then raise exception 'Fixture body drift: public.is_program_group_member'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.is_shared_session_member(uuid)'::regprocedure) is distinct from '66584080d2d436cbfeb24105f932f82a' then raise exception 'Fixture body drift: public.is_shared_session_member'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.is_workout_admin()'::regprocedure) is distinct from 'a4edbef05d8113cdc3467a837ab6179c' then raise exception 'Fixture body drift: public.is_workout_admin'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.is_workset_chat_member(uuid)'::regprocedure) is distinct from 'fbebf25ca9b55b9dc8033325ec3ef496' then raise exception 'Fixture body drift: public.is_workset_chat_member'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.join_program_group(text, text)'::regprocedure) is distinct from '42868dc0175ba468440096093470f267' then raise exception 'Fixture body drift: public.join_program_group'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.request_workset_friend_by_email(text)'::regprocedure) is distinct from '6f3ab47d4ed4517b07230d4b09d62f75' then raise exception 'Fixture body drift: public.request_workset_friend_by_email'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.respond_to_together_invite(uuid, text)'::regprocedure) is distinct from 'd0f471c5799bc00f05c3322188c1459d' then raise exception 'Fixture body drift: public.respond_to_together_invite'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.respond_workset_program_group_invite(uuid, text)'::regprocedure) is distinct from '64d39ad484699d686f888b4b4760d2d9' then raise exception 'Fixture body drift: public.respond_workset_program_group_invite'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.send_workset_message(uuid, text)'::regprocedure) is distinct from '577a9d0f71b92a4c5f0c02f10c63e29c' then raise exception 'Fixture body drift: public.send_workset_message'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.start_workset_direct_chat(uuid)'::regprocedure) is distinct from 'c95089703e50a87fe614eaa3e546e3e6' then raise exception 'Fixture body drift: public.start_workset_direct_chat'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.start_workset_group_chat(text, uuid[])'::regprocedure) is distinct from 'fa3c6fe9bc5357b949fb7515e1cf03c6' then raise exception 'Fixture body drift: public.start_workset_group_chat'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.start_workset_program_chat(uuid)'::regprocedure) is distinct from '4e20cd9bf2bf1e927eb4507ad99e851a' then raise exception 'Fixture body drift: public.start_workset_program_chat'; end if;
 if (select md5(prosrc) from pg_proc where oid='public.workset_set_user_block(uuid, boolean, uuid, text)'::regprocedure) is distinct from 'b16fcd1ea24b7337c8a6418a9be731a3' then raise exception 'Fixture body drift: public.workset_set_user_block'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.blocked_peer(uuid)'::regprocedure) is distinct from 'f0db20e4428f034898da11d59b1c1ec2' then raise exception 'Fixture body drift: workset_block_private.blocked_peer'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.direct_chat_visible(uuid)'::regprocedure) is distinct from '85441435fe08cee645000f6290f9004e' then raise exception 'Fixture body drift: workset_block_private.direct_chat_visible'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.guard_chat_member()'::regprocedure) is distinct from '0e2ddecf08d1b1cbf342dd8aa476c537' then raise exception 'Fixture body drift: workset_block_private.guard_chat_member'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.guard_contact()'::regprocedure) is distinct from 'aa32298216171dd4f04d1a1f8878da03' then raise exception 'Fixture body drift: workset_block_private.guard_contact'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.guard_direct_chat()'::regprocedure) is distinct from '21d6bc66b4bcf791b387e2e7101dd685' then raise exception 'Fixture body drift: workset_block_private.guard_direct_chat'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.guard_message()'::regprocedure) is distinct from '6f88da1051802361b221616f9aaf34c1' then raise exception 'Fixture body drift: workset_block_private.guard_message'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.guard_retired_chat_contact()'::regprocedure) is distinct from '625a66f05dbb48b22d4ddffe8f1e9760' then raise exception 'Fixture body drift: workset_block_private.guard_retired_chat_contact'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.lock_pair(uuid, uuid)'::regprocedure) is distinct from '3e1949ab5c219b62010f97d0bd012c0f' then raise exception 'Fixture body drift: workset_block_private.lock_pair'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.pair_blocked(uuid, uuid)'::regprocedure) is distinct from '99f86d757cc5997a7ea4f4d68b9d8653' then raise exception 'Fixture body drift: workset_block_private.pair_blocked'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.set_block(uuid, boolean, uuid, text)'::regprocedure) is distinct from 'f02ce3c7b0c463282ae5d35524ad768c' then raise exception 'Fixture body drift: workset_block_private.set_block'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_block_private.suppress_notification()'::regprocedure) is distinct from '286e58ac99c4b980f5e8818038b85ace' then raise exception 'Fixture body drift: workset_block_private.suppress_notification'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_deletion_gate.current_account_active()'::regprocedure) is distinct from '858acc478c71c8b30bdb34b9df45820c' then raise exception 'Fixture body drift: workset_deletion_gate.current_account_active'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_deletion_gate.current_email_verified()'::regprocedure) is distinct from '082551968d1689c5a0eae54866daad82' then raise exception 'Fixture body drift: workset_deletion_gate.current_email_verified'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.assert_shareable_text(text)'::regprocedure) is distinct from '926a0887896837e58cb772b81a565cd7' then raise exception 'Fixture body drift: workset_moderation_private.assert_shareable_text'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.guard_social_content()'::regprocedure) is distinct from 'c1c5d5c12ec307040816f2fa0f1211d3' then raise exception 'Fixture body drift: workset_moderation_private.guard_social_content'; end if;
 if (select md5(prosrc) from pg_proc where oid='workset_moderation_private.guard_social_labels()'::regprocedure) is distinct from 'a8e371a57ea69bafbf93619bfc6abc0d' then raise exception 'Fixture body drift: workset_moderation_private.guard_social_labels'; end if;
end $fingerprints$;

-- Installed nonconstraint indexes (including unique pair expression).
CREATE INDEX program_group_invites_recipient_idx ON public.program_group_invites USING btree (recipient_user_id, status, created_at DESC);
CREATE INDEX program_group_members_user_idx ON public.program_group_members USING btree (user_id);
CREATE INDEX program_group_posts_latest_idx ON public.program_group_posts USING btree (group_id, updated_at DESC);
CREATE INDEX shared_sessions_join_code_idx ON public.shared_sessions USING btree (join_code);
CREATE INDEX together_invites_recipient_idx ON public.together_invites USING btree (recipient_user_id, status, created_at DESC);
CREATE INDEX together_invites_sender_idx ON public.together_invites USING btree (sender_user_id, created_at DESC);
CREATE INDEX workset_chat_members_user_idx ON public.workset_chat_members USING btree (user_id, chat_id);
CREATE INDEX workset_chat_messages_recent_idx ON public.workset_chat_messages USING btree (chat_id, created_at DESC);
CREATE UNIQUE INDEX workset_friendships_pair_unique ON public.workset_friendships USING btree (LEAST(requester_user_id, addressee_user_id), GREATEST(requester_user_id, addressee_user_id));
CREATE INDEX workset_friendships_requester_idx ON public.workset_friendships USING btree (requester_user_id, status, created_at DESC);
CREATE INDEX workset_friendships_addressee_idx ON public.workset_friendships USING btree (addressee_user_id, status, created_at DESC);
CREATE INDEX workset_notifications_inbox_idx ON public.workset_notifications USING btree (recipient_user_id, created_at DESC);
CREATE INDEX workset_blocks_reverse ON public.workset_user_blocks USING btree (blocked_user_id, blocker_user_id);
