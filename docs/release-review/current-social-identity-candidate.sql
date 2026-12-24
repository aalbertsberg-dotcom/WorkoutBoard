-- REVIEW CANDIDATE ONLY: not a migration to run automatically.
-- WorkSet v2.16.38 / PR #179 / Priority 2.
-- Requires separate approval, isolated SQL validation and preflight before production.
-- Existing Community actions, grants and RLS remain unchanged; no data updates/backfill.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
do $preflight$
begin
 if (select md5(prosrc) from pg_proc where oid='workset_username_private.community_member(uuid,uuid,text)'::regprocedure) is distinct from '5ddd91145d00d5d31e268c684a56bdd7' then
  raise exception 'Community function has changed; stop and review';
 end if;
 if to_regprocedure('workset_username_private.safe_display_name(text)') is not null
 or to_regprocedure('workset_username_private.friend_identity(uuid)') is not null
 or to_regprocedure('public.workset_friend_identities(uuid[])') is not null then
  raise exception 'Identity candidate objects already exist; stop and review';
 end if;
end
$preflight$;

-- Sanitization only: never derive an identity from auth email or a login.
create function workset_username_private.safe_display_name(p_name text)
returns text language sql immutable security invoker set search_path='' as $$
 select case when char_length(btrim(p_name)) between 1 and 80
  and position('@' in p_name)=0 and p_name !~ '[[:cntrl:]]'
  and btrim(p_name) !~* '^(member-[0-9a-f]{16}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|member|workset member|community member|unnamed user|you)$'
 then btrim(p_name) else null end
$$;
revoke all on function workset_username_private.safe_display_name(text) from public,anon,authenticated,service_role;

-- Existing private function: add only the current consented display name after
-- existing visibility, eligibility and block checks. Preserve explicit Community aliases.
CREATE OR REPLACE FUNCTION workset_username_private.community_member(p_post uuid, p_peer uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); target uuid; own_name text; target_name text; target_display text; f public.workset_friendships%rowtype; state text; calls integer;
begin
 if actor is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then raise exception 'Verified active account required' using errcode='42501';end if;
 if p_action is null or p_action not in ('status','send','cancel','accept','decline','remove') then raise exception 'Invalid action' using errcode='22023';end if;
 select a.user_id into target from public.community_activity a where a.id=p_post and a.user_id=p_peer;
 if target is null or not workset_moderation_private.community_post_visible(p_post) then return jsonb_build_object('status','unavailable');end if;
 -- A visible post can still be reported or blocked when contact is restricted.
 -- Do not reveal the directory entry or permit friendship changes in this case.
 if not workset_username_private.eligible(actor) or not workset_username_private.eligible(target) then
  if p_action='status' then return jsonb_build_object('post_id',p_post,'user_id',target,'username',null,'status','unavailable');end if;
  return jsonb_build_object('status','unavailable');
 end if;
 if target=actor and p_action<>'status' then return jsonb_build_object('status','self');end if;
 -- The existing username sender locks its own handle row before the pair.
 -- Use the same order to avoid deadlocks. Never claim a handle for a peer.
 if p_action='send' then
  perform workset_username_private.ensure_handle();
  update workset_username_private.handles
   set lookup_count=case when lookup_window<=clock_timestamp()-interval '1 minute' then 1 else lookup_count+1 end,
       lookup_window=case when lookup_window<=clock_timestamp()-interval '1 minute' then clock_timestamp() else lookup_window end
   where user_id=actor and (lookup_window<=clock_timestamp()-interval '1 minute' or lookup_count<30)
   returning lookup_count into calls;
  if calls is null then return jsonb_build_object('status','rate_limited');end if;
 end if;
 if p_action<>'status' then
  perform workset_block_private.lock_pair(actor,target);
  if not workset_deletion_gate.current_account_active() or not workset_username_private.eligible(actor)
   or not workset_username_private.eligible(target) or workset_block_private.pair_blocked(actor,target)
   or not workset_moderation_private.community_post_visible(p_post)
   or not exists(select 1 from public.community_activity a where a.id=p_post and a.user_id=target)
  then return jsonb_build_object('status','unavailable');end if;
 end if;
 select h.username into target_name from workset_username_private.handles h where h.user_id=target;
 select coalesce(workset_username_private.safe_display_name(p.community_display_name),workset_username_private.safe_display_name(p.display_name)) into target_display from public.profiles p where p.id=target;
 if target=actor then return jsonb_build_object('post_id',p_post,'user_id',target,'username',target_name,'display_name',target_display,'status','self');end if;
 select * into f from public.workset_friendships
 where (requester_user_id=actor and addressee_user_id=target) or (requester_user_id=target and addressee_user_id=actor);
 if p_action='send' and f.id is null then
  select h.username into own_name from workset_username_private.handles h where h.user_id=actor;
  if own_name is null then return jsonb_build_object('status','unavailable');end if;
  -- No email lookup, no auto-accept on crossing requests. Use stable post owner.
  insert into public.workset_friendships(requester_user_id,addressee_user_id,requester_display_name,addressee_display_name)
   values(actor,target,'@'||own_name,coalesce('@'||target_name,'Community member')) on conflict do nothing;
 elsif p_action='cancel' and f.status='pending' and f.requester_user_id=actor then
  -- Resolve existing request notification via existing status-update trigger before removal.
  update public.workset_friendships set status='declined',responded_at=now() where id=f.id and requester_user_id=actor and status='pending';
  if found then delete from public.workset_friendships where id=f.id and requester_user_id=actor and status='declined';end if;
 elsif p_action in ('accept','decline') and f.status='pending' and f.addressee_user_id=actor then
  perform workset_username_private.respond(f.id,case when p_action='accept' then 'accepted' else 'declined' end);
 elsif p_action='remove' and f.status='accepted' then
  delete from public.workset_friendships where id=f.id and status='accepted' and (requester_user_id=actor or addressee_user_id=actor);
 end if;
 select * into f from public.workset_friendships
 where (requester_user_id=actor and addressee_user_id=target) or (requester_user_id=target and addressee_user_id=actor);
 state:=case when f.id is null then 'none' when f.status='accepted' then 'accepted' when f.status='declined' then 'declined'
 when f.requester_user_id=actor then 'outgoing' else 'incoming' end;
 return jsonb_build_object('post_id',p_post,'user_id',target,'username',target_name,'display_name',target_display,'status',state);
