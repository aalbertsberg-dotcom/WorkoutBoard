-- Issue #172 review candidate only: apply in disposable CI, not production
-- until separately approved. No Auth trigger, bulk backfill or deletion change.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
alter table workset_username_private.handles add column changed_at timestamptz;
-- A retired name cannot be immediately impersonated. Store only a digest
-- and expiry, no account ID/email; expired reservations are ignored.
create table workset_username_private.retired_handles(
 digest bytea primary key check(octet_length(digest)=32),
 reserved_until timestamptz not null
);
alter table workset_username_private.retired_handles enable row level security;
revoke all on workset_username_private.retired_handles from public,anon,authenticated,service_role;
create function workset_username_private.normalize_handle(p_name text) returns text
language sql immutable set search_path='' as $$
 select lower(regexp_replace(btrim(coalesce(p_name,'')),'^@','') collate "C")
$$;
revoke all on function workset_username_private.normalize_handle(text) from public,anon,authenticated,service_role;
create function workset_username_private.handle_reserved(p_name text) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from workset_username_private.retired_handles r where r.digest=sha256(convert_to(p_name,'UTF8')) and r.reserved_until>statement_timestamp())
$$;
revoke all on function workset_username_private.handle_reserved(text) from public,anon,authenticated,service_role;
-- Internal function called only by the existing gated manage definer.
-- Global short-lived mutation lock serializes generated/claimed/retired names.
create function workset_username_private.ensure_handle() returns jsonb
language plpgsql set search_path='' as $$
declare actor uuid:=auth.uid(); own_handle text; generated text; i integer;
begin
 if actor is null or not workset_deletion_gate.current_account_active()
 or not workset_deletion_gate.current_email_verified() or not workset_username_private.eligible(actor) then
  raise exception 'Verified active account required' using errcode='42501';
 end if;
 select h.username into own_handle from workset_username_private.handles h where h.user_id=actor;
 if own_handle is not null then return jsonb_build_object('status','ok','username',own_handle);end if;
 perform pg_advisory_xact_lock(hashtextextended('workset-username-namespace',0));
 select h.username into own_handle from workset_username_private.handles h where h.user_id=actor;
 if own_handle is not null then return jsonb_build_object('status','ok','username',own_handle);end if;
 for i in 1..8 loop
  -- Independent random UUID entropy, NOT derived from the user's Auth UUID.
  generated:='member-'||left(replace(gen_random_uuid()::text,'-',''),16);
  if workset_username_private.handle_reserved(generated) then continue;end if;
  insert into workset_username_private.handles(user_id,username) values(actor,generated)
   on conflict do nothing returning username into own_handle;
  if own_handle is not null then return jsonb_build_object('status','ok','username',own_handle);end if;
 end loop;
 return jsonb_build_object('status','unavailable');
end$$;
revoke all on function workset_username_private.ensure_handle() from public,anon,authenticated,service_role;

