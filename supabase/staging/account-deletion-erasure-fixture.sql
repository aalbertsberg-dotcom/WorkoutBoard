-- Minimal disposable FK graph mirroring production delete actions.
-- Run in a separate database, not alongside the simple RLS fixture.
create schema auth;
create table auth.users(id uuid primary key);
create table public.program_groups(id uuid primary key,owner_user_id uuid not null references auth.users on delete cascade);
create table public.program_group_members(group_id uuid references public.program_groups on delete cascade,user_id uuid references auth.users on delete cascade,joined_at timestamptz not null default now(),primary key(group_id,user_id));
create table public.program_group_posts(id uuid primary key,group_id uuid not null references public.program_groups on delete cascade);
create table public.shared_sessions(id uuid primary key,host_user_id uuid not null references auth.users on delete cascade);
create table public.session_participants(session_id uuid references public.shared_sessions on delete cascade,user_id uuid references auth.users on delete cascade,joined_at timestamptz not null default now(),primary key(session_id,user_id));
create table public.session_results(session_id uuid references public.shared_sessions on delete cascade,user_id uuid references auth.users on delete cascade,primary key(session_id,user_id));
create table public.training_sessions(id uuid primary key,user_id uuid not null references auth.users on delete cascade,shared_session_id uuid references public.shared_sessions on delete set null);
create table public.program_group_results(post_id uuid references public.program_group_posts on delete cascade,user_id uuid references auth.users on delete cascade,training_session_id uuid not null references public.training_sessions on delete cascade,primary key(post_id,user_id));
create table public.workset_chats(id uuid primary key,created_by uuid not null references auth.users on delete cascade,kind text not null,direct_pair text unique,program_group_id uuid unique references public.program_groups on delete cascade,
check((kind='direct' and direct_pair is not null and program_group_id is null) or(kind='program' and program_group_id is not null and direct_pair is null) or(kind='group' and direct_pair is null and program_group_id is null)));
create table public.workset_chat_members(chat_id uuid references public.workset_chats on delete cascade,user_id uuid references auth.users on delete cascade,joined_at timestamptz not null default now(),primary key(chat_id,user_id));
create table public.workset_chat_messages(id uuid primary key,chat_id uuid not null references public.workset_chats on delete cascade,sender_user_id uuid not null references auth.users on delete cascade,body text not null);
create table public.workset_notifications(id uuid primary key,recipient_user_id uuid not null references auth.users on delete cascade,actor_user_id uuid references auth.users on delete set null,body text not null);
grant select,insert,update,delete on all tables in schema public to service_role;
