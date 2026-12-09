-- STAGING ONLY; apply after original lifecycle/access/auth scripts.
-- Session-aware actor gate, also used by the PostgREST pre-request hook.
create or replace function workset_deletion_gate.current_account_active()
returns boolean language plpgsql stable security definer set search_path=''
as $$
declare actor uuid:=auth.uid(); session_claim text:=auth.jwt()->>'session_id';
begin
 if actor is null or session_claim is null or session_claim !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 return exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.id=session_claim::uuid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp()))
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=actor and d.status<>'active');
end $$;
revoke all on function workset_deletion_gate.current_account_active() from public,anon,authenticated;
grant execute on function workset_deletion_gate.current_account_active() to authenticated;
notify pgrst,'reload schema';
