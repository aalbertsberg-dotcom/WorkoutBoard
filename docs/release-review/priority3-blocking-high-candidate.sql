-- P3.3 HIGH candidate; REVIEW ONLY. Execute only in an explicit transaction.
-- Baseline reproduced: disposable PG17 run 52519009885 / db6e58a.
-- No account deletion, backfill, group ejection, or production data writes.
-- Shared groups retain shared post metadata and history; member-level reads are filtered.
-- Existing own live participation/result rows remain readable for exit/history.
-- New live joins are host-scoped; new group code joins are owner-scoped.
-- Preserve 12 legacy public RPC signatures and one private block helper's ACLs.
do $preflight$
declare expected record;
begin
 for expected in select * from (values
 ('public.create_program_group(text,text,text)','697470bbaa39623fe1ae93dad06240cc'),
 ('public.join_program_group(text,text)','42868dc0175ba468440096093470f267'),
 ('public.send_workset_message(uuid,text)','577a9d0f71b92a4c5f0c02f10c63e29c'),
 ('public.start_workset_direct_chat(uuid)','c95089703e50a87fe614eaa3e546e3e6'),
 ('public.start_workset_group_chat(text,uuid[])','fa3c6fe9bc5357b949fb7515e1cf03c6'),
 ('public.start_workset_program_chat(uuid)','4e20cd9bf2bf1e927eb4507ad99e851a'),
 ('public.request_workset_friend_by_email(text)','6f3ab47d4ed4517b07230d4b09d62f75'),
 ('public.invite_workset_user_by_email(uuid,text)','454aa21fd988cbaffdf458559818f8d1'),
 ('public.invite_workset_friend_to_session(uuid,uuid)','da91ee3e65509a19954527ab34403795'),
 ('public.invite_workset_friend_to_group(uuid,uuid)','f5b50079300506b8974d3c281d1ecea1'),
 ('public.respond_to_together_invite(uuid,text)','d0f471c5799bc00f05c3322188c1459d'),
 ('public.respond_workset_program_group_invite(uuid,text)','64d39ad484699d686f888b4b4760d2d9'),
 ('workset_block_private.set_block(uuid,boolean,uuid,text)','f02ce3c7b0c463282ae5d35524ad768c')
 ) as v(signature,body_hash) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(expected.signature)
   and md5(prosrc)=expected.body_hash and prosecdef and pg_get_userbyid(proowner)='postgres'
   and proacl::text='{postgres=X/postgres,authenticated=X/postgres}'
   and proconfig=array['search_path=""']) then
   raise exception 'P3.3 function or permission drift: %',expected.signature;
  end if;
 end loop;
 for expected in select * from (values
 ('workset_deletion_gate.current_account_active()','858acc478c71c8b30bdb34b9df45820c'),
 ('workset_deletion_gate.current_email_verified()','082551968d1689c5a0eae54866daad82'),
 ('workset_block_private.pair_blocked(uuid,uuid)','99f86d757cc5997a7ea4f4d68b9d8653'),
 ('workset_block_private.blocked_peer(uuid)','f0db20e4428f034898da11d59b1c1ec2'),
 ('workset_block_private.lock_pair(uuid,uuid)','3e1949ab5c219b62010f97d0bd012c0f'),
 ('workset_block_private.guard_contact()','aa32298216171dd4f04d1a1f8878da03'),
 ('workset_block_private.guard_chat_member()','0e2ddecf08d1b1cbf342dd8aa476c537'),
 ('workset_block_private.guard_message()','6f88da1051802361b221616f9aaf34c1'),
 ('workset_block_private.direct_chat_visible(uuid)','85441435fe08cee645000f6290f9004e'),
 ('workset_block_private.guard_direct_chat()','21d6bc66b4bcf791b387e2e7101dd685'),
 ('workset_block_private.guard_retired_chat_contact()','625a66f05dbb48b22d4ddffe8f1e9760'),
 ('workset_block_private.suppress_notification()','286e58ac99c4b980f5e8818038b85ace')
 ) as v(signature,body_hash) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(expected.signature) and md5(prosrc)=expected.body_hash)
  then raise exception 'P3.3 dependent function drift: %',expected.signature;end if;
 end loop;
 for expected in select * from (values
 ('program_group_members','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','ee51481fd22f81319a104762f7f05e37','7db78ab10e15dbabc29010341e5e33a4'),
 ('program_group_posts','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','75d5b93e3f8b542e5f0a694595aa8d17','2310d397d212b17a5ba52d01f972e456'),
 ('program_group_results','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','463aac9bee4bd54239f35fb60f2bf4c2','d41d8cd98f00b204e9800998ecf8427e'),
 ('program_groups','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','9d2d8f103b4058534f2dbf2bf33dbf49','b52f0524adffce4276ccfb726c1bbd08'),
 ('session_participants','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','e1ba8a43f250787ad6f071a7934ebf23','d41d8cd98f00b204e9800998ecf8427e'),
 ('session_results','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','59b0ee28d03961adccd9a00ee1dbc819','d41d8cd98f00b204e9800998ecf8427e'),
 ('shared_sessions','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','c3e032825b4c952ee151ea4a4ca4bd1c','d41d8cd98f00b204e9800998ecf8427e'),
 ('workset_user_blocks','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','0fe15761d81d367e9d3fb48bad2afebd','d41d8cd98f00b204e9800998ecf8427e')
 ) as v(table_name,acl,policy_hash,trigger_hash) loop
  if not exists(select 1 from pg_class c where c.oid=to_regclass('public.'||expected.table_name)
   and c.relrowsecurity and not c.relforcerowsecurity and c.relacl::text=expected.acl and pg_get_userbyid(c.relowner)='postgres'
   and md5(coalesce((select string_agg(to_jsonb(p)::text,E'\n' order by policyname) from pg_policies p where p.schemaname='public' and p.tablename=c.relname),''))=expected.policy_hash
   and md5(coalesce((select string_agg(pg_get_triggerdef(t.oid)||':'||t.tgenabled::text,E'\n' order by t.tgname) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal),''))=expected.trigger_hash)
  then raise exception 'P3.3 table/policy/trigger drift: %',expected.table_name;end if;
 end loop;
 if to_regprocedure('workset_block_private.guard_live_participant()') is not null then
  raise exception 'P3.3 candidate already exists';
 end if;
