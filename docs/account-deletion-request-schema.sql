-- Candidate for the in-app account deletion request lifecycle.
-- This records requests; it does NOT delete auth users or claim fulfillment.
-- Deploy only after the processing and notification runbook is validated.
begin;
create table public.account_deletion_requests (
 user_id uuid primary key references auth.users(id) on delete cascade,
 requested_at timestamptz not null default now(),
 status text not null default 'requested' check (status in ('requested','processing'))
);
alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from public,anon,authenticated;
grant select on public.account_deletion_requests to authenticated;
create policy deletion_request_owner_read on public.account_deletion_requests for select to authenticated using (user_id=(select auth.uid()));
create policy deletion_request_admin_read on public.account_deletion_requests for select to authenticated using ((select public.is_workout_admin()));
create schema if not exists workset_deletion_request_private;
revoke all on schema workset_deletion_request_private from public,anon,authenticated;
grant usage on schema workset_deletion_request_private to authenticated;
create function workset_deletion_request_private.request_account_deletion(p_confirmation text,p_expected_user uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare
 caller uuid:=auth.uid();
 claims jsonb:=auth.jwt();
 sid text:=claims->>'session_id';
 stamp timestamptz;
begin
 if caller is null or caller is distinct from p_expected_user or claims->>'is_anonymous'='true' or p_confirmation is distinct from 'DELETE' then
  raise exception 'Confirmation and authentication required' using errcode='42501';
 end if;
 if sid is null or sid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  raise exception 'Sign in again to request deletion' using errcode='42501';
 end if;
 -- A token refresh is not fresh authentication: validate the real session.
 if not exists(select 1 from auth.sessions s where s.id=sid::uuid and s.user_id=caller
      and s.created_at>=now()-interval '10 minutes'
      and s.created_at<=now()+interval '30 seconds'
      and (s.not_after is null or s.not_after>now())) then
   raise exception 'Sign in again to request deletion' using errcode='42501';
 end if;
 if jsonb_typeof(claims->'amr') is distinct from 'array' then
   raise exception 'Sign in again to request deletion' using errcode='42501';
 end if;
 if not exists(select 1 from jsonb_array_elements(claims->'amr') m
      where m->>'method' in ('password','oauth','otp','totp','sso/saml','magiclink')
        and case when jsonb_typeof(m->'timestamp')='number' then
          (m->>'timestamp')::numeric between extract(epoch from now()-interval '10 minutes') and extract(epoch from now()+interval '30 seconds')
        else false end) then
   raise exception 'Sign in again to request deletion' using errcode='42501';
 end if;
 insert into public.account_deletion_requests(user_id) values(caller)
 on conflict(user_id) do nothing;
 select r.requested_at into stamp from public.account_deletion_requests r where r.user_id=caller;
 return stamp;
end
$$;
revoke all on function workset_deletion_request_private.request_account_deletion(text,uuid) from public,anon,authenticated;
grant execute on function workset_deletion_request_private.request_account_deletion(text,uuid) to authenticated;
create function public.workset_request_account_deletion(p_confirmation text,p_expected_user uuid)
returns timestamptz language sql security invoker set search_path='' as $$
 select workset_deletion_request_private.request_account_deletion(p_confirmation,p_expected_user)
$$;
revoke all on function public.workset_request_account_deletion(text,uuid) from public,anon,authenticated;
grant execute on function public.workset_request_account_deletion(text,uuid) to authenticated;
commit;
