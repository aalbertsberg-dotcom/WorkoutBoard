-- STAGING CANDIDATE ONLY: final hard-delete gate for the Auth admin API.
-- Never use direct auth.users DELETE to exercise this on production.
-- The fulfillment service must claim the request, reconcile shared records,
-- revoke sessions and remove media through Storage API before calling Auth.
begin;
create function workset_private.guard_auth_account_hard_delete()
returns trigger language plpgsql volatile security definer set search_path='' as $$
begin
 -- A fresh read after taking the locks is required. Fail closed rather than
 -- wait behind active writes or rely on an older repeatable-read snapshot.
 if current_setting('transaction_isolation') <> 'read committed' then
  raise exception 'Deletion requires read committed isolation' using errcode='25001';
 end if;
 lock table public.account_deletion_requests, workset_private.account_deletion_claims,
  public.community_activity, public.program_group_invites, public.program_group_members,
  public.program_group_posts, public.program_group_results, public.program_groups,
  public.progress_photos, public.session_participants, public.session_results,
  public.shared_sessions, public.together_invites, public.training_sessions,
  public.workout_edit_audit, public.workset_chat_members, public.workset_chat_messages,
  public.workset_chats, auth.sessions, storage.objects
  in share row exclusive mode nowait;
 if not exists(select 1 from public.account_deletion_requests r
     where r.user_id=old.id and r.status='processing'
       and exists(select 1 from workset_private.account_deletion_claims c where c.user_id=r.user_id)) then
  raise exception 'An approved processing request is required' using errcode='42501';
 end if;
 perform workset_private.assert_no_shared_deletion_loss(old.id);
 -- A claim alone is not a permission to bypass the service lifecycle.
 if old.banned_until is null or old.banned_until<=clock_timestamp() then
  raise exception 'Account login must remain disabled' using errcode='23514';
 end if;
 if not exists(select 1 from workset_private.account_deletion_claims c
   where c.user_id=old.id and c.drain_until<=clock_timestamp()
     and c.final_authorized_until>clock_timestamp()) then
  raise exception 'Completed drain and fresh final authorization required' using errcode='23514';
 end if;
 -- Ownerless uploads in the user's private photo folder count too.
 -- Do not delete storage metadata here; actual blobs must be removed via API.
 if exists(select 1 from storage.objects o where o.owner=old.id
     or o.owner_id=old.id::text
     or (o.bucket_id='workoutboard-progress' and split_part(o.name,'/',1)=old.id::text))
    or exists(select 1 from public.progress_photos p where p.user_id=old.id) then
  raise exception 'Private media cleanup is incomplete' using errcode='23514';
 end if;
 if exists(select 1 from auth.sessions s where s.user_id=old.id) then
  raise exception 'Active sessions must be revoked before deletion' using errcode='23514';
 end if;
 return old;
end
$$;
revoke all on function workset_private.guard_auth_account_hard_delete() from public,anon,authenticated;
create trigger workset_guard_account_hard_delete
 before delete on auth.users for each row
 execute function workset_private.guard_auth_account_hard_delete();
commit;
