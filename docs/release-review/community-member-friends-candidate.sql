-- REVIEW CANDIDATE ONLY. Apply after isolated acceptance and separate approval.
-- No registry exposure, existing data rewrite, new table grants, or account deletion.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create function workset_username_private.community_member(p_post uuid,p_peer uuid,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); target uuid; own_name text; target_name text; f public.workset_friendships%rowtype; state text; calls integer;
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
 if target=actor then return jsonb_build_object('post_id',p_post,'user_id',target,'username',target_name,'status','self');end if;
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
 return jsonb_build_object('post_id',p_post,'user_id',target,'username',target_name,'status',state);
end$$;
revoke all on function workset_username_private.community_member(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function workset_username_private.community_member(uuid,uuid,text) to authenticated;
-- INVOKER wrappers keep existing Community RLS in the read and action path.
-- Only current handle/status for posts already visible to the caller; no profile or auth email fields.
create function public.workset_community_members(p_posts uuid[]) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then raise exception 'Verified active account required' using errcode='42501';end if;
 if p_posts is null or cardinality(p_posts)>80 then raise exception 'Invalid post list' using errcode='22023';end if;
 select coalesce(jsonb_agg(workset_username_private.community_member(a.id,a.user_id,'status')),'[]'::jsonb) into result
 from public.community_activity a where a.id=any(p_posts);
 return result;
end$$;
revoke all on function public.workset_community_members(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.workset_community_members(uuid[]) to authenticated;
create function public.workset_community_friend(p_post uuid,p_peer uuid,p_action text) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.community_activity a where a.id=p_post and a.user_id=p_peer) then return jsonb_build_object('status','unavailable');end if;
 return workset_username_private.community_member(p_post,p_peer,p_action);
end$$;
revoke all on function public.workset_community_friend(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.workset_community_friend(uuid,uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
