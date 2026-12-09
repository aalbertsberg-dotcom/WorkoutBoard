-- STAGING ONLY. Data API pre-request gate covers SECURITY DEFINER RPCs
-- that bypass table RLS, including calls from older app builds.
-- Supabase Storage/Realtime/Edge/Auth and GraphQL are NOT covered by this hook.
begin;
create function public.workset_require_active_data_request()
returns void language plpgsql security invoker set search_path=''
as $$
begin
 -- Separate the role branch from the private-schema call. An AND expression
 -- can resolve the function under service_role/anon before short-circuiting.
 if current_user='authenticated' then
  if not workset_deletion_gate.current_account_active() then
   raise exception using errcode='42501',message='Account access suspended';
  end if;
 end if;
end;
$$;
revoke all on function public.workset_require_active_data_request() from public,anon,authenticated,service_role;
grant execute on function public.workset_require_active_data_request() to anon,authenticated,service_role;
-- Never silently replace another pre-request hook, including DB-specific config.
do $$
begin
 if not exists(select 1 from pg_roles where rolname='authenticator') then raise exception 'missing authenticator role'; end if;
 if exists(select 1 from pg_db_role_setting s join pg_roles r on r.oid=s.setrole
   cross join lateral unnest(s.setconfig) c
   where r.rolname='authenticator' and c like 'pgrst.db_pre_request=%'
   and c<>'pgrst.db_pre_request=public.workset_require_active_data_request') then
  raise exception 'Existing Data API pre-request hook must be composed manually';
 end if;
end $$;
alter role authenticator set pgrst.db_pre_request='public.workset_require_active_data_request';
notify pgrst,'reload config';
commit;
