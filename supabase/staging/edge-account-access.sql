-- Release candidate: require an authenticated, active account for Edge APIs.
-- Install after the canonical session-aware account-access gate, before
-- updating the nutrition and invitation Edge Functions. Read-only RPC.
begin;
create function public.workset_edge_account_active()
returns boolean language sql stable security invoker set search_path=''
as $$
 select auth.uid() is not null and workset_deletion_gate.current_account_active();
$$;
revoke all on function public.workset_edge_account_active() from public,anon,authenticated,service_role;
grant execute on function public.workset_edge_account_active() to authenticated;
commit;