end$function$;

-- Relationship-scoped private reader. Direct calls still check membership,
-- eligibility and blocks. No arbitrary user IDs, email or directory lookup.
create function workset_username_private.friend_identity(p_friendship uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); peer uuid; label text; handle text;
begin
 if actor is null or not workset_deletion_gate.current_account_active()
  or not workset_deletion_gate.current_email_verified()
  or not workset_username_private.eligible(actor) then return null;end if;
 select case when f.requester_user_id=actor then f.addressee_user_id else f.requester_user_id end
 into peer from public.workset_friendships f
 where f.id=p_friendship and f.status in ('pending','accepted')
 and (f.requester_user_id=actor or f.addressee_user_id=actor);
 if peer is null or peer=actor or workset_block_private.pair_blocked(actor,peer)
  or not workset_username_private.eligible(peer) then return null;end if;
 select workset_username_private.safe_display_name(p.display_name) into label from public.profiles p where p.id=peer;
 select h.username into handle from workset_username_private.handles h where h.user_id=peer;
 return jsonb_build_object('friendship_id',p_friendship,'user_id',peer,'display_name',label,'username',handle);
end
$$;
revoke all on function workset_username_private.friend_identity(uuid) from public,anon,authenticated,service_role;
grant execute on function workset_username_private.friend_identity(uuid) to authenticated;

-- INVOKER wrapper additionally enforces existing friendship RLS.
create function public.workset_friend_identities(p_friendships uuid[])
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not workset_deletion_gate.current_account_active()
  or not workset_deletion_gate.current_email_verified() then raise exception 'Verified active account required' using errcode='42501';end if;
 if p_friendships is null or cardinality(p_friendships)>100 then raise exception 'Invalid friendship list' using errcode='22023';end if;
 select coalesce(jsonb_agg(identity) filter(where identity is not null),'[]'::jsonb)
 into result from (
  select workset_username_private.friend_identity(f.id) as identity
  from public.workset_friendships f where f.id=any(p_friendships)
  and f.status in ('pending','accepted')
  and (f.requester_user_id=auth.uid() or f.addressee_user_id=auth.uid())
 ) visible;
 return result;
end
$$;
revoke all on function public.workset_friend_identities(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.workset_friend_identities(uuid[]) to authenticated;
notify pgrst,'reload schema';
commit;
