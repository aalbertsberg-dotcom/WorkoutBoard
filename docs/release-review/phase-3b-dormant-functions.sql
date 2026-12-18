-- Phase 3B review candidate: exact canonical function bodies, completely dormant.
-- Isolated validation only until owner approves. NO execution, scheduler, grants,
-- Auth trigger attachment, endpoint activation, or account data changes.
-- Do not use this candidate as an activation migration. All runtime roles denied.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
set local check_function_bodies=on;
do $preflight$
begin
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='workset_deletion_private' and c.relkind='r' and c.relrowsecurity)<>5 then raise exception 'Phase 3A prerequisite missing';end if;
 if exists(select 1 from workset_deletion_private.requests) then raise exception 'Lifecycle not empty';end if;
 if to_regnamespace('workset_private') is not null then raise exception 'Existing shared private schema requires review';end if;
 if exists(select 1 from pg_trigger t where t.tgrelid='auth.users'::regclass and not t.tgisinternal and (t.tgtype & 8)=8) then raise exception 'Existing Auth delete trigger requires review';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','workset_deletion_private','workset_private') and p.proname in ('account_deletion_dependencies','assert_no_shared_deletion_loss','transfer_departing_group','workset_deletion_request','workset_deletion_claim','workset_deletion_worker','workset_deletion_session_valid','workset_deletion_allow_attempt','workset_deletion_request_for_session','workset_prepare_shared_erasure','workset_scrub_erasure_actor_refs','workset_capture_deletion_receipt','workset_complete_deletion_and_notice','workset_claim_deletion_notice','workset_finish_deletion_notice','assert_final_erasure_ready','workset_authorize_final_erasure','guard_canonical_hard_delete','workset_erasure_inventory','workset_verify_erasure_references','workset_register_device_erasure_receipt','workset_check_device_erasure_receipt','workset_prune_device_erasure_receipts')) then raise exception 'Existing canonical function requires review';end if;
end
$preflight$;
create schema workset_private;
revoke all on schema workset_private from public,anon,authenticated,service_role;

