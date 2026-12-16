-- Isolated fixture; never run on the production project.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create table public.program_groups(id uuid primary key,owner_user_id uuid not null);
create table public.shared_sessions(id uuid primary key,host_user_id uuid not null);
create table public.workset_chats(id uuid primary key,created_by uuid not null,program_group_id uuid);
create table public.program_group_posts(id uuid primary key,group_id uuid not null);
create table public.training_sessions(id uuid primary key,user_id uuid not null);
create table public.program_group_members(group_id uuid,user_id uuid);
create table public.program_group_results(post_id uuid,user_id uuid,training_session_id uuid);
create table public.program_group_invites(group_id uuid,inviter_user_id uuid,recipient_user_id uuid);
create table public.session_participants(session_id uuid,user_id uuid);
create table public.session_results(session_id uuid,user_id uuid);
create table public.together_invites(session_id uuid,sender_user_id uuid,recipient_user_id uuid);
create table public.workset_chat_members(chat_id uuid,user_id uuid);
create table public.workset_chat_messages(chat_id uuid,sender_user_id uuid);
create table public.community_activity(training_session_id uuid,user_id uuid);
create table public.workout_edit_audit(session_id uuid,user_id uuid);
\ir ../../docs/account-deletion-shared-record-guard.sql
do $$
declare
 a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';
 g uuid:='00000000-0000-4000-8000-000000000010';
 s uuid:='00000000-0000-4000-8000-000000000020';
 chat uuid:='00000000-0000-4000-8000-000000000030';
 post uuid:='00000000-0000-4000-8000-000000000040';
 workout uuid:='00000000-0000-4000-8000-000000000050';
begin
 perform workset_private.assert_no_shared_deletion_loss(a);
 insert into public.program_groups values(g,a);
 insert into public.shared_sessions values(s,a);
 -- A group-owned chat may have been created by another user.
 insert into public.workset_chats values(chat,b,g);
 insert into public.program_group_posts values(post,g);
 insert into public.training_sessions values(workout,a);
 insert into public.program_group_members values(g,a);
 insert into public.session_participants values(s,a);
 insert into public.session_results values(s,a);
 insert into public.workset_chat_messages values(chat,a);
 perform workset_private.assert_no_shared_deletion_loss(a);
 insert into public.program_group_members values(g,b);
 insert into public.program_group_results values(post,b,workout);
 insert into public.program_group_invites values(g,b,c);
 insert into public.session_participants values(s,b);
 insert into public.session_results values(s,b);
 insert into public.together_invites values(s,b,c);
 insert into public.workset_chat_members values(chat,b);
 insert into public.workset_chat_messages values(chat,b);
 insert into public.community_activity values(workout,b);
 insert into public.workout_edit_audit values(workout,b);
 if (select count(*) from workset_private.account_deletion_dependencies(a) where affected=1)<>10 then
   raise exception 'Expected ten independent shared-data risks';
 end if;
 begin
   perform workset_private.assert_no_shared_deletion_loss(a);
   raise exception 'Unsafe deletion was allowed';
 exception when check_violation then null; end;
 perform workset_private.assert_no_shared_deletion_loss(c);
 -- Simulate preservation of the shared resources, not their deletion.
 begin
   perform workset_private.transfer_departing_group(a,g,c);
   raise exception 'Nonmember transfer permitted';
 exception when insufficient_privilege then null; end;
 begin
   perform workset_private.transfer_departing_group(c,g,b);
   raise exception 'Nonowner transfer permitted';
 exception when insufficient_privilege then null; end;
 perform workset_private.transfer_departing_group(a,g,b);
 if not exists(select 1 from public.program_groups where id=g and owner_user_id=b) then raise exception 'Group not preserved'; end if;
 if (select count(*) from public.program_group_members where group_id=g)<>2 then raise exception 'Membership lost'; end if;
 if (select count(*) from public.program_group_posts where group_id=g)<>1 then raise exception 'Post lost'; end if;
 if has_function_privilege('authenticated','workset_private.transfer_departing_group(uuid,uuid,uuid)','execute') then raise exception 'Private transfer exposed'; end if;
 update public.shared_sessions set host_user_id=b where id=s;
 -- Cross-owned references to the departing account's workouts must still be protected.
 if (select count(*) from workset_private.account_deletion_dependencies(a) where affected>0)<>3 then
   raise exception 'Cross-owner workout dependencies were missed';
 end if;
 if (select count(*) from public.workset_chat_messages)<>2 then raise exception 'Preflight modified messages'; end if;
 if has_schema_privilege('authenticated','workset_private','usage') or
    has_function_privilege('authenticated','workset_private.account_deletion_dependencies(uuid)','execute') or
    has_function_privilege('anon','workset_private.assert_no_shared_deletion_loss(uuid)','execute') then
   raise exception 'Internal preflight exposed to public clients';
 end if;
end;
$$;
