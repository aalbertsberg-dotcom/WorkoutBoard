-- Candidate blocking enforcement for existing and legacy social write paths.
-- Apply together with discovery integration and test actual production schema before deployment.
begin;
create schema if not exists workset_block_private;
revoke all on schema workset_block_private from public,anon,authenticated;
grant usage on schema workset_block_private to authenticated;
create table public.workset_user_blocks(
 blocker_user_id uuid not null references auth.users(id) on delete cascade,
 blocked_user_id uuid not null references auth.users(id) on delete cascade,
 blocked_display_name text not null default 'WorkSet member' check(char_length(blocked_display_name) between 1 and 80),
 created_at timestamptz not null default now(),
 primary key(blocker_user_id,blocked_user_id),
 check(blocker_user_id<>blocked_user_id)
);
alter table public.workset_user_blocks enable row level security;
revoke all on public.workset_user_blocks from public,anon,authenticated;
grant select on public.workset_user_blocks to authenticated;
create policy blocks_owner_read on public.workset_user_blocks for select to authenticated using(blocker_user_id=(select auth.uid()));
create index workset_blocks_reverse on public.workset_user_blocks(blocked_user_id,blocker_user_id);
create function workset_block_private.pair_blocked(a uuid,b uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.workset_user_blocks x where (x.blocker_user_id=a and x.blocked_user_id=b) or (x.blocker_user_id=b and x.blocked_user_id=a))
$$;
revoke all on function workset_block_private.pair_blocked(uuid,uuid) from public,anon,authenticated;
create function workset_block_private.blocked_peer(p_peer uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and workset_block_private.pair_blocked(auth.uid(),p_peer)
$$;
revoke all on function workset_block_private.blocked_peer(uuid) from public,anon,authenticated;
grant execute on function workset_block_private.blocked_peer(uuid) to authenticated;
-- Serialize pair mutations using the same lock order in all contact guards.
create function workset_block_private.lock_pair(a uuid,b uuid)
returns void language sql volatile security invoker set search_path='' as $$
 select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-block:'||least(a,b)::text||':'||greatest(a,b)::text,0))
$$;
revoke all on function workset_block_private.lock_pair(uuid,uuid) from public,anon,authenticated;
create function workset_block_private.set_block(p_peer uuid,p_block boolean,p_expected_user uuid,p_label text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or caller is distinct from p_expected_user or p_peer is null or p_peer=caller or p_block is null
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
$$;
revoke all on function workset_block_private.set_block(uuid,boolean,uuid,text) from public,anon,authenticated;
grant execute on function workset_block_private.set_block(uuid,boolean,uuid,text) to authenticated;
create function public.workset_set_user_block(p_peer uuid,p_block boolean,p_expected_user uuid,p_label text default null)
returns boolean language sql security invoker set search_path='' as $$
 select workset_block_private.set_block(p_peer,p_block,p_expected_user,p_label)
$$;
revoke all on function public.workset_set_user_block(uuid,boolean,uuid,text) from public,anon,authenticated;
grant execute on function public.workset_set_user_block(uuid,boolean,uuid,text) to authenticated;

-- Definer RPCs bypass RLS; enforce contact prohibitions at write boundaries.
create function workset_block_private.guard_contact()
returns trigger language plpgsql security definer set search_path='' as $$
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
$$;
revoke all on function workset_block_private.guard_contact() from public,anon,authenticated;
create trigger workset_block_friend_guard before insert or update on public.workset_friendships for each row execute function workset_block_private.guard_contact();
create trigger workset_block_group_invite_guard before insert or update on public.program_group_invites for each row execute function workset_block_private.guard_contact();
create trigger workset_block_live_invite_guard before insert or update on public.together_invites for each row execute function workset_block_private.guard_contact();

-- Direct chat creation/upsert and message writes must respect a block, even
-- when callers use the old RPCs. Shared groups keep their existing members;
-- messages from blocked peers are hidden by restrictive read policies.
create function workset_block_private.guard_direct_chat()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid;b uuid;
begin
 if new.kind='direct' then
  a:=split_part(new.direct_pair,':',1)::uuid;b:=split_part(new.direct_pair,':',2)::uuid;
  perform workset_block_private.lock_pair(a,b);
  if workset_block_private.pair_blocked(a,b) then raise exception 'Member unavailable' using errcode='42501'; end if;
 end if;
 return new;
end
$$;
revoke all on function workset_block_private.guard_direct_chat() from public,anon,authenticated;
create trigger workset_block_direct_chat_guard before insert or update on public.workset_chats for each row execute function workset_block_private.guard_direct_chat();

create function workset_block_private.guard_chat_member()
returns trigger language plpgsql security definer set search_path='' as $$
declare creator uuid; kind_value text;
begin
 select c.created_by,c.kind into creator,kind_value from public.workset_chats c where c.id=new.chat_id;
 if kind_value in ('direct','group') and creator<>new.user_id then
  perform workset_block_private.lock_pair(creator,new.user_id);
  if workset_block_private.pair_blocked(creator,new.user_id) then raise exception 'Member unavailable' using errcode='42501'; end if;
 end if;
 return new;
end
$$;
revoke all on function workset_block_private.guard_chat_member() from public,anon,authenticated;
create trigger workset_block_chat_member_guard before insert on public.workset_chat_members for each row execute function workset_block_private.guard_chat_member();

create function workset_block_private.guard_message()
returns trigger language plpgsql security definer set search_path='' as $$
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
$$;
revoke all on function workset_block_private.guard_message() from public,anon,authenticated;
create trigger workset_block_message_guard before insert on public.workset_chat_messages for each row execute function workset_block_private.guard_message();
create function workset_block_private.suppress_notification()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.actor_user_id is not null then
  perform workset_block_private.lock_pair(new.actor_user_id,new.recipient_user_id);
  if workset_block_private.pair_blocked(new.actor_user_id,new.recipient_user_id) then return null; end if;
 end if;
 return new;
end
$$;
revoke all on function workset_block_private.suppress_notification() from public,anon,authenticated;
create trigger workset_block_notification_guard before insert or update on public.workset_notifications for each row execute function workset_block_private.suppress_notification();

create function workset_block_private.direct_chat_visible(p_chat uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
 and exists(select 1 from public.workset_chat_members cm where cm.chat_id=p_chat and cm.user_id=auth.uid())
 and not exists(select 1 from public.workset_chats c join public.workset_chat_members cm on cm.chat_id=c.id
 where c.id=p_chat and c.kind='direct' and workset_block_private.pair_blocked(auth.uid(),cm.user_id))
$$;
revoke all on function workset_block_private.direct_chat_visible(uuid) from public,anon,authenticated;
grant execute on function workset_block_private.direct_chat_visible(uuid) to authenticated;
-- Restrictive policies AND existing membership/owner policies, never broaden them.
create policy blocked_friend_visibility on public.workset_friendships as restrictive for select to authenticated using(not workset_block_private.blocked_peer(requester_user_id) and not workset_block_private.blocked_peer(addressee_user_id));
create policy blocked_group_invite_visibility on public.program_group_invites as restrictive for select to authenticated using(not workset_block_private.blocked_peer(inviter_user_id) and not workset_block_private.blocked_peer(recipient_user_id));
create policy blocked_live_invite_visibility on public.together_invites as restrictive for select to authenticated using(not workset_block_private.blocked_peer(sender_user_id) and not workset_block_private.blocked_peer(recipient_user_id));
create policy blocked_chat_visibility on public.workset_chats as restrictive for select to authenticated using(workset_block_private.direct_chat_visible(id));
create policy blocked_member_visibility on public.workset_chat_members as restrictive for select to authenticated using(workset_block_private.direct_chat_visible(chat_id));
create policy blocked_message_visibility on public.workset_chat_messages as restrictive for select to authenticated using(workset_block_private.direct_chat_visible(chat_id) and not workset_block_private.blocked_peer(sender_user_id));
create policy blocked_notification_visibility on public.workset_notifications as restrictive for select to authenticated using(not workset_block_private.blocked_peer(actor_user_id));
create policy blocked_community_visibility on public.community_activity as restrictive for select to authenticated using(not workset_block_private.blocked_peer(user_id));

-- Preserve the legacy email invitation API, including its early-return path.
create or replace function public.request_workset_friend_by_email(target_email text)
returns table(friendship_id uuid, friendship_status text, friend_user_id uuid, friend_display_name text)
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke all on function public.request_workset_friend_by_email(text) from public,anon,authenticated;
grant execute on function public.request_workset_friend_by_email(text) to authenticated;
commit;
