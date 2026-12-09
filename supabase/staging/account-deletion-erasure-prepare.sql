-- STAGING ONLY: prepares the relational graph for Auth Admin deletion.
-- Does not delete auth.users, storage objects, or external provider records.
-- Run only after ALL actor/RPC/Edge access gates are in place, with a valid
-- worker lease. Review live constraints/triggers and use the actual API for
-- Auth deletion. A failed preservation check rolls back every change.
begin;
create function public.workset_prepare_shared_erasure(p_account uuid,p_token uuid)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 r workset_deletion_private.requests%rowtype;
 transferred_groups integer; transferred_sessions integer; transferred_chats integer;
 removed_notifications integer; scrubbed_pairs integer;
begin
 if p_account is null or p_token is null then raise exception 'worker identity required'; end if;
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token
    or r.lease_until<=clock_timestamp() then raise exception 'worker lease expired or invalid'; end if;

 -- Serialize writes to shared graph while checking and preparing. Staging
 -- lock strategy must be load-tested; no lock is held across HTTP calls.
 lock table public.program_groups,public.program_group_members,public.program_group_posts,
   public.program_group_results,public.shared_sessions,public.session_participants,
   public.session_results,public.workset_chats,public.workset_chat_members,
   public.workset_chat_messages,public.training_sessions,public.workset_notifications
   in share row exclusive mode;

 -- Only transfer to an existing member of the SAME entity. Prefer an active
 -- member, then an older membership and UUID for a stable tie-break. Never
 -- add membership or hand off private workouts or personal programs.
 with successors as (
   select g.id,(select m.user_id from public.program_group_members m
     left join workset_deletion_private.requests d on d.account_id=m.user_id
     where m.group_id=g.id and m.user_id<>p_account
     order by (coalesce(d.status,'active')='active') desc,m.joined_at,m.user_id limit 1) as successor
   from public.program_groups g where g.owner_user_id=p_account
 )
 update public.program_groups g set owner_user_id=s.successor
 from successors s where g.id=s.id and s.successor is not null;
 get diagnostics transferred_groups=row_count;

 with successors as (
   select s.id,(select m.user_id from public.session_participants m
     left join workset_deletion_private.requests d on d.account_id=m.user_id
     where m.session_id=s.id and m.user_id<>p_account
     order by (coalesce(d.status,'active')='active') desc,m.joined_at,m.user_id limit 1) as successor
   from public.shared_sessions s where s.host_user_id=p_account
 )
 update public.shared_sessions s set host_user_id=x.successor
 from successors x where s.id=x.id and x.successor is not null;
 get diagnostics transferred_sessions=row_count;

 with successors as (
   select c.id,(select m.user_id from public.workset_chat_members m
     left join workset_deletion_private.requests d on d.account_id=m.user_id
     where m.chat_id=c.id and m.user_id<>p_account
     order by (coalesce(d.status,'active')='active') desc,m.joined_at,m.user_id limit 1) as successor
   from public.workset_chats c where c.created_by=p_account
 )
 update public.workset_chats c set created_by=x.successor
 from successors x where c.id=x.id and x.successor is not null;
 get diagnostics transferred_chats=row_count;

 -- Do not cascade another person's historical records when no eligible
 -- successor exists (including a chat linked to a group about to disappear).
 if exists(
   select 1 from public.program_groups g join public.program_group_posts p on p.group_id=g.id
   join public.program_group_results v on v.post_id=p.id
   where g.owner_user_id=p_account and v.user_id<>p_account
 ) or exists(
   select 1 from public.shared_sessions s join public.session_results v on v.session_id=s.id
   where s.host_user_id=p_account and v.user_id<>p_account
 ) or exists(
   select 1 from public.workset_chats c left join public.program_groups g on g.id=c.program_group_id
   where (c.created_by=p_account or g.owner_user_id=p_account)
   and (exists(select 1 from public.workset_chat_members m where m.chat_id=c.id and m.user_id<>p_account)
     or exists(select 1 from public.workset_chat_messages m where m.chat_id=c.id and m.sender_user_id<>p_account))
 ) or exists(
   select 1 from public.program_group_results v join public.training_sessions t on t.id=v.training_session_id
   where t.user_id=p_account and v.user_id<>p_account
 ) then
   raise exception 'shared records require preservation review; no changes committed';
 end if;

 -- A direct conversation's canonical pair contains the departing UUID.
 -- Retain the surviving member's own messages, without retaining that UUID.
 -- Never repurpose the old chat as a conversation with a different friend.
 update public.workset_chats c set direct_pair='deleted:'||c.id::text
 where c.kind='direct' and p_account::text=any(string_to_array(c.direct_pair,':'));
 get diagnostics scrubbed_pairs=row_count;

 -- Actor notification previews can contain the departing person's name,
 -- email-derived label or message text even after the actor FK is nulled.
 -- Remove only their notification artifacts, not recipients' messages.
 delete from public.workset_notifications where actor_user_id=p_account;
 get diagnostics removed_notifications=row_count;

 if r.lease_until<=clock_timestamp() then raise exception 'worker lease expired during preparation'; end if;
 return jsonb_build_object('groupsTransferred',transferred_groups,'sessionsTransferred',transferred_sessions,
   'chatsTransferred',transferred_chats,'directPairsScrubbed',scrubbed_pairs,'actorNotificationsRemoved',removed_notifications);
end;
$$;
revoke all on function public.workset_prepare_shared_erasure(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_prepare_shared_erasure(uuid,uuid) to service_role;
commit;
