-- P3.3 Medium: REVIEW ONLY. Explicit transaction; abort on drift.
-- Baseline after approved High migration 20261229134606.
-- No backfill, new grants, public RPCs, account deletion, or workout deletion.
-- Block/unblock retires pair-scoped pending live/program invites using existing
-- declined status and existing resolution trigger; no accepted history changes.
do $preflight$
declare e record;
begin
 for e in select * from (values
 ('app_private.workset_resolve_notification()','f1ded0273211a00f134320ffdadffa6d','{postgres=X/postgres}','search_path=""',true),
 ('public.is_shared_session_member(uuid)','66584080d2d436cbfeb24105f932f82a','{postgres=X/postgres,authenticated=X/postgres}','search_path=public',true),
 ('public.is_workout_admin()','a4edbef05d8113cdc3467a837ab6179c','{postgres=X/postgres,authenticated=X/postgres}','search_path=pg_catalog, pg_temp',true),
 ('public.respond_to_together_invite(uuid, text)','0aaaad43e295ffb7f57068f304925ccc','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('public.respond_workset_program_group_invite(uuid, text)','28486a3103d055386be65b9f3277e9a1','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('public.shared_session_one_rep_maxes(uuid)','b5d0c14ea54afacedccc4f5bd3eb4f70','{postgres=X/postgres,authenticated=X/postgres}','search_path=public',true),
 ('workset_block_private.blocked_peer(uuid)','f0db20e4428f034898da11d59b1c1ec2','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_block_private.guard_contact()','aa32298216171dd4f04d1a1f8878da03','{postgres=X/postgres}','search_path=""',true),
 ('workset_block_private.guard_live_participant()','11f3eed6fbb68af0b4a8c89a90c95d37','{postgres=X/postgres}','search_path=""',true),
 ('workset_block_private.lock_pair(uuid, uuid)','3e1949ab5c219b62010f97d0bd012c0f','{postgres=X/postgres}','search_path=""',false),
 ('workset_block_private.pair_blocked(uuid, uuid)','99f86d757cc5997a7ea4f4d68b9d8653','{postgres=X/postgres}','search_path=""',true),
 ('workset_block_private.set_block(uuid, boolean, uuid, text)','9a023cd75225194c66a1a069c3ee4166','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_block_private.suppress_notification()','286e58ac99c4b980f5e8818038b85ace','{postgres=X/postgres}','search_path=""',true),
 ('workset_deletion_gate.current_account_active()','858acc478c71c8b30bdb34b9df45820c','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_deletion_gate.current_email_verified()','082551968d1689c5a0eae54866daad82','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true)
 ) v(signature,body_hash,acl,config,definer) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(e.signature)
   and md5(prosrc)=e.body_hash and proacl::text=e.acl
   and proconfig=array[e.config] and prosecdef=e.definer and pg_get_userbyid(proowner)='postgres')
  then raise exception 'P3.3 Medium function drift: %',e.signature;end if;
 end loop;
 for e in select * from (values
 ('one_rep_maxes','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','7879fbb14279314956b3f6ebc9dac2cb','df78e5f107ff44217a8b53abe4114489'),
 ('program_group_invites','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','3141107db08ae31f784f57776d06f7b5','5fce75f8ec20ea28f9bbf5f1a857eb40'),
 ('program_group_member_status','{postgres=arwdDxtm/postgres,authenticated=ard/postgres}','3cd9c22557319531f9a9786488baea53','d41d8cd98f00b204e9800998ecf8427e'),
 ('session_participants','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','6028e4b51ad3a7667a53d573f1b0a464','cb7d4fcde9b72b2d8d0d10f2c5850dab'),
 ('shared_sessions','{postgres=arwdDxtm/postgres,authenticated=arwd/postgres}','e8945a6905a8e7e4eff9f5e583b263bb','d41d8cd98f00b204e9800998ecf8427e'),
 ('together_invites','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','93a4eb9cc7fca9bbec122b522d703202','2982ea9c69e3c0f8a079f1d48ee3d2cd'),
 ('workset_notifications','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','28cc94c36f7b5ba21eeef4831a3bb61c','c7b08e9fe3ad6b7bcd09469b882391b6'),
 ('workset_user_blocks','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','0fe15761d81d367e9d3fb48bad2afebd','d41d8cd98f00b204e9800998ecf8427e')
 ) v(table_name,acl,policy_hash,trigger_hash) loop
  if not exists(select 1 from pg_class c where c.oid=to_regclass('public.'||e.table_name)
   and c.relrowsecurity and not c.relforcerowsecurity and c.relacl::text=e.acl
   and pg_get_userbyid(c.relowner)='postgres'
   and md5(coalesce((select string_agg(to_jsonb(p)::text,E'\n' order by policyname) from pg_policies p where p.schemaname='public' and p.tablename=c.relname),''))=e.policy_hash
   and md5(coalesce((select string_agg(pg_get_triggerdef(t.oid)||':'||t.tgenabled::text,E'\n' order by t.tgname) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal),''))=e.trigger_hash)
  then raise exception 'P3.3 Medium table drift: %',e.table_name;end if;
 end loop;
end $preflight$;

create policy blocked_program_member_status_visibility on public.program_group_member_status
 as restrictive for select to authenticated
 using (not workset_block_private.blocked_peer(user_id));

CREATE OR REPLACE FUNCTION public.shared_session_one_rep_maxes(target_session uuid)
 RETURNS TABLE(user_id uuid, display_name text, squat numeric, bench numeric, deadlift numeric, press numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not workset_deletion_gate.current_account_active()
     or not workset_deletion_gate.current_email_verified() then
    raise exception 'Verified active account required' using errcode='42501';
  end if;
  if not (public.is_shared_session_member(target_session) or public.is_workout_admin()) then
    raise exception 'Shared session membership required' using errcode='42501';
  end if;
  if not exists(select 1 from public.shared_sessions s where s.id=target_session
    and not workset_block_private.pair_blocked(auth.uid(),s.host_user_id)) then
    raise exception 'Session unavailable' using errcode='42501';
  end if;

  return query
  select
    sp.user_id,
    sp.display_name,
    orm.squat,
    orm.bench,
    orm.deadlift,
    orm.press
  from public.session_participants sp
  left join public.one_rep_maxes orm on orm.user_id=sp.user_id
  where sp.session_id=target_session
    and not workset_block_private.pair_blocked(auth.uid(),sp.user_id)
  order by sp.joined_at;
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
  peer uuid;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
  if response is null or response not in ('accepted','declined') then raise exception 'Invalid invite response'; end if;

  -- Lock the same pair as block/send; re-read pending state after lock.
  select sender_user_id into peer from public.together_invites
  where id=target_invite and recipient_user_id=caller and status='pending';
  if peer is null then raise exception 'Invitation no longer pending' using errcode='42501'; end if;
  perform workset_block_private.lock_pair(caller,peer);
  select * into inv from public.together_invites
  where id=target_invite and recipient_user_id=caller and sender_user_id=peer and status='pending' for update;
  if inv.id is null then raise exception 'Invitation no longer pending' using errcode='42501'; end if;

  if response='accepted' then
    if workset_block_private.pair_blocked(caller,peer) then
      raise exception 'Session unavailable' using errcode='42501';
    end if;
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

  -- Declines never disclose a join code (including legacy blocked invites).
  return query select inv.session_id, code, response;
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
 -- Invalidate only pending live/program invitations across this pair.
 -- Also retire legacy pending invitations when removing an existing own block.
 -- Do not rewrite existing accepted relationships or perform a backfill.
 if p_block or exists(select 1 from public.workset_user_blocks
    where blocker_user_id=caller and blocked_user_id=p_peer) then
  update public.together_invites set status='declined',responded_at=now()
   where status='pending' and ((sender_user_id=caller and recipient_user_id=p_peer)
      or (sender_user_id=p_peer and recipient_user_id=caller));
  update public.program_group_invites set status='declined',responded_at=now()
   where status='pending' and ((inviter_user_id=caller and recipient_user_id=p_peer)
      or (inviter_user_id=p_peer and recipient_user_id=caller));
 end if;
 if p_block then
  insert into public.workset_user_blocks(blocker_user_id,blocked_user_id,blocked_display_name)
  values(caller,p_peer,case when nullif(btrim(p_label),'') is not null and strpos(p_label,'@')=0 then left(btrim(p_label),80) else 'WorkSet member' end) on conflict do nothing;
 else
  delete from public.workset_user_blocks where blocker_user_id=caller and blocked_user_id=p_peer;
 end if;
 return p_block;
end
$function$;

CREATE OR REPLACE FUNCTION workset_block_private.suppress_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.actor_user_id is not null then
  perform workset_block_private.lock_pair(new.actor_user_id,new.recipient_user_id);
  if workset_block_private.pair_blocked(new.actor_user_id,new.recipient_user_id) then
   -- Permit only resolution of an existing live/program invitation notice.
   -- All new notices, refreshed payloads, and email state changes stay suppressed.
   if tg_op='UPDATE' then
    if old.kind in ('live_invite','program_invite') and old.resolved_at is null
       and new.resolved_at is not null and new.read_at is not null
       and (old.read_at is null or new.read_at=old.read_at)
       and (to_jsonb(new)-'resolved_at'-'read_at')=(to_jsonb(old)-'resolved_at'-'read_at') then
     return new;
    end if;
   end if;
   return null;
  end if;
 end if;
 return new;
end
$function$;

do $postflight$
declare e record;
begin
 for e in select * from (values
 ('public.shared_session_one_rep_maxes(uuid)',$expected$
begin
  if auth.uid() is null or not workset_deletion_gate.current_account_active()
     or not workset_deletion_gate.current_email_verified() then
    raise exception 'Verified active account required' using errcode='42501';
  end if;
  if not (public.is_shared_session_member(target_session) or public.is_workout_admin()) then
    raise exception 'Shared session membership required' using errcode='42501';
  end if;
  if not exists(select 1 from public.shared_sessions s where s.id=target_session
    and not workset_block_private.pair_blocked(auth.uid(),s.host_user_id)) then
    raise exception 'Session unavailable' using errcode='42501';
  end if;

  return query
  select
    sp.user_id,
    sp.display_name,
    orm.squat,
    orm.bench,
    orm.deadlift,
    orm.press
  from public.session_participants sp
  left join public.one_rep_maxes orm on orm.user_id=sp.user_id
  where sp.session_id=target_session
    and not workset_block_private.pair_blocked(auth.uid(),sp.user_id)
  order by sp.joined_at;
end;
$expected$,'{postgres=X/postgres,authenticated=X/postgres}'),
 ('public.respond_to_together_invite(uuid, text)',$expected$
declare
  caller uuid := auth.uid();
  inv public.together_invites%rowtype;
  code text;
  member_name text;
  peer uuid;
begin
  if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() then
  raise exception 'Verified active account required' using errcode='42501'; end if;
  if response is null or response not in ('accepted','declined') then raise exception 'Invalid invite response'; end if;

  -- Lock the same pair as block/send; re-read pending state after lock.
  select sender_user_id into peer from public.together_invites
  where id=target_invite and recipient_user_id=caller and status='pending';
  if peer is null then raise exception 'Invitation no longer pending' using errcode='42501'; end if;
  perform workset_block_private.lock_pair(caller,peer);
  select * into inv from public.together_invites
  where id=target_invite and recipient_user_id=caller and sender_user_id=peer and status='pending' for update;
  if inv.id is null then raise exception 'Invitation no longer pending' using errcode='42501'; end if;

  if response='accepted' then
    if workset_block_private.pair_blocked(caller,peer) then
      raise exception 'Session unavailable' using errcode='42501';
    end if;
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

  -- Declines never disclose a join code (including legacy blocked invites).
  return query select inv.session_id, code, response;
end;
$expected$,'{postgres=X/postgres,authenticated=X/postgres}'),
 ('workset_block_private.set_block(uuid, boolean, uuid, text)',$expected$
declare caller uuid:=auth.uid();
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or p_peer is null or p_peer=caller or p_block is null
 or not exists(select 1 from auth.users u where u.id=p_peer) then raise exception 'Member unavailable' using errcode='42501'; end if;
 perform workset_block_private.lock_pair(caller,p_peer);
 -- Invalidate only pending live/program invitations across this pair.
 -- Also retire legacy pending invitations when removing an existing own block.
 -- Do not rewrite existing accepted relationships or perform a backfill.
 if p_block or exists(select 1 from public.workset_user_blocks
    where blocker_user_id=caller and blocked_user_id=p_peer) then
  update public.together_invites set status='declined',responded_at=now()
   where status='pending' and ((sender_user_id=caller and recipient_user_id=p_peer)
      or (sender_user_id=p_peer and recipient_user_id=caller));
  update public.program_group_invites set status='declined',responded_at=now()
   where status='pending' and ((inviter_user_id=caller and recipient_user_id=p_peer)
      or (inviter_user_id=p_peer and recipient_user_id=caller));
 end if;
 if p_block then
  insert into public.workset_user_blocks(blocker_user_id,blocked_user_id,blocked_display_name)
  values(caller,p_peer,case when nullif(btrim(p_label),'') is not null and strpos(p_label,'@')=0 then left(btrim(p_label),80) else 'WorkSet member' end) on conflict do nothing;
 else
  delete from public.workset_user_blocks where blocker_user_id=caller and blocked_user_id=p_peer;
 end if;
 return p_block;
end
$expected$,'{postgres=X/postgres,authenticated=X/postgres}'),
 ('workset_block_private.suppress_notification()',$expected$
begin
 if new.actor_user_id is not null then
  perform workset_block_private.lock_pair(new.actor_user_id,new.recipient_user_id);
  if workset_block_private.pair_blocked(new.actor_user_id,new.recipient_user_id) then
   -- Permit only resolution of an existing live/program invitation notice.
   -- All new notices, refreshed payloads, and email state changes stay suppressed.
   if tg_op='UPDATE' then
    if old.kind in ('live_invite','program_invite') and old.resolved_at is null
       and new.resolved_at is not null and new.read_at is not null
       and (old.read_at is null or new.read_at=old.read_at)
       and (to_jsonb(new)-'resolved_at'-'read_at')=(to_jsonb(old)-'resolved_at'-'read_at') then
     return new;
    end if;
   end if;
   return null;
  end if;
 end if;
 return new;
end
$expected$,'{postgres=X/postgres}')
 ) v(signature,body,acl) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(e.signature)
   and prosrc=e.body and proacl::text=e.acl and prosecdef
   and pg_get_userbyid(proowner)='postgres' and proconfig=array['search_path=""'])
  then raise exception 'P3.3 Medium postflight mismatch: %',e.signature;end if;
 end loop;
 if not exists(select 1 from pg_policies where schemaname='public'
  and tablename='program_group_member_status' and policyname='blocked_program_member_status_visibility'
  and cmd='SELECT' and permissive='RESTRICTIVE' and roles=array['authenticated'::name]
  and qual='(NOT workset_block_private.blocked_peer(user_id))')
 then raise exception 'P3.3 Medium policy mismatch';end if;
end $postflight$;