end $preflight$;

-- Restrictive SELECT only. Existing permissive membership/owner checks remain.
create policy blocked_live_session_visibility on public.shared_sessions
 as restrictive for select to authenticated
 using (not workset_block_private.blocked_peer(host_user_id));

create policy blocked_live_participant_visibility on public.session_participants
 as restrictive for select to authenticated
 using (not workset_block_private.blocked_peer(user_id)
  and (user_id=auth.uid() or exists(select 1 from public.shared_sessions s where s.id=session_id)));

create policy blocked_live_result_visibility on public.session_results
 as restrictive for select to authenticated
 using (not workset_block_private.blocked_peer(user_id)
  and (user_id=auth.uid() or exists(select 1 from public.shared_sessions s where s.id=session_id)));

create policy blocked_program_member_visibility on public.program_group_members
 as restrictive for select to authenticated
 using (not workset_block_private.blocked_peer(user_id));

create policy blocked_program_result_visibility on public.program_group_results
 as restrictive for select to authenticated
 using (not workset_block_private.blocked_peer(user_id));

-- Enforce new live participation even inside existing definer RPCs; serialize
-- host/member block vs join with the existing canonical pair lock.
-- No trigger on DELETE, no session/workout deletion, no change to own results.
create function workset_block_private.guard_live_participant()
returns trigger language plpgsql security definer set search_path='' as $guard$
declare host uuid;
begin
 select s.host_user_id into host from public.shared_sessions s where s.id=new.session_id for share;
 if host is null then raise exception 'Session unavailable' using errcode='42501';end if;
 if host<>new.user_id then
  perform workset_block_private.lock_pair(host,new.user_id);
  if workset_block_private.pair_blocked(host,new.user_id) then
   raise exception 'Session unavailable' using errcode='42501';end if;
 end if;
 return new;
