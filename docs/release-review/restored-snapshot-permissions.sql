-- Read-only verification of the December 30 owner-restored snapshot.
-- Run ONLY on the already isolated local recovery container after the three
-- existing exact preflight scripts; no repair, grants, restore or deletion.
begin read only;
do $restore_check$
declare relation_acl text; schema_acl text;
begin
 if current_setting('server_version_num')::int/10000<>17 then raise exception 'Wrong PostgreSQL major';end if;
 if current_setting('cron.launch_active_jobs',true) is distinct from 'off' then raise exception 'Scheduled jobs not disabled';end if;
 if (select count(*) from auth.users)<>22 or (select count(*) from public.profiles)<>22 then raise exception 'Snapshot identity counts differ';end if;
 if (select count(*) from storage.buckets)<>1 or not exists(select 1 from storage.buckets where id='workoutboard-progress' and not public) or exists(select 1 from storage.objects) then raise exception 'Snapshot Storage inventory differs';end if;
 if not exists(select 1 from pg_class where oid='storage.objects'::regclass and relrowsecurity) then raise exception 'Storage RLS missing';end if;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and (n.nspname='public' or left(n.nspname,8)='workset_'))<>59 then raise exception 'Application table inventory differs';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and n.nspname='public' and not c.relrowsecurity) then raise exception 'Public application RLS missing';end if;
 select md5(string_agg(n.nspname||'.'||c.relname||':'||c.relrowsecurity::text||':'||c.relforcerowsecurity::text||':'||coalesce(c.relacl::text,'')||':'||pg_get_userbyid(c.relowner),E'\n' order by n.nspname,c.relname)) into relation_acl from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p','v','m','S') and (n.nspname='public' or left(n.nspname,8)='workset_');
 if relation_acl is distinct from 'd575ba15d35f77e16f0bf00086f8059a' then raise exception 'Application ownership/RLS/ACL inventory differs; review locally without applying repairs';end if;
 select md5(string_agg(nspname||':'||coalesce(nspacl::text,'')||':'||pg_get_userbyid(nspowner),E'\n' order by nspname)) into schema_acl from pg_namespace where nspname='public' or left(nspname,8)='workset_' or nspname like 'backup_workset_%';
 if schema_acl is distinct from 'ff3c265f1c6f63df901c342cee88b3f7' then raise exception 'Schema ownership/ACL inventory differs; review locally without applying repairs';end if;
 if exists(select 1 from workset_deletion_private.requests) or exists(select 1 from workset_deletion_private.completion_notices) or exists(select 1 from workset_deletion_private.final_erasure_authorizations) then raise exception 'Unexpected lifecycle ledger content';end if;
end $restore_check$;
select 'PASS: restored snapshot counts, RLS, ownership, ACL and empty deletion state' as result;
commit;
