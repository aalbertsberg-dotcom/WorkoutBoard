-- Additive username directory, deliberately not exposed to PostgREST.
-- No automatic claims from email/display name and no changes to Auth identities.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
-- Remove inherited non-row privileges only; preserve existing owner SELECT/RLS.
revoke truncate,references,trigger on public.workset_friendships from public,anon,authenticated,service_role;
do $$begin
 if current_setting('server_version_num')::int>=170000 then
  execute 'revoke maintain on public.workset_friendships from public,anon,authenticated,service_role';
 end if;
end$$;
create schema workset_username_private;
revoke all on schema workset_username_private from public,anon,authenticated,service_role;
grant usage on schema workset_username_private to authenticated;
create table workset_username_private.handles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check(username ~ '^[a-z][a-z0-9_-]{2,23}$' and username !~ '^guest($|[-_])' and username not in ('admin','support','workset')),
 created_at timestamptz not null default now(),
 lookup_window timestamptz not null default now(),
 lookup_count integer not null default 0 check(lookup_count>=0)
);
alter table workset_username_private.handles enable row level security;
revoke all on table workset_username_private.handles from public,anon,authenticated,service_role;

create function workset_username_private.eligible(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user and u.is_anonymous is false
   and u.email is not null and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=statement_timestamp()))
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=p_user and d.status<>'active')
 and not exists(select 1 from workset_moderation_private.social_restrictions r where r.user_id=p_user and r.expires_at>statement_timestamp())
$$;
revoke all on function workset_username_private.eligible(uuid) from public,anon,authenticated,service_role;

create function workset_username_private.manage(p_action text,p_username text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); own_handle text; target uuid; normalized text;
 f public.workset_friendships%rowtype; calls integer; state text;
begin
 if actor is null or not workset_deletion_gate.current_account_active()
 or not workset_deletion_gate.current_email_verified() or not workset_username_private.eligible(actor) then
  raise exception 'Verified active account required' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('mine','claim','lookup','send') then
  raise exception 'Invalid action' using errcode='22023';
 end if;
 select h.username into own_handle from workset_username_private.handles h where h.user_id=actor;
 if p_action='mine' then return jsonb_build_object('status','ok','username',own_handle);end if;
 normalized:=lower(btrim(coalesce(p_username,'')) collate "C");
 if normalized !~ '^[a-z][a-z0-9_-]{2,23}$' or normalized ~ '^guest($|[-_])' or normalized in ('admin','support','workset') then
  return jsonb_build_object('status','invalid');
 end if;
 if p_action='claim' then
  if own_handle is not null then
   return jsonb_build_object('status','claimed','username',own_handle);
  end if;
  perform workset_moderation_private.assert_shareable_text(normalized);
  -- Unique constraints resolve concurrent choices without transferring an identity.
  insert into workset_username_private.handles(user_id,username) values(actor,normalized) on conflict do nothing;
  select h.username into own_handle from workset_username_private.handles h where h.user_id=actor;
  if own_handle is null then return jsonb_build_object('status','unavailable');end if;
  return jsonb_build_object('status','claimed','username',own_handle);
 end if;
 if own_handle is null then return jsonb_build_object('status','choose_username');end if;
 if normalized=own_handle then return jsonb_build_object('status','self');end if;
 -- Both searches and sends count; keep the counter private and serialize per actor.
 update workset_username_private.handles
 set lookup_count=case when lookup_window<=clock_timestamp()-interval '1 minute' then 1 else lookup_count+1 end,
     lookup_window=case when lookup_window<=clock_timestamp()-interval '1 minute' then clock_timestamp() else lookup_window end
 where user_id=actor and (lookup_window<=clock_timestamp()-interval '1 minute' or lookup_count<30)
 returning lookup_count into calls;
 if calls is null then return jsonb_build_object('status','rate_limited');end if;
 select h.user_id into target from workset_username_private.handles h where h.username=normalized;
 if target is null or not workset_username_private.eligible(target) or workset_block_private.pair_blocked(actor,target) then
  return jsonb_build_object('status','unavailable');
 end if;
 -- Match the existing block/email-request pair lock. A crossing request never auto-accepts.
 if p_action='send' then
  perform workset_block_private.lock_pair(actor,target);
  if not workset_username_private.eligible(target) or not workset_username_private.eligible(actor)
    or workset_block_private.pair_blocked(actor,target) then return jsonb_build_object('status','unavailable');end if;
 end if;
 select * into f from public.workset_friendships
 where (requester_user_id=actor and addressee_user_id=target) or (requester_user_id=target and addressee_user_id=actor);
 if f.id is not null then
  state:=case when f.status='accepted' then 'accepted' when f.status='declined' then 'declined'
    when f.requester_user_id=actor then 'outgoing' else 'incoming' end;
  return jsonb_build_object('status',state,'username',normalized);
 end if;
 if p_action='lookup' then return jsonb_build_object('status','found','username',normalized);end if;
 insert into public.workset_friendships(requester_user_id,addressee_user_id,requester_display_name,addressee_display_name)
 values(actor,target,'@'||own_handle,'@'||normalized) on conflict do nothing;
 -- Read the actual row so a concurrent legacy request is never overwritten.
 select * into f from public.workset_friendships
 where (requester_user_id=actor and addressee_user_id=target) or (requester_user_id=target and addressee_user_id=actor);
 if f.id is null then return jsonb_build_object('status','unavailable');end if;
 state:=case when f.status='accepted' then 'accepted' when f.status='declined' then 'declined'
  when f.requester_user_id=actor then 'outgoing' else 'incoming' end;
 return jsonb_build_object('status',state,'username',normalized);