end
$guard$;
revoke all on function workset_block_private.guard_live_participant() from public,anon,authenticated,service_role;
create trigger workset_block_live_participant_guard
 before insert or update of session_id,user_id on public.session_participants
 for each row execute function workset_block_private.guard_live_participant();

-- Exact installed bodies, with narrowly scoped account checks and the
-- confirmed blocked-owner join-by-code guard. Existing signatures preserved.
CREATE OR REPLACE FUNCTION public.create_program_group(group_name text, group_program text, member_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare group_id uuid;
begin
  if auth.uid() is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
  if length(trim(coalesce(group_name,''))) not between 2 and 80 or
     length(trim(coalesce(group_program,''))) not between 2 and 160 then
    raise exception 'Enter a group name and a program';
  end if;
  insert into public.program_groups(owner_user_id,name,program_name)
  values(auth.uid(),trim(group_name),trim(group_program)) returning id into group_id;
  insert into public.program_group_members(group_id,user_id,display_name)
  values(group_id,auth.uid(),left(coalesce(nullif(trim(member_name),''),'Member'),80));
  return group_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.join_program_group(group_code text, member_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target uuid; group_owner uuid;
begin
  if auth.uid() is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
  select id,owner_user_id into target,group_owner from public.program_groups
  where join_code=upper(trim(coalesce(group_code,''))) for share;
  if target is null then raise exception 'No group found for that code'; end if;
  if group_owner is distinct from auth.uid() then
   perform workset_block_private.lock_pair(auth.uid(),group_owner);
   if workset_block_private.pair_blocked(auth.uid(),group_owner) then
    raise exception 'Group unavailable' using errcode='42501'; end if;
  end if;
  insert into public.program_group_members(group_id,user_id,display_name,share_workouts)
  values(target,auth.uid(),left(coalesce(nullif(trim(member_name),''),'Member'),80),true)
  on conflict(group_id,user_id) do nothing;
  return target;
end;
$function$;

CREATE OR REPLACE FUNCTION public.send_workset_message(target_chat uuid, message_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();message_id uuid;content text:=btrim(coalesce(message_body,''));
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if not exists(select 1 from public.workset_chat_members where chat_id=target_chat and user_id=caller)
 then raise exception 'Not a conversation member'; end if;
 if length(content)<1 or length(content)>2000 then raise exception 'Messages must be 1-2000 characters'; end if;
 if exists(select 1 from public.workset_chat_messages
  where chat_id=target_chat and sender_user_id=caller and created_at>now()-interval '500 milliseconds')
 then raise exception 'Please slow down'; end if;
 insert into public.workset_chat_messages(chat_id,sender_user_id,body)
 values(target_chat,caller,content) returning id into message_id;
 update public.workset_chats set updated_at=now() where id=target_chat;
 return message_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_workset_direct_chat(friend_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); pair_key text; chat uuid;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if caller=friend_user_id or friend_user_id is null then raise exception 'Choose a friend'; end if;
 if not exists(select 1 from public.workset_friendships f where f.status='accepted'
  and ((f.requester_user_id=caller and f.addressee_user_id=friend_user_id)
   or(f.addressee_user_id=caller and f.requester_user_id=friend_user_id)))
 then raise exception 'You can message accepted friends'; end if;
 pair_key:=least(caller::text,friend_user_id::text)||':'||greatest(caller::text,friend_user_id::text);
 insert into public.workset_chats(kind,title,created_by,direct_pair)
 values('direct','',caller,pair_key)
 on conflict(direct_pair) do update set direct_pair=excluded.direct_pair returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id) values(chat,caller),(chat,friend_user_id)
 on conflict do nothing;
 return chat;
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_workset_group_chat(group_title text, friend_ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();chat uuid; friend uuid; count_members integer;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if length(btrim(coalesce(group_title,''))) not between 2 and 80 then raise exception 'Name the conversation'; end if;
 select count(distinct x) into count_members from unnest(friend_ids) x where x is not null and x<>caller;
 if count_members<2 or count_members>20 then raise exception 'Choose 2 to 20 friends'; end if;
 for friend in select distinct x from unnest(friend_ids) x where x is not null and x<>caller loop
   if not exists(select 1 from public.workset_friendships f where f.status='accepted'
     and ((f.requester_user_id=caller and f.addressee_user_id=friend)
      or(f.addressee_user_id=caller and f.requester_user_id=friend)))
   then raise exception 'All recipients must be accepted friends'; end if;
 end loop;
 insert into public.workset_chats(kind,title,created_by) values('group',btrim(group_title),caller)
 returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id) values(chat,caller);
 insert into public.workset_chat_members(chat_id,user_id)
 select chat,x from (select distinct u as x from unnest(friend_ids) u where u<>caller) q;
 return chat;
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_workset_program_chat(target_group uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();chat uuid;group_name text;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if not exists(select 1 from public.program_group_members where group_id=target_group and user_id=caller)
 then raise exception 'Join this group before messaging'; end if;
 select name into group_name from public.program_groups where id=target_group;
 insert into public.workset_chats(kind,title,created_by,program_group_id)
 values('program',coalesce(group_name,'Program group'),caller,target_group)
 on conflict(program_group_id) do update set title=excluded.title returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id)
 select chat,m.user_id from public.program_group_members m where m.group_id=target_group
 on conflict do nothing;
 return chat;
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_workset_friend_by_email(target_email text)
 RETURNS TABLE(friendship_id uuid, friendship_status text, friend_user_id uuid, friend_display_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  target_user uuid;
  target_name text;
  caller_name text;
  existing public.workset_friendships%rowtype;
  created_id uuid;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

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
$function$;

CREATE OR REPLACE FUNCTION public.invite_workset_user_by_email(target_session uuid, target_email text)
 RETURNS TABLE(invite_id uuid, recipient_display_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  recipient uuid;
  recipient_name text;
  sender_name text;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

  if not exists (
    select 1 from public.shared_sessions s
    where s.id = target_session
      and s.host_user_id = caller
      and s.status = 'open'
  ) then
    raise exception 'Only the host can invite users to an open session';
  end if;

  select u.id, coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into recipient, recipient_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(target_email))
  limit 1;

  if recipient is null then raise exception 'No Workset account found for that email'; end if;
  if recipient = caller then raise exception 'You are already the host'; end if;

  select coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into sender_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = caller;

  insert into public.together_invites (
    session_id,sender_user_id,recipient_user_id,sender_display_name,status,created_at,responded_at
  )
  values (
    target_session,caller,recipient,coalesce(sender_name,'Workset user'),'pending',now(),null
  )
  on conflict (session_id,recipient_user_id)
  do update set
    sender_user_id=excluded.sender_user_id,
    sender_display_name=excluded.sender_display_name,
    status='pending',
    created_at=now(),
    responded_at=null
  returning id into invite_id;

  return query select invite_id, recipient_name;
end;
$function$;

CREATE OR REPLACE FUNCTION public.invite_workset_friend_to_session(target_session uuid, friend_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  sender_name text;
  invite_id uuid;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

  if not exists (
    select 1 from public.shared_sessions s
    where s.id=target_session
      and s.host_user_id=caller
      and s.status='open'
  ) then
    raise exception 'Only the host can invite friends to an open session';
  end if;

  if not exists (
    select 1 from public.workset_friendships f
    where f.status='accepted'
      and (
        (f.requester_user_id=caller and f.addressee_user_id=friend_user_id)
        or
        (f.requester_user_id=friend_user_id and f.addressee_user_id=caller)
      )
  ) then
    raise exception 'That user is not in your Workset friends';
  end if;

  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1))
    into sender_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where u.id=caller;

  insert into public.together_invites(
    session_id,sender_user_id,recipient_user_id,sender_display_name,status,created_at,responded_at
  )
  values(
    target_session,caller,friend_user_id,coalesce(sender_name,'Workset user'),'pending',now(),null
  )
  on conflict(session_id,recipient_user_id)
  do update set
    sender_user_id=excluded.sender_user_id,
    sender_display_name=excluded.sender_display_name,
    status='pending',
    created_at=now(),
    responded_at=null
  returning id into invite_id;

  return invite_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.invite_workset_friend_to_group(target_group uuid, friend_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); invite_id uuid;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if not exists(select 1 from public.program_groups g where g.id=target_group and g.owner_user_id=caller)
 then raise exception 'Only the group owner can invite friends'; end if;
 if friend_user_id=caller then raise exception 'You are already in this group'; end if;
 if not exists(select 1 from public.workset_friendships f
  where f.status='accepted' and
  ((f.requester_user_id=caller and f.addressee_user_id=friend_user_id) or
   (f.addressee_user_id=caller and f.requester_user_id=friend_user_id)))
 then raise exception 'Invite an accepted WorkSet friend'; end if;
 if exists(select 1 from public.program_group_members m where m.group_id=target_group and m.user_id=friend_user_id)
 then raise exception 'Already a group member'; end if;
 insert into public.program_group_invites(group_id,inviter_user_id,recipient_user_id)
 values(target_group,caller,friend_user_id)
 on conflict(group_id,recipient_user_id) do update set
 inviter_user_id=excluded.inviter_user_id,status='pending',responded_at=null,created_at=now()
 returning id into invite_id;
 return invite_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.respond_to_together_invite(target_invite uuid, response text)
 RETURNS TABLE(session_id uuid, join_code text, invite_status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  inv public.together_invites%rowtype;
  code text;
  member_name text;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
  if response not in ('accepted','declined') then raise exception 'Invalid invite response'; end if;

  select * into inv
  from public.together_invites
  where id=target_invite and recipient_user_id=caller;

  if inv.id is null then raise exception 'Invite not found'; end if;

  if response='accepted' then
    select s.join_code into code
    from public.shared_sessions s
    where s.id=inv.session_id and s.status='open';

    if code is null then raise exception 'This session is no longer open'; end if;

    select coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
      into member_name
    from auth.users u
    left join public.profiles p on p.id=u.id
    where u.id=caller;

    insert into public.session_participants(session_id,user_id,display_name)
    values(inv.session_id,caller,coalesce(member_name,'Workset user'))
    on conflict on constraint session_participants_pkey
    do update set display_name=excluded.display_name;
  end if;

  update public.together_invites
  set status=response, responded_at=now()
  where id=inv.id;

  if code is null then
    select s.join_code into code from public.shared_sessions s where s.id=inv.session_id;
  end if;

  return query select inv.session_id, code, response;
end;
$function$;

CREATE OR REPLACE FUNCTION public.respond_workset_program_group_invite(target_invite uuid, response text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();inv public.program_group_invites%rowtype; nm text;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if response not in ('accepted','declined') then raise exception 'Invalid response'; end if;
 select * into inv from public.program_group_invites
 where id=target_invite and recipient_user_id=caller and status='pending' for update;
 if not found then raise exception 'Invitation no longer pending'; end if;
 if response='accepted' then
  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1),'Member')
   into nm from auth.users u left join public.profiles p on p.id=u.id where u.id=caller;
  insert into public.program_group_members(group_id,user_id,display_name,share_workouts)
  values(inv.group_id,caller,left(coalesce(nm,'Member'),80),true)
  on conflict(group_id,user_id) do nothing;
 end if;
 update public.program_group_invites set status=response,responded_at=now() where id=inv.id;
 return inv.group_id;
end;
$function$;

CREATE OR REPLACE FUNCTION workset_block_private.set_block(p_peer uuid, p_block boolean, p_expected_user uuid, p_label text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid();
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or p_peer is null or p_peer=caller or p_block is null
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
$function$;

-- Verify the changed functions match the reviewed bodies and existing ACL.
do $postflight$
declare expected record;
begin
 for expected in select * from (values
 ('public.create_program_group(text,text,text)',$expected$
declare group_id uuid;
begin
  if auth.uid() is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
  if length(trim(coalesce(group_name,''))) not between 2 and 80 or
     length(trim(coalesce(group_program,''))) not between 2 and 160 then
    raise exception 'Enter a group name and a program';
  end if;
  insert into public.program_groups(owner_user_id,name,program_name)
  values(auth.uid(),trim(group_name),trim(group_program)) returning id into group_id;
  insert into public.program_group_members(group_id,user_id,display_name)
  values(group_id,auth.uid(),left(coalesce(nullif(trim(member_name),''),'Member'),80));
  return group_id;
end;
$expected$),
 ('public.join_program_group(text,text)',$expected$
declare target uuid; group_owner uuid;
begin
  if auth.uid() is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
  select id,owner_user_id into target,group_owner from public.program_groups
  where join_code=upper(trim(coalesce(group_code,''))) for share;
  if target is null then raise exception 'No group found for that code'; end if;
  if group_owner is distinct from auth.uid() then
   perform workset_block_private.lock_pair(auth.uid(),group_owner);
   if workset_block_private.pair_blocked(auth.uid(),group_owner) then
    raise exception 'Group unavailable' using errcode='42501'; end if;
  end if;
  insert into public.program_group_members(group_id,user_id,display_name,share_workouts)
  values(target,auth.uid(),left(coalesce(nullif(trim(member_name),''),'Member'),80),true)
  on conflict(group_id,user_id) do nothing;
  return target;
end;
$expected$),
 ('public.send_workset_message(uuid,text)',$expected$
declare caller uuid:=auth.uid();message_id uuid;content text:=btrim(coalesce(message_body,''));
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if not exists(select 1 from public.workset_chat_members where chat_id=target_chat and user_id=caller)
 then raise exception 'Not a conversation member'; end if;
 if length(content)<1 or length(content)>2000 then raise exception 'Messages must be 1-2000 characters'; end if;
 if exists(select 1 from public.workset_chat_messages
  where chat_id=target_chat and sender_user_id=caller and created_at>now()-interval '500 milliseconds')
 then raise exception 'Please slow down'; end if;
 insert into public.workset_chat_messages(chat_id,sender_user_id,body)
 values(target_chat,caller,content) returning id into message_id;
 update public.workset_chats set updated_at=now() where id=target_chat;
 return message_id;
end;
$expected$),
 ('public.start_workset_direct_chat(uuid)',$expected$
declare caller uuid:=auth.uid(); pair_key text; chat uuid;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if caller=friend_user_id or friend_user_id is null then raise exception 'Choose a friend'; end if;
 if not exists(select 1 from public.workset_friendships f where f.status='accepted'
  and ((f.requester_user_id=caller and f.addressee_user_id=friend_user_id)
   or(f.addressee_user_id=caller and f.requester_user_id=friend_user_id)))
 then raise exception 'You can message accepted friends'; end if;
 pair_key:=least(caller::text,friend_user_id::text)||':'||greatest(caller::text,friend_user_id::text);
 insert into public.workset_chats(kind,title,created_by,direct_pair)
 values('direct','',caller,pair_key)
 on conflict(direct_pair) do update set direct_pair=excluded.direct_pair returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id) values(chat,caller),(chat,friend_user_id)
 on conflict do nothing;
 return chat;
end;
$expected$),
 ('public.start_workset_group_chat(text,uuid[])',$expected$
declare caller uuid:=auth.uid();chat uuid; friend uuid; count_members integer;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if length(btrim(coalesce(group_title,''))) not between 2 and 80 then raise exception 'Name the conversation'; end if;
 select count(distinct x) into count_members from unnest(friend_ids) x where x is not null and x<>caller;
 if count_members<2 or count_members>20 then raise exception 'Choose 2 to 20 friends'; end if;
 for friend in select distinct x from unnest(friend_ids) x where x is not null and x<>caller loop
   if not exists(select 1 from public.workset_friendships f where f.status='accepted'
     and ((f.requester_user_id=caller and f.addressee_user_id=friend)
      or(f.addressee_user_id=caller and f.requester_user_id=friend)))
   then raise exception 'All recipients must be accepted friends'; end if;
 end loop;
 insert into public.workset_chats(kind,title,created_by) values('group',btrim(group_title),caller)
 returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id) values(chat,caller);
 insert into public.workset_chat_members(chat_id,user_id)
 select chat,x from (select distinct u as x from unnest(friend_ids) u where u<>caller) q;
 return chat;
end;
$expected$),
 ('public.start_workset_program_chat(uuid)',$expected$
declare caller uuid:=auth.uid();chat uuid;group_name text;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if not exists(select 1 from public.program_group_members where group_id=target_group and user_id=caller)
 then raise exception 'Join this group before messaging'; end if;
 select name into group_name from public.program_groups where id=target_group;
 insert into public.workset_chats(kind,title,created_by,program_group_id)
 values('program',coalesce(group_name,'Program group'),caller,target_group)
 on conflict(program_group_id) do update set title=excluded.title returning id into chat;
 insert into public.workset_chat_members(chat_id,user_id)
 select chat,m.user_id from public.program_group_members m where m.group_id=target_group
 on conflict do nothing;
 return chat;
end;
$expected$),
 ('public.request_workset_friend_by_email(text)',$expected$
declare
  caller uuid := auth.uid();
  target_user uuid;
  target_name text;
  caller_name text;
  existing public.workset_friendships%rowtype;
  created_id uuid;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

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
$expected$),
 ('public.invite_workset_user_by_email(uuid,text)',$expected$
declare
  caller uuid := auth.uid();
  recipient uuid;
  recipient_name text;
  sender_name text;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

  if not exists (
    select 1 from public.shared_sessions s
    where s.id = target_session
      and s.host_user_id = caller
      and s.status = 'open'
  ) then
    raise exception 'Only the host can invite users to an open session';
  end if;

  select u.id, coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into recipient, recipient_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(target_email))
  limit 1;

  if recipient is null then raise exception 'No Workset account found for that email'; end if;
  if recipient = caller then raise exception 'You are already the host'; end if;

  select coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
    into sender_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = caller;

  insert into public.together_invites (
    session_id,sender_user_id,recipient_user_id,sender_display_name,status,created_at,responded_at
  )
  values (
    target_session,caller,recipient,coalesce(sender_name,'Workset user'),'pending',now(),null
  )
  on conflict (session_id,recipient_user_id)
  do update set
    sender_user_id=excluded.sender_user_id,
    sender_display_name=excluded.sender_display_name,
    status='pending',
    created_at=now(),
    responded_at=null
  returning id into invite_id;

  return query select invite_id, recipient_name;
end;
$expected$),
 ('public.invite_workset_friend_to_session(uuid,uuid)',$expected$
declare
  caller uuid := auth.uid();
  sender_name text;
  invite_id uuid;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;

  if not exists (
    select 1 from public.shared_sessions s
    where s.id=target_session
      and s.host_user_id=caller
      and s.status='open'
  ) then
    raise exception 'Only the host can invite friends to an open session';
  end if;

  if not exists (
    select 1 from public.workset_friendships f
    where f.status='accepted'
      and (
        (f.requester_user_id=caller and f.addressee_user_id=friend_user_id)
        or
        (f.requester_user_id=friend_user_id and f.addressee_user_id=caller)
      )
  ) then
    raise exception 'That user is not in your Workset friends';
  end if;

  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1))
    into sender_name
  from auth.users u
  left join public.profiles p on p.id=u.id
  where u.id=caller;

  insert into public.together_invites(
    session_id,sender_user_id,recipient_user_id,sender_display_name,status,created_at,responded_at
  )
  values(
    target_session,caller,friend_user_id,coalesce(sender_name,'Workset user'),'pending',now(),null
  )
  on conflict(session_id,recipient_user_id)
  do update set
    sender_user_id=excluded.sender_user_id,
    sender_display_name=excluded.sender_display_name,
    status='pending',
    created_at=now(),
    responded_at=null
  returning id into invite_id;

  return invite_id;