-- Staging definition MD5 99e0f7b7c7312e10cfb03bf732b75622
CREATE FUNCTION workset_private.account_deletion_dependencies(p_user uuid)
 RETURNS TABLE(dependency text, affected bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function workset_private.account_deletion_dependencies(uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 f60c47290c5b81fb845e6c79e9ca964b
CREATE FUNCTION workset_private.assert_no_shared_deletion_loss(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_user is null then raise exception 'Account identifier required'; end if;
 if exists(select 1 from workset_private.account_deletion_dependencies(p_user) where affected>0) then
   raise exception 'Shared records require preservation before account deletion' using errcode='23514';
 end if;
end;
$function$;
revoke all on function workset_private.assert_no_shared_deletion_loss(uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 8f1005e16ac41aaa83873534a42d12c2
CREATE FUNCTION workset_private.transfer_departing_group(p_user uuid, p_group uuid, p_successor uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function workset_private.transfer_departing_group(uuid, uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 ee169b751dd88e21bae316a305152356
CREATE FUNCTION public.workset_deletion_request(p_account uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
  if p_account is null or p_action is null or p_action not in ('status','schedule','delete_now','restore') then
    raise exception 'invalid deletion request';
  end if;
  if p_action in ('schedule','delete_now') then
    insert into workset_deletion_private.requests(account_id) values(p_account) on conflict do nothing;
  end if;
  select * into r from workset_deletion_private.requests where account_id=p_account for update;
  if not found then
    if p_action='status' then return jsonb_build_object('status','active'); end if;
    raise exception 'account not scheduled';
  end if;
  ts:=clock_timestamp();
  if p_action='schedule' then
    if r.status='active' then
      update workset_deletion_private.requests set status='scheduled',requested_at=ts,purge_at=ts+interval '720 hours'
        where account_id=p_account returning * into r;
    elsif r.status<>'scheduled' then raise exception 'account cannot be scheduled';
    end if;
  elsif p_action='restore' then
    if r.status<>'scheduled' or ts>=r.purge_at then raise exception 'recovery unavailable'; end if;
    update workset_deletion_private.requests set status='active',requested_at=null,purge_at=null
      where account_id=p_account returning * into r;
  elsif p_action='delete_now' and r.status in ('active','scheduled') then
    update workset_deletion_private.requests set status='purging',requested_at=coalesce(requested_at,ts),purge_at=ts
      where account_id=p_account returning * into r;
  end if;
  -- Never expose the worker lease through an account status response.
  return jsonb_build_object('status',r.status,'requestedAt',r.requested_at,'purgeAt',r.purge_at,'completedAt',r.completed_at);
end;
$function$;
revoke all on function public.workset_deletion_request(uuid, text) from public,anon,authenticated,service_role;

-- Staging definition MD5 7532be04262580011f24051ed7d90f5f
CREATE FUNCTION public.workset_deletion_claim()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
  select * into r from workset_deletion_private.requests
    where (status='scheduled' and purge_at<=clock_timestamp())
       or (status='purging' and (lease_until is null or lease_until<=clock_timestamp()))
    order by purge_at,account_id limit 1 for update skip locked;
  if not found then return null; end if;
  ts:=clock_timestamp();
  update workset_deletion_private.requests set status='purging',lease_token=gen_random_uuid(),lease_until=ts+interval '5 minutes'
    where account_id=r.account_id returning * into r;
  return jsonb_build_object('accountId',r.account_id,'leaseToken',r.lease_token,'leaseUntil',r.lease_until);
end;
$function$;
revoke all on function public.workset_deletion_claim() from public,anon,authenticated,service_role;

-- Staging definition MD5 208b9dd92930796dbb2bca7bcd8f1728
CREATE FUNCTION public.workset_deletion_worker(p_account uuid, p_token uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
 if p_account is null or p_token is null or p_action is null or p_action not in ('renew','retry')
 then raise exception 'invalid worker request; completion requires verified outbox'; end if;
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 ts:=clock_timestamp();
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=ts
 then raise exception 'worker lease expired or invalid'; end if;
 if p_action='renew' then
  update workset_deletion_private.requests set lease_until=ts+interval '5 minutes' where account_id=p_account returning * into r;
 else
  -- Keep the lease until its normal expiry as a bounded retry delay.
  -- A worker may not re-use the old token after reporting failure.
  update workset_deletion_private.requests set lease_token=gen_random_uuid(),lease_until=ts+interval '5 minutes'
   where account_id=p_account returning * into r;
 end if;
 return jsonb_build_object('status',r.status,'leaseUntil',r.lease_until,'completedAt',r.completed_at);
end;
$function$;
revoke all on function public.workset_deletion_worker(uuid, uuid, text) from public,anon,authenticated,service_role;

-- Staging definition MD5 a557902399d963c1f16425c3306584a4
CREATE FUNCTION public.workset_deletion_session_valid(p_account uuid, p_session uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  where s.id=p_session and s.user_id=p_account and (s.not_after is null or s.not_after>statement_timestamp()));
$function$;
revoke all on function public.workset_deletion_session_valid(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 5e1d0ecc8956481ce4efa0efc2b1f578
CREATE FUNCTION public.workset_deletion_allow_attempt(p_account uuid, p_session uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ts timestamptz:=clock_timestamp(); accepted integer;
begin
 if not public.workset_deletion_session_valid(p_account,p_session) then return false; end if;
 insert into workset_deletion_private.reauth_attempts as a(account_id,window_started_at,attempts)
 values(p_account,ts,1)
 on conflict(account_id) do update
 set window_started_at=case when a.window_started_at<=ts-interval '15 minutes' then ts else a.window_started_at end,
     attempts=case when a.window_started_at<=ts-interval '15 minutes' then 1 else a.attempts+1 end
 where a.window_started_at<=ts-interval '15 minutes' or a.attempts<5
 returning attempts into accepted;
 return accepted is not null;
end;
$function$;
revoke all on function public.workset_deletion_allow_attempt(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 5402e4e548cbd4789059b17f31729d5a
CREATE FUNCTION public.workset_deletion_request_for_session(p_account uuid, p_session uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_account
 and (s.not_after is null or s.not_after>clock_timestamp()) for share;
 if not found then raise exception 'session invalid'; end if;
 return public.workset_deletion_request(p_account,p_action);
end;
$function$;
revoke all on function public.workset_deletion_request_for_session(uuid, uuid, text) from public,anon,authenticated,service_role;

-- Staging definition MD5 a5b53fe6ea737087b562d3c777343fbe
CREATE FUNCTION public.workset_prepare_shared_erasure(p_account uuid, p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.workset_prepare_shared_erasure(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 7f3089aa44a910ac4f580edfae1b1097
CREATE FUNCTION public.workset_scrub_erasure_actor_refs(p_account uuid, p_token uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; changed integer;
begin
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp() then raise exception 'worker lease invalid'; end if;
 -- Preserve another user's historical max values; only remove the deleted actor's UUID.
 update public.one_rep_max_history set changed_by=null where changed_by=p_account and user_id<>p_account;
 get diagnostics changed=row_count;
 if r.lease_until<=clock_timestamp() then raise exception 'worker lease expired'; end if;
 return changed;
end $function$;
revoke all on function public.workset_scrub_erasure_actor_refs(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 fbaa624718a040a100e57049cc7671a4
CREATE FUNCTION public.workset_capture_deletion_receipt(p_account uuid, p_token uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; destination text;
begin
 if p_account is null or p_token is null then raise exception 'invalid worker identity'; end if;
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp()
 then raise exception 'worker lease expired or invalid'; end if;
 if exists(select 1 from workset_deletion_private.completion_notices where account_id=p_account) then return true; end if;
 select case when email_confirmed_at is not null and length(email) between 3 and 320
              then email else null end into destination from auth.users where id=p_account;
 if not found then raise exception 'missing receipt for absent account'; end if;
 insert into workset_deletion_private.completion_notices(account_id,recipient_email) values(p_account,destination);
 return true;
end;
$function$;
revoke all on function public.workset_capture_deletion_receipt(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 c8732e6aa6a21c25a3c25dd0dfd98496
CREATE FUNCTION public.workset_complete_deletion_and_notice(p_account uuid, p_token uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; ts timestamptz;
begin
 if p_account is null or p_token is null then raise exception 'invalid worker identity'; end if;
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 ts:=clock_timestamp();
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=ts
 then raise exception 'worker lease expired or invalid'; end if;
 -- The trusted adapter must also verify storage objects, all non-FK references
 -- and external work. Database guard independently rejects live Auth records.
 if exists(select 1 from auth.users where id=p_account) then raise exception 'Auth account still exists'; end if;
 update workset_deletion_private.completion_notices
 set state=case when recipient_email is null then 'not_applicable' else 'pending' end,
     ready_at=ts,
     next_attempt_at=case when recipient_email is not null then ts else null end,
     finished_at=case when recipient_email is null then ts else null end
 where account_id=p_account and state='awaiting_erasure';
 if not found then raise exception 'missing or invalid completion receipt'; end if;
 update workset_deletion_private.requests set status='deleted',completed_at=ts,lease_token=null,lease_until=null
 where account_id=p_account;
 return true;
end;
$function$;
revoke all on function public.workset_complete_deletion_and_notice(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 5215147b1292d8ef8e722e173ad2a1c8
CREATE FUNCTION public.workset_claim_deletion_notice()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n workset_deletion_private.completion_notices%rowtype; ts timestamptz:=clock_timestamp();
begin
 update workset_deletion_private.completion_notices
 set state='undelivered',recipient_email=null,lease_token=null,lease_until=null,next_attempt_at=null,finished_at=ts
 where state='pending' and (lease_until is null or lease_until<=ts)
 and ((first_attempt_at is not null and first_attempt_at+interval '23 hours'<=ts)
  or (first_attempt_at is null and ready_at+interval '7 days'<=ts));
 select * into n from workset_deletion_private.completion_notices
 where state='pending' and next_attempt_at<=ts and (lease_until is null or lease_until<=ts)
 and (first_attempt_at is null or first_attempt_at+interval '23 hours'>ts+interval '2 minutes')
 order by next_attempt_at,notice_id limit 1 for update skip locked;
 if not found then return null; end if;
 update workset_deletion_private.completion_notices
 set first_attempt_at=coalesce(first_attempt_at,ts),lease_token=gen_random_uuid(),lease_until=ts+interval '2 minutes'
 where account_id=n.account_id returning * into n;
 return jsonb_build_object('noticeId',n.notice_id,'recipientEmail',n.recipient_email,'leaseToken',n.lease_token,'leaseUntil',n.lease_until);
end;
$function$;
revoke all on function public.workset_claim_deletion_notice() from public,anon,authenticated,service_role;

-- Staging definition MD5 1b8b1007c344dc8924193cda25d5147f
CREATE FUNCTION public.workset_finish_deletion_notice(p_notice uuid, p_token uuid, p_outcome text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n workset_deletion_private.completion_notices%rowtype; ts timestamptz;
begin
 if p_notice is null or p_token is null or p_outcome is null or p_outcome not in ('sent','retry','undelivered')
 then raise exception 'invalid notice outcome'; end if;
 select * into n from workset_deletion_private.completion_notices where notice_id=p_notice for update;
 ts:=clock_timestamp();
 if not found or n.state<>'pending' or n.lease_token is distinct from p_token or n.lease_until<=ts
 then raise exception 'notice lease expired or invalid'; end if;
 if p_outcome='retry' then
  update workset_deletion_private.completion_notices set next_attempt_at=ts+interval '5 minutes',lease_token=null,lease_until=null where notice_id=p_notice;
 else
  update workset_deletion_private.completion_notices set state=p_outcome,recipient_email=null,next_attempt_at=null,lease_token=null,lease_until=null,finished_at=ts where notice_id=p_notice;
 end if;
 return true;
end;
$function$;
revoke all on function public.workset_finish_deletion_notice(uuid, uuid, text) from public,anon,authenticated,service_role;

-- Staging definition MD5 8cb3156e43a8fba98b73fad6c3707d98
CREATE FUNCTION workset_deletion_private.assert_final_erasure_ready(p_account uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function workset_deletion_private.assert_final_erasure_ready(uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 0683ca0221775d6827c766d094f07fb1
CREATE FUNCTION public.workset_authorize_final_erasure(p_account uuid, p_token uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.workset_authorize_final_erasure(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 07b70a2dcdaaa881a9c23aaec953acc3
CREATE FUNCTION workset_deletion_private.guard_canonical_hard_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function workset_deletion_private.guard_canonical_hard_delete() from public,anon,authenticated,service_role;

-- Staging definition MD5 5f25b9ffee7a26fcc45f4898d389c3ab
CREATE FUNCTION public.workset_erasure_inventory(p_account uuid, p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.workset_erasure_inventory(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 68522d1b6a6cbb5f61a91277f7f32f60
CREATE FUNCTION public.workset_verify_erasure_references(p_account uuid, p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; c record; matches bigint; residual jsonb:='{}'::jsonb; auth_present boolean; storage_count bigint;
begin
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp() then raise exception 'worker lease invalid'; end if;
 -- Inspect every public base-table UUID and JSON/JSONB column, plus known
 -- canonical pair. Only counts, never row bodies. Do not automatically erase
 -- other users' JSON: residual matches must be reviewed and resolved safely.
 for c in select col.table_name,col.column_name,col.data_type from information_schema.columns col
 join information_schema.tables t on t.table_schema=col.table_schema and t.table_name=col.table_name
 where col.table_schema='public' and t.table_type='BASE TABLE'
 and (col.data_type in ('uuid','json','jsonb') or (col.table_name='workset_chats' and col.column_name='direct_pair'))
 order by col.table_name,col.column_name loop
  if c.data_type='uuid' then
   execute format('select count(*) from public.%I where %I=$1',c.table_name,c.column_name) into matches using p_account;
  else
   execute format('select count(*) from public.%I where strpos(lower(%I::text),$1::text)>0',c.table_name,c.column_name) into matches using p_account;
  end if;
  if matches>0 then residual:=residual||jsonb_build_object(c.table_name||'.'||c.column_name,matches); end if;
 end loop;
 select exists(select 1 from auth.users where id=p_account) into auth_present;
 select count(*) into storage_count from storage.objects where owner_id=p_account::text or owner=p_account or split_part(name,'/',1)=p_account::text;
 if r.lease_until<=clock_timestamp() then raise exception 'worker lease expired'; end if;
 return jsonb_build_object('ok',not auth_present and storage_count=0 and residual='{}'::jsonb,'authPresent',auth_present,'storageObjects',storage_count,'references',residual);
end $function$;
revoke all on function public.workset_verify_erasure_references(uuid, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 de5642631cf1f57d590f1410ab436995
CREATE FUNCTION public.workset_register_device_erasure_receipt(p_digest text, p_expected_user uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); d bytea;
begin
 if actor is null or actor is distinct from p_expected_user or not workset_deletion_gate.current_account_active() or p_digest is null or p_digest !~ '^[a-f0-9]{64}$' then
  raise exception 'Active verified account required' using errcode='42501';
 end if;
 d:=decode(p_digest,'hex');
 perform pg_advisory_xact_lock(hashtextextended('device-erasure:'||actor::text,0));
 if exists(select 1 from workset_deletion_private.device_erasure_receipts where digest=d and account_id=actor) then return true;end if;
 if (select count(*) from workset_deletion_private.device_erasure_receipts where account_id=actor)>=32 then return false;end if;
 insert into workset_deletion_private.device_erasure_receipts(digest,account_id) values(d,actor) on conflict do nothing;
 return found;
end
$function$;
revoke all on function public.workset_register_device_erasure_receipt(text, uuid) from public,anon,authenticated,service_role;

-- Staging definition MD5 11de1e8f6cfc98d349f0e072db248daf
CREATE FUNCTION public.workset_check_device_erasure_receipt(p_secret text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when p_secret ~ '^[a-f0-9]{64}$' then exists(
  select 1 from workset_deletion_private.device_erasure_receipts d
  join workset_deletion_private.requests r on r.account_id=d.account_id
  where d.digest=sha256(decode(p_secret,'hex')) and r.status='deleted'
    and r.completed_at>statement_timestamp()-interval '90 days'
 ) else false end
$function$;
revoke all on function public.workset_check_device_erasure_receipt(text) from public,anon,authenticated,service_role;

-- Staging definition MD5 7560fad4ed733abde7cc0f69ce63d43a
CREATE FUNCTION public.workset_prune_device_erasure_receipts()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n bigint;
begin
 delete from workset_deletion_private.device_erasure_receipts d using workset_deletion_private.requests r
 where d.account_id=r.account_id and r.status='deleted' and r.completed_at<=clock_timestamp()-interval '90 days';
 get diagnostics n=row_count;return n;
end
$function$;
revoke all on function public.workset_prune_device_erasure_receipts() from public,anon,authenticated,service_role;

-- Verify exact definitions and that all runtime roles are denied execute.
do $postflight$
declare f record; fn oid; role_name text;
begin
 for f in select * from (values
 ('workset_private.account_deletion_dependencies(uuid)','99e0f7b7c7312e10cfb03bf732b75622'),
 ('workset_private.assert_no_shared_deletion_loss(uuid)','f60c47290c5b81fb845e6c79e9ca964b'),
 ('workset_private.transfer_departing_group(uuid, uuid, uuid)','8f1005e16ac41aaa83873534a42d12c2'),
 ('public.workset_deletion_request(uuid, text)','ee169b751dd88e21bae316a305152356'),
 ('public.workset_deletion_claim()','7532be04262580011f24051ed7d90f5f'),
 ('public.workset_deletion_worker(uuid, uuid, text)','208b9dd92930796dbb2bca7bcd8f1728'),
 ('public.workset_deletion_session_valid(uuid, uuid)','a557902399d963c1f16425c3306584a4'),
 ('public.workset_deletion_allow_attempt(uuid, uuid)','5e1d0ecc8956481ce4efa0efc2b1f578'),
 ('public.workset_deletion_request_for_session(uuid, uuid, text)','5402e4e548cbd4789059b17f31729d5a'),
 ('public.workset_prepare_shared_erasure(uuid, uuid)','a5b53fe6ea737087b562d3c777343fbe'),
 ('public.workset_scrub_erasure_actor_refs(uuid, uuid)','7f3089aa44a910ac4f580edfae1b1097'),
 ('public.workset_capture_deletion_receipt(uuid, uuid)','fbaa624718a040a100e57049cc7671a4'),
 ('public.workset_complete_deletion_and_notice(uuid, uuid)','c8732e6aa6a21c25a3c25dd0dfd98496'),
 ('public.workset_claim_deletion_notice()','5215147b1292d8ef8e722e173ad2a1c8'),
 ('public.workset_finish_deletion_notice(uuid, uuid, text)','1b8b1007c344dc8924193cda25d5147f'),
 ('workset_deletion_private.assert_final_erasure_ready(uuid)','8cb3156e43a8fba98b73fad6c3707d98'),
 ('public.workset_authorize_final_erasure(uuid, uuid)','0683ca0221775d6827c766d094f07fb1'),
 ('workset_deletion_private.guard_canonical_hard_delete()','07b70a2dcdaaa881a9c23aaec953acc3'),
 ('public.workset_erasure_inventory(uuid, uuid)','5f25b9ffee7a26fcc45f4898d389c3ab'),
 ('public.workset_verify_erasure_references(uuid, uuid)','68522d1b6a6cbb5f61a91277f7f32f60'),
 ('public.workset_register_device_erasure_receipt(text, uuid)','de5642631cf1f57d590f1410ab436995'),
 ('public.workset_check_device_erasure_receipt(text)','11de1e8f6cfc98d349f0e072db248daf'),
 ('public.workset_prune_device_erasure_receipts()','7560fad4ed733abde7cc0f69ce63d43a')
 ) v(signature,expected_hash)
 loop
 fn:=to_regprocedure(f.signature);
 if fn is null or md5(replace(pg_get_functiondef(fn),chr(13),''))<>f.expected_hash then raise exception 'Definition mismatch: %',f.signature;end if;
 foreach role_name in array array['anon','authenticated','service_role'] loop
 if has_function_privilege(role_name,fn,'EXECUTE') then raise exception 'Unexpected execute: % / %',role_name,f.signature;end if;
 end loop;
 end loop;
 if exists(select 1 from pg_trigger t where t.tgrelid='auth.users'::regclass and not t.tgisinternal and (t.tgtype & 8)=8) then raise exception 'Auth trigger must remain detached';end if;
 if exists(select 1 from workset_deletion_private.requests) then raise exception 'Lifecycle changed';end if;
end
$postflight$;
commit;