create function workset_username_private.change_handle(p_username text,p_expected_username text,p_expected_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); current_name text; next_name text; last_change timestamptz;
begin
 if actor is null or actor is distinct from p_expected_user or not workset_deletion_gate.current_account_active()
 or not workset_deletion_gate.current_email_verified() or not workset_username_private.eligible(actor) then
  raise exception 'Verified active owner required' using errcode='42501';
 end if;
 next_name:=workset_username_private.normalize_handle(p_username);
 if next_name !~ '^[a-z][a-z0-9_-]{2,23}$' or next_name ~ '^guest($|[-_])' or next_name in ('admin','support','workset') then
  return jsonb_build_object('status','invalid');end if;
 perform pg_advisory_xact_lock(hashtextextended('workset-username-namespace',0));
 select h.username,h.changed_at into current_name,last_change from workset_username_private.handles h where h.user_id=actor for update;
 if current_name is null then return jsonb_build_object('status','not_ready');end if;
 -- Same-name retry is safe after an ambiguous response.
 if next_name=current_name then return jsonb_build_object('status','changed','username',current_name);end if;
 if current_name is distinct from p_expected_username then return jsonb_build_object('status','stale');end if;
 if exists(select 1 from workset_username_private.handles h where h.username=next_name)
 or workset_username_private.handle_reserved(next_name) then return jsonb_build_object('status','conflict');end if;
 if last_change>clock_timestamp()-interval '5 minutes' then return jsonb_build_object('status','change_rate_limited');end if;
 begin
  perform workset_moderation_private.assert_shareable_text(next_name);
 exception when invalid_parameter_value then return jsonb_build_object('status','invalid');end;
 -- Keep all relationship/history rows intact. Exact lookup reads this registry.
 update workset_username_private.handles set username=next_name,changed_at=clock_timestamp() where user_id=actor;
 insert into workset_username_private.retired_handles(digest,reserved_until)
 values(sha256(convert_to(current_name,'UTF8')),clock_timestamp()+interval '30 days')
 on conflict(digest) do update set reserved_until=excluded.reserved_until;
 -- Opportunistic reservation housekeeping only; never deletes user accounts.
 delete from workset_username_private.retired_handles where reserved_until<=statement_timestamp();
 return jsonb_build_object('status','changed','username',next_name);
exception when unique_violation then return jsonb_build_object('status','conflict');
end$$;
revoke all on function workset_username_private.change_handle(text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function workset_username_private.change_handle(text,text,uuid) to authenticated;
create function public.workset_username_change(p_username text,p_expected_username text,p_expected_user uuid) returns jsonb
language sql security invoker set search_path='' as $$
 select workset_username_private.change_handle(p_username,p_expected_username,p_expected_user)
$$;
revoke all on function public.workset_username_change(text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.workset_username_change(text,text,uuid) to authenticated;
create or replace function workset_username_private.manage(p_action text,p_username text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); own_handle text; target uuid; normalized text;
 f public.workset_friendships%rowtype; calls integer; state text;
begin
 if actor is null or not workset_deletion_gate.current_account_active()
 or not workset_deletion_gate.current_email_verified() or not workset_username_private.eligible(actor) then
  raise exception 'Verified active account required' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('mine','ensure','claim','lookup','send') then
  raise exception 'Invalid action' using errcode='22023';
 end if;
 select h.username into own_handle from workset_username_private.handles h where h.user_id=actor;
 if p_action='ensure' then return workset_username_private.ensure_handle();end if;
 if p_action='mine' then return jsonb_build_object('status','ok','username',own_handle);end if;
 normalized:=workset_username_private.normalize_handle(p_username);
 if normalized !~ '^[a-z][a-z0-9_-]{2,23}$' or normalized ~ '^guest($|[-_])' or normalized in ('admin','support','workset') then
  return jsonb_build_object('status','invalid');
 end if;
 if p_action='claim' then
  -- Legacy clients may retry an initial claim, but a different existing
  -- handle is never reported as a successful claim.
  perform pg_advisory_xact_lock(hashtextextended('workset-username-namespace',0));
  select h.username into own_handle from workset_username_private.handles h where h.user_id=actor;
  if own_handle is not null then
   return jsonb_build_object('status',case when own_handle=normalized then 'claimed' else 'already_claimed' end,'username',own_handle);
  end if;
  perform workset_moderation_private.assert_shareable_text(normalized);
  if workset_username_private.handle_reserved(normalized) then return jsonb_build_object('status','unavailable');end if;
  insert into workset_username_private.handles(user_id,username) values(actor,normalized) on conflict do nothing;
  select h.username into own_handle from workset_username_private.handles h where h.user_id=actor;
  if own_handle is distinct from normalized then return jsonb_build_object('status','unavailable');end if;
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
    or workset_block_private.pair_blocked(actor,target)
    or not exists(select 1 from workset_username_private.handles h where h.user_id=target and h.username=normalized) then return jsonb_build_object('status','unavailable');end if;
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

notify pgrst,'reload schema';
commit;
