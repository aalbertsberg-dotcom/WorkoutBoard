-- REVIEW ONLY. Install no runtime grants in production.
-- Trusted server verifies bearer with Auth before calling these functions.
-- Guest confirmation stays in the private schema and delegates to canonical
-- session-bound checks; no new path to direct Auth deletion.
begin;
create function workset_deletion_private.guest_dispatch(p_account uuid,p_session uuid,p_action text,p_digest text)
returns jsonb language plpgsql security definer set search_path='' as $guest$
begin
 if current_setting('role',true) is distinct from 'service_role'
 or (auth.jwt()->>'role') is distinct from 'service_role'
 then raise exception 'Trusted request service required' using errcode='42501';end if;
 return workset_deletion_private.guest_request(p_account,p_session,p_action,p_digest);
end
$guest$;
revoke all on function workset_deletion_private.guest_dispatch(uuid,uuid,text,text) from public,anon,authenticated,service_role;
create function public.workset_guest_deletion_dispatch(p_account uuid,p_session uuid,p_action text,p_digest text)
returns jsonb language sql security invoker set search_path='' as $guest$
 select workset_deletion_private.guest_dispatch(p_account,p_session,p_action,p_digest)
$guest$;
revoke all on function public.workset_guest_deletion_dispatch(uuid,uuid,text,text) from public,anon,authenticated,service_role;
commit;
