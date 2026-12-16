-- Candidate only: protection against unintended shared-record cascades.
-- Not a complete account deletion implementation. Do not deploy this alone.
-- No public RPC, client grants, or service credentials.
begin;
create schema if not exists workset_private;
revoke all on schema workset_private from public, anon, authenticated;
create function workset_private.account_deletion_dependencies(p_user uuid)
returns table(dependency text, affected bigint)
language sql stable security invoker set search_path='' as $$
 with owned_groups as (
   select id from public.program_groups where owner_user_id=p_user
 ), owned_sessions as (
   select id from public.shared_sessions where host_user_id=p_user
 ), affected_chats as (
   select id from public.workset_chats where created_by=p_user
    or program_group_id in (select id from owned_groups)
 ), affected_posts as (
   select id from public.program_group_posts where group_id in (select id from owned_groups)
 ), owned_training as (
   select id from public.training_sessions where user_id=p_user
 )
 select 'group_members',count(*) from public.program_group_members
 where group_id in (select id from owned_groups) and user_id<>p_user
 union all
 select 'group_results',count(*) from public.program_group_results
 where user_id<>p_user and (post_id in (select id from affected_posts)
     or training_session_id in (select id from owned_training))
 union all
 select 'group_invitations',count(*) from public.program_group_invites
 where group_id in (select id from owned_groups)
   and inviter_user_id<>p_user and recipient_user_id<>p_user
 union all
 select 'session_participants',count(*) from public.session_participants
 where session_id in (select id from owned_sessions) and user_id<>p_user
 union all
 select 'session_results',count(*) from public.session_results
 where session_id in (select id from owned_sessions) and user_id<>p_user
 union all
 select 'session_invitations',count(*) from public.together_invites
 where session_id in (select id from owned_sessions)
   and sender_user_id<>p_user and recipient_user_id<>p_user
 union all
 select 'chat_members',count(*) from public.workset_chat_members
 where chat_id in (select id from affected_chats) and user_id<>p_user
 union all
 select 'chat_messages',count(*) from public.workset_chat_messages
 where chat_id in (select id from affected_chats) and sender_user_id<>p_user
 union all
 select 'community_activity',count(*) from public.community_activity
 where training_session_id in (select id from owned_training) and user_id<>p_user
 union all
 select 'workout_edit_audit',count(*) from public.workout_edit_audit
 where session_id in (select id from owned_training) and user_id<>p_user;
$$;
revoke all on function workset_private.account_deletion_dependencies(uuid) from public,anon,authenticated;
-- The final deletion transaction must prevent concurrent new dependencies,
-- reconcile shared ownership, and recheck this guard before deleting auth.
-- This function is deliberately internal and is not callable by app users.
create function workset_private.assert_no_shared_deletion_loss(p_user uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null then raise exception 'Account identifier required'; end if;
 if exists(select 1 from workset_private.account_deletion_dependencies(p_user) where affected>0) then
   raise exception 'Shared records require preservation before account deletion' using errcode='23514';
 end if;
end;
$$;
revoke all on function workset_private.assert_no_shared_deletion_loss(uuid) from public,anon,authenticated;

-- Internal preservation primitive. A future authenticated deletion workflow
-- must verify the departing owner and obtain the successor's consent before
-- calling this. Not a public ownership-transfer RPC.
create function workset_private.transfer_departing_group(p_user uuid,p_group uuid,p_successor uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_group is null or p_successor is null or p_user=p_successor then
  raise exception 'Distinct owner and successor required' using errcode='22023';
 end if;
 perform 1 from public.program_groups g where g.id=p_group and g.owner_user_id=p_user for update;
 if not found then raise exception 'Group is not owned by departing account' using errcode='42501'; end if;
 perform 1 from public.program_group_members m where m.group_id=p_group and m.user_id=p_successor for update;
 if not found then raise exception 'Successor must already belong to the group' using errcode='42501'; end if;
 update public.program_groups set owner_user_id=p_successor where id=p_group and owner_user_id=p_user;
 if not found then raise exception 'Group ownership changed' using errcode='40001'; end if;
end;
$$;
revoke all on function workset_private.transfer_departing_group(uuid,uuid,uuid) from public,anon,authenticated;

commit;
