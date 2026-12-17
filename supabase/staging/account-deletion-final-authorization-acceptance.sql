-- Run in WorkSet-Staging only, with the shared-record and canonical guard definitions loaded inside the SAME rollback transaction.
begin;
-- Candidate only: protection against unintended shared-record cascades.
-- Not a complete account deletion implementation. Do not deploy this alone.
-- No public RPC, client grants, or service credentials.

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


-- Canonical recoverable lifecycle (#106) final authorization candidate.
-- Install only after the worker supports the authorization RPC and staging
-- cleanup is adapted. Do not stack the alternate account_deletion_claims gate.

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

do $$declare a uuid:='f3000000-0000-4000-8000-000000000001';b uuid:='f3000000-0000-4000-8000-000000000002';j jsonb;t uuid;begin
 if exists(select 1 from auth.users) or exists(select 1 from workset_deletion_private.requests where status in ('scheduled','purging')) then raise exception 'Staging must be empty';end if;
 insert into auth.users(id,email,aud,role,raw_user_meta_data) values(a,'ws-stage-final-a@example.invalid','authenticated','authenticated','{}'),(b,'ws-stage-final-b@example.invalid','authenticated','authenticated','{}');
 insert into auth.sessions(id,user_id,created_at,updated_at) values(gen_random_uuid(),a,now(),now());
 perform public.workset_deletion_request(a,'delete_now');
 j:=public.workset_deletion_claim();t:=(j->>'leaseToken')::uuid;
 if j->>'accountId' is distinct from a::text then raise exception 'wrong worker account';end if;
 begin delete from auth.users where id=a;raise exception 'Unauthorized deletion passed';exception when insufficient_privilege then null;end;
 begin perform public.workset_authorize_final_erasure(a,gen_random_uuid());raise exception 'Wrong lease accepted';exception when insufficient_privilege then null;end;
 perform public.workset_capture_deletion_receipt(a,t);
 if public.workset_erasure_inventory(a,t)->>'authPresent'<>'true' then raise exception 'Inventory did not verify account';end if;
 begin perform public.workset_erasure_inventory(a,gen_random_uuid());raise exception 'Inventory accepted wrong lease';exception when insufficient_privilege then null;end;
 -- Synthetic metadata only, rollback the entire subtransaction. Never issue SQL storage DELETE.
 begin
  insert into storage.objects(bucket_id,name,owner_id) values('workoutboard-progress',a::text||'/synthetic.png',b::text);
  begin perform public.workset_erasure_inventory(a,t);raise exception 'Mixed ownership accepted';exception when check_violation then null;end;
  raise sqlstate 'P0002' using message='rollback synthetic fixture';
 exception when sqlstate 'P0002' then null;end;
 if jsonb_array_length(public.workset_erasure_inventory(a,t)->'objects')<>0 then raise exception 'Unexpected inventory';end if;
 begin perform public.workset_authorize_final_erasure(a,t);raise exception 'Unbanned account accepted';exception when check_violation then null;end;
 update auth.users set banned_until=now()+interval '1 day' where id=a;
 perform public.workset_prepare_shared_erasure(a,t);
 perform public.workset_scrub_erasure_actor_refs(a,t);
 if not public.workset_authorize_final_erasure(a,t) then raise exception 'Authorization failed';end if;
 if exists(select 1 from auth.sessions where user_id=a) then raise exception 'Session revocation failed';end if;
 insert into auth.sessions(id,user_id,created_at,updated_at) values(gen_random_uuid(),a,now(),now());
 begin delete from auth.users where id=a;raise exception 'Reappeared session accepted';exception when check_violation then null;end;
 perform public.workset_authorize_final_erasure(a,t);
 update workset_deletion_private.final_erasure_authorizations set expires_at=now()-interval '1 second' where account_id=a;
 begin delete from auth.users where id=a;raise exception 'Expired authorization accepted';exception when insufficient_privilege then null;end;
 perform public.workset_authorize_final_erasure(a,t);
 delete from auth.users where id=a;
 if exists(select 1 from auth.users where id=a) or not exists(select 1 from auth.users where id=b) then raise exception 'Erasure isolation failed';end if;
 if (public.workset_verify_erasure_references(a,t)->>'ok') is distinct from 'true' then raise exception 'Residual references';end if;
 if not public.workset_complete_deletion_and_notice(a,t) then raise exception 'Completion failed';end if;
end$$;
rollback;
select 'PASS: canonical final guard rejects unauthorized, wrong lease, unbanned, late session and expired authorization; erasure and unrelated account preserved; rollback' result;
