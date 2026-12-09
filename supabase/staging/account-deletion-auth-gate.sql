-- STAGING ONLY. Service-only session binding and persistent password-attempt
-- throttling. Install after lifecycle. Never grant these RPCs to app users.
begin;
create table workset_deletion_private.reauth_attempts (
 account_id uuid primary key references auth.users(id) on delete cascade,
 window_started_at timestamptz not null,
 attempts integer not null check(attempts between 1 and 5)
);
alter table workset_deletion_private.reauth_attempts enable row level security;
revoke all on workset_deletion_private.reauth_attempts from public,anon,authenticated,service_role;

create function public.workset_deletion_session_valid(p_account uuid,p_session uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  where s.id=p_session and s.user_id=p_account and (s.not_after is null or s.not_after>statement_timestamp()));
$$;
revoke all on function public.workset_deletion_session_valid(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_deletion_session_valid(uuid,uuid) to service_role;

create function public.workset_deletion_allow_attempt(p_account uuid,p_session uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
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
$$;
revoke all on function public.workset_deletion_allow_attempt(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_deletion_allow_attempt(uuid,uuid) to service_role;

-- Check the original caller session inside the state-transition transaction.
-- The trusted server must have authenticated the JWT and password first.
create function public.workset_deletion_request_for_session(p_account uuid,p_session uuid,p_action text)
returns jsonb language plpgsql security definer set search_path=''
as $$
begin
 perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_account
 and (s.not_after is null or s.not_after>clock_timestamp()) for share;
 if not found then raise exception 'session invalid'; end if;
 return public.workset_deletion_request(p_account,p_action);
end;
$$;
revoke all on function public.workset_deletion_request_for_session(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.workset_deletion_request_for_session(uuid,uuid,text) to service_role;
commit;
