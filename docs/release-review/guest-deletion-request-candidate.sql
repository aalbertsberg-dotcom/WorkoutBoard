-- REVIEW CANDIDATE ONLY. Do not apply to hosted Supabase or grant any runtime role.
-- Owner-only guest request proof of concept. No Auth delete, worker, schedule, or trigger.
begin;
create table workset_deletion_private.guest_confirmation(
 account_id uuid primary key references auth.users(id) on delete cascade,
 session_id uuid not null,
 digest bytea not null check(octet_length(digest)=32),
 expires_at timestamptz not null
);
alter table workset_deletion_private.guest_confirmation enable row level security;
revoke all on workset_deletion_private.guest_confirmation from public,anon,authenticated,service_role;
create function workset_deletion_private.guest_request(p_account uuid,p_session uuid,p_action text,p_digest text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare expiry timestamptz; consumed uuid; state text;
begin
 if p_account is null or p_session is null or p_action is null
 or p_action not in ('challenge','confirm') or p_digest is null or p_digest !~ '^[a-f0-9]{64}$'
 then raise exception 'Invalid guest confirmation' using errcode='22023';end if;
 -- Lock the authoritative identity and session in a consistent order. A stale
 -- anonymous JWT cannot authorize deletion after identity linking or revocation.
 perform 1 from auth.users u where u.id=p_account and u.is_anonymous is true
 and nullif(btrim(u.email),'') is null and u.email_confirmed_at is null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=clock_timestamp())
 for update;
 if not found then return jsonb_build_object('status','denied');end if;
 perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_account
 and (s.not_after is null or s.not_after>clock_timestamp()) for share;
 if not found then return jsonb_build_object('status','denied');end if;
 select r.status into state from workset_deletion_private.requests r where r.account_id=p_account for update;
 if coalesce(state,'active')<>'active' then return jsonb_build_object('status','denied');end if;
 -- Existing per-account persistent throttle; both issue and confirmation count.
 if not public.workset_deletion_allow_attempt(p_account,p_session) then
  return jsonb_build_object('status','rate_limited');
 end if;
 if p_action='challenge' then
  expiry:=clock_timestamp()+interval '5 minutes';
  insert into workset_deletion_private.guest_confirmation(account_id,session_id,digest,expires_at)
  values(p_account,p_session,decode(p_digest,'hex'),expiry)
  on conflict(account_id) do update set session_id=excluded.session_id,digest=excluded.digest,expires_at=excluded.expires_at;
  return jsonb_build_object('status','challenge_ready','expiresAt',expiry);
 end if;
 -- No replay, cross-account or cross-session use. Consumption and the
 -- canonical request transition are atomic. Never call the erasure worker.
 delete from workset_deletion_private.guest_confirmation c where c.account_id=p_account
 and c.session_id=p_session and c.digest=decode(p_digest,'hex') and c.expires_at>clock_timestamp()
 returning c.account_id into consumed;
 if consumed is null then return jsonb_build_object('status','denied');end if;
 return public.workset_deletion_request_for_session(p_account,p_session,'delete_now');
end
$$;
revoke all on function workset_deletion_private.guest_request(uuid,uuid,text,text) from public,anon,authenticated,service_role;
commit;