end;
$expected$),
 ('public.invite_workset_friend_to_group(uuid,uuid)',$expected$
declare caller uuid:=auth.uid(); invite_id uuid;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if not exists(select 1 from public.program_groups g where g.id=target_group and g.owner_user_id=caller)
 then raise exception 'Only the group owner can invite friends'; end if;
 if friend_user_id=caller then raise exception 'You are already in this group'; end if;
 if not exists(select 1 from public.workset_friendships f
  where f.status='accepted' and
  ((f.requester_user_id=caller and f.addressee_user_id=friend_user_id) or
   (f.addressee_user_id=caller and f.requester_user_id=friend_user_id)))
 then raise exception 'Invite an accepted WorkSet friend'; end if;
 if exists(select 1 from public.program_group_members m where m.group_id=target_group and m.user_id=friend_user_id)
 then raise exception 'Already a group member'; end if;
 insert into public.program_group_invites(group_id,inviter_user_id,recipient_user_id)
 values(target_group,caller,friend_user_id)
 on conflict(group_id,recipient_user_id) do update set
 inviter_user_id=excluded.inviter_user_id,status='pending',responded_at=null,created_at=now()
 returning id into invite_id;
 return invite_id;
end;
$expected$),
 ('public.respond_to_together_invite(uuid,text)',$expected$
declare
  caller uuid := auth.uid();
  inv public.together_invites%rowtype;
  code text;
  member_name text;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
  if response not in ('accepted','declined') then raise exception 'Invalid invite response'; end if;

  select * into inv
  from public.together_invites
  where id=target_invite and recipient_user_id=caller;

  if inv.id is null then raise exception 'Invite not found'; end if;

  if response='accepted' then
    select s.join_code into code
    from public.shared_sessions s
    where s.id=inv.session_id and s.status='open';

    if code is null then raise exception 'This session is no longer open'; end if;

    select coalesce(nullif(p.display_name,''), split_part(u.email,'@',1))
      into member_name
    from auth.users u
    left join public.profiles p on p.id=u.id
    where u.id=caller;

    insert into public.session_participants(session_id,user_id,display_name)
    values(inv.session_id,caller,coalesce(member_name,'Workset user'))
    on conflict on constraint session_participants_pkey
    do update set display_name=excluded.display_name;
  end if;

  update public.together_invites
  set status=response, responded_at=now()
  where id=inv.id;

  if code is null then
    select s.join_code into code from public.shared_sessions s where s.id=inv.session_id;
  end if;

  return query select inv.session_id, code, response;
end;
$expected$),
 ('public.respond_workset_program_group_invite(uuid,text)',$expected$
declare caller uuid:=auth.uid();inv public.program_group_invites%rowtype; nm text;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
 if response not in ('accepted','declined') then raise exception 'Invalid response'; end if;
 select * into inv from public.program_group_invites
 where id=target_invite and recipient_user_id=caller and status='pending' for update;
 if not found then raise exception 'Invitation no longer pending'; end if;
 if response='accepted' then
  select coalesce(nullif(p.display_name,''),split_part(u.email,'@',1),'Member')
   into nm from auth.users u left join public.profiles p on p.id=u.id where u.id=caller;
  insert into public.program_group_members(group_id,user_id,display_name,share_workouts)
  values(inv.group_id,caller,left(coalesce(nm,'Member'),80),true)
  on conflict(group_id,user_id) do nothing;
 end if;
 update public.program_group_invites set status=response,responded_at=now() where id=inv.id;
 return inv.group_id;
end;
$expected$),
 ('workset_block_private.set_block(uuid,boolean,uuid,text)',$expected$
declare caller uuid:=auth.uid();
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or p_peer is null or p_peer=caller or p_block is null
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
$expected$)
 ) as v(signature,body) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(expected.signature)
    and prosrc=expected.body and prosecdef and pg_get_userbyid(proowner)='postgres'
    and proacl::text='{postgres=X/postgres,authenticated=X/postgres}' and proconfig=array['search_path=""'])
  then raise exception 'P3.3 postflight function/ACL mismatch: %',expected.signature;end if;
 end loop;
 if (select count(*) from pg_policies where schemaname='public' and permissive='RESTRICTIVE' and cmd='SELECT' and roles=array['authenticated'::name]
  and policyname in ('blocked_live_session_visibility','blocked_live_participant_visibility','blocked_live_result_visibility','blocked_program_member_visibility','blocked_program_result_visibility'))<>5
 then raise exception 'P3.3 missing restrictive policies';end if;
 if not exists(select 1 from pg_trigger where tgrelid='public.session_participants'::regclass and tgname='workset_block_live_participant_guard' and tgenabled='O')
 or exists(select 1 from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,'workset_block_private.guard_live_participant()','EXECUTE'))
 then raise exception 'P3.3 trigger permissions mismatch';end if;
end $postflight$;
