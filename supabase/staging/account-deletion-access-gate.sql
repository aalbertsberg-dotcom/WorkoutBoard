-- STAGING ONLY: test against a disposable replica before any production migration.
-- Actor-side gate for normal REST table and Storage object access, including
-- existing JWTs from older app versions. SECURITY DEFINER RPCs and Edge
-- Functions require separate enforcement. This does not hide a pending
-- account's already-shared content from other accounts or revoke sessions.
begin;
create schema workset_deletion_gate;
revoke all on schema workset_deletion_gate from public, anon, authenticated;
grant usage on schema workset_deletion_gate to authenticated;
-- No target parameter: an authenticated caller can only ask about itself.
create function workset_deletion_gate.current_account_active()
returns boolean language sql stable security definer set search_path=''
as $$
  select auth.uid() is not null
    and not exists (
      select 1 from workset_deletion_private.requests
      where account_id=auth.uid() and status<>'active'
    );
$$;
revoke all on function workset_deletion_gate.current_account_active() from public, anon, authenticated;
grant execute on function workset_deletion_gate.current_account_active() to authenticated;

-- Restrictive policies AND existing ownership/member policies rather than
-- replacing them. Fail closed on unexpected non-RLS public tables.
do $$
declare t record;
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='storage' and c.relname='objects' and c.relrowsecurity
  ) then raise exception 'storage.objects RLS missing'; end if;
  for t in
    select n.nspname as schema_name,c.relname as table_name,c.relrowsecurity
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where c.relkind in ('r','p')
      and (n.nspname='public' or (n.nspname='storage' and c.relname='objects'))
  loop
    if not t.relrowsecurity then raise exception 'RLS missing on %.%',t.schema_name,t.table_name; end if;
    execute format(
      'create policy workset_active_account_gate on %I.%I as restrictive for all to authenticated using ((select workset_deletion_gate.current_account_active())) with check ((select workset_deletion_gate.current_account_active()))',
      t.schema_name,t.table_name
    );
  end loop;
end $$;
commit;