end $$;
revoke all on function workset_username_private.manage(text,text) from public,anon,authenticated,service_role;
grant execute on function workset_username_private.manage(text,text) to authenticated;
create function public.workset_username_friend(p_action text,p_username text default null) returns jsonb
language sql security invoker set search_path='' as $$
 select workset_username_private.manage(p_action,p_username)
$$;
revoke all on function public.workset_username_friend(text,text) from public,anon,authenticated,service_role;
grant execute on function public.workset_username_friend(text,text) to authenticated;

-- Reuse existing response RPC, including old email friendships. Gate privileged
-- writes explicitly and serialize response with blocks and other friend requests.
create function workset_username_private.respond(p_id uuid,p_response text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); peer uuid;
begin
 if actor is null or not workset_deletion_gate.current_account_active()
 or not workset_deletion_gate.current_email_verified() or not workset_username_private.eligible(actor) then
  raise exception 'Verified active account required' using errcode='42501';
 end if;
 if p_response is null or p_response not in ('accepted','declined') then raise exception 'Invalid response' using errcode='22023';end if;
 select requester_user_id into peer from public.workset_friendships
 where id=p_id and addressee_user_id=actor and status='pending';
 if peer is null then raise exception 'Friend request not found' using errcode='42501';end if;
 perform workset_block_private.lock_pair(actor,peer);
 if p_response='accepted' and (not workset_username_private.eligible(peer) or workset_block_private.pair_blocked(actor,peer)) then
  raise exception 'Member unavailable' using errcode='42501';
 end if;
 update public.workset_friendships set status=p_response,responded_at=now()
 where id=p_id and requester_user_id=peer and addressee_user_id=actor and status='pending';
 if not found then raise exception 'Friend request not found' using errcode='42501';end if;
 return p_response;
end $$;
revoke all on function workset_username_private.respond(uuid,text) from public,anon,authenticated,service_role;
grant execute on function workset_username_private.respond(uuid,text) to authenticated;
create or replace function public.respond_workset_friend_request(target_friendship uuid,response text) returns text
language sql security invoker set search_path='' as $$
 select workset_username_private.respond(target_friendship,response)
$$;
revoke all on function public.respond_workset_friend_request(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.respond_workset_friend_request(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
