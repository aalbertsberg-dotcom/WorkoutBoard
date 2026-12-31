-- Read-only exact catalog gate; no changes.
begin read only;
do $backup_preflight$
declare e record;actual_count integer;actual_manifest text;
begin
 if (select count(*) from pg_namespace where nspname like 'backup_workset_%')<>4 then raise exception 'Backup schema inventory drift';end if;
 for e in select * from (values
 ('backup_workset_2_4_16_20261115','r',36,'c9a1c44f0f97c197530cb2ec8ea433b0'),
 ('backup_workset_2_4_16_20261115','i',69,'bc23a683baf1b1a5a2ae0e31bd917a6f'),
 ('backup_workset_2_6_5_20261117','r',33,'b1e8c9c9cab2b544fe76119971835096'),
 ('backup_workset_2_6_8_20261117','r',33,'b1e8c9c9cab2b544fe76119971835096'),
 ('backup_workset_2_7_3_20261118','r',33,'b1e8c9c9cab2b544fe76119971835096')
 ) v(schema_name,kind,expected_count,expected_manifest) loop
  select count(*),md5(string_agg(c.relname||':'||c.relkind::text||':'||pg_get_userbyid(c.relowner),',' order by c.relname))
  into actual_count,actual_manifest from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname=e.schema_name and c.relkind::text=e.kind;
  if actual_count<>e.expected_count or actual_manifest is distinct from e.expected_manifest then raise exception 'Backup relation drift: %',e.schema_name;end if;
  if not exists(select 1 from pg_namespace n where n.nspname=e.schema_name and pg_get_userbyid(n.nspowner)='postgres'
   and not has_schema_privilege('anon',n.oid,'USAGE') and not has_schema_privilege('authenticated',n.oid,'USAGE') and not has_schema_privilege('service_role',n.oid,'USAGE')) then raise exception 'Backup access drift: %',e.schema_name;end if;
 end loop;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname like 'backup_workset_%')<>204 then raise exception 'Unexpected backup relation';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname like 'backup_workset_%') then raise exception 'Unexpected backup function';end if;
end $backup_preflight$;
commit;
