-- Canonical recoverable lifecycle (#106) final authorization candidate.
-- Install only after the worker supports the authorization RPC and staging
-- cleanup is adapted. Do not stack the alternate account_deletion_claims gate.
begin;
create table workset_deletion_private.final_erasure_authorizations(
 account_id uuid primary key references workset_deletion_private.requests(account_id),
 lease_token uuid not null, expires_at timestamptz not null
);
alter table workset_deletion_private.final_erasure_authorizations enable row level security;
revoke all on workset_deletion_private.final_erasure_authorizations from public,anon,authenticated,service_role;
create function workset_deletion_private.assert_final_erasure_ready(p_account uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 perform workset_private.assert_no_shared_deletion_loss(p_account);
 if exists(select 1 from storage.objects o where o.owner=p_account or o.owner_id=p_account::text or split_part(o.name,'/',1)=p_account::text) then
  raise exception 'Storage API removal not confirmed' using errcode='23514';
 end if;
 if not exists(select 1 from workset_deletion_private.completion_notices where account_id=p_account and state='awaiting_erasure') then
  raise exception 'Completion receipt required' using errcode='23514';
 end if;
 if not exists(select 1 from auth.users where id=p_account and banned_until>clock_timestamp()) then
  raise exception 'New login must be disabled' using errcode='23514';
 end if;
end
$$;
revoke all on function workset_deletion_private.assert_final_erasure_ready(uuid) from public,anon,authenticated,service_role;
create function public.workset_authorize_final_erasure(p_account uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare r workset_deletion_private.requests%rowtype;
begin
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp() then
  raise exception 'Live worker lease required' using errcode='42501';
 end if;
 perform workset_deletion_private.assert_final_erasure_ready(p_account);
 -- Existing restrictive actor gates deny suspended and purging accounts.
 -- Revoke Auth sessions only at irreversible finalization, not during grace.
 delete from auth.sessions where user_id=p_account;
 delete from public.progress_photos where user_id=p_account;
 insert into workset_deletion_private.final_erasure_authorizations(account_id,lease_token,expires_at)
 values(p_account,p_token,least(r.lease_until,clock_timestamp()+interval '2 minutes'))
 on conflict(account_id) do update set lease_token=excluded.lease_token,expires_at=excluded.expires_at;
 return true;
end
$$;
revoke all on function public.workset_authorize_final_erasure(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_authorize_final_erasure(uuid,uuid) to service_role;
create function workset_deletion_private.guard_canonical_hard_delete()
returns trigger language plpgsql volatile security definer set search_path='' as $$
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'Read committed required' using errcode='25001';end if;
 lock table workset_deletion_private.requests,workset_deletion_private.final_erasure_authorizations,
  workset_deletion_private.completion_notices,public.community_activity,public.program_group_invites,
  public.program_group_members,public.program_group_posts,public.program_group_results,public.program_groups,
  public.progress_photos,public.session_participants,public.session_results,public.shared_sessions,
  public.together_invites,public.training_sessions,public.workout_edit_audit,public.workset_chat_members,
  public.workset_chat_messages,public.workset_chats,auth.sessions,storage.objects
 in share row exclusive mode nowait;
 if not exists(select 1 from workset_deletion_private.requests r
  join workset_deletion_private.final_erasure_authorizations a on a.account_id=r.account_id and a.lease_token=r.lease_token
  where r.account_id=old.id and r.status='purging' and r.lease_until>clock_timestamp() and a.expires_at>clock_timestamp()) then
   raise exception 'Fresh lease-bound erasure authorization required' using errcode='42501';
 end if;
 perform workset_deletion_private.assert_final_erasure_ready(old.id);
 if exists(select 1 from auth.sessions where user_id=old.id) or exists(select 1 from public.progress_photos where user_id=old.id) then
  raise exception 'Sessions or media reappeared' using errcode='23514';
 end if;
 return old;
end
$$;
revoke all on function workset_deletion_private.guard_canonical_hard_delete() from public,anon,authenticated,service_role;
create trigger workset_guard_canonical_hard_delete before delete on auth.users
for each row execute function workset_deletion_private.guard_canonical_hard_delete();
-- Inventory the actual metadata, including objects not listed under the
-- expected folder. Never allow a mixed-owner object to be removed.
create function public.workset_erasure_inventory(p_account uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r workset_deletion_private.requests%rowtype; objects jsonb;
begin
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp()
 then raise exception 'Live worker lease required' using errcode='42501';end if;
 if exists(select 1 from storage.objects o where
 (o.owner=p_account or o.owner_id=p_account::text or split_part(o.name,'/',1)=p_account::text)
 and (o.bucket_id<>'workoutboard-progress' or split_part(o.name,'/',1)<>p_account::text
 or (o.owner is not null and o.owner<>p_account) or (o.owner_id is not null and o.owner_id<>p_account::text)))
 then raise exception 'Ambiguous media ownership requires review' using errcode='23514';end if;
 select coalesce(jsonb_agg(jsonb_build_object('bucket',x.bucket_id,'path',x.name)),'[]'::jsonb) into objects
 from (select o.bucket_id,o.name from storage.objects o where o.bucket_id='workoutboard-progress'
 and split_part(o.name,'/',1)=p_account::text order by o.name limit 100) x;
 return jsonb_build_object('authPresent',exists(select 1 from auth.users where id=p_account),'objects',objects);
end
$$;
revoke all on function public.workset_erasure_inventory(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_erasure_inventory(uuid,uuid) to service_role;
commit;
