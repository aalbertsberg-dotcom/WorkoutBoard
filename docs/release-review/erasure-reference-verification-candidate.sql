-- Priority 1 REVIEW CANDIDATE. Disposable CI only. No production apply.
-- Reuse canonical dormant function signatures; no grants, trigger or scheduler.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
CREATE OR REPLACE FUNCTION public.workset_verify_erasure_references(p_account uuid, p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; c record; matches bigint; residual jsonb:='{}'::jsonb; auth_present boolean; storage_count bigint;
begin
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp() then raise exception 'worker lease invalid'; end if;
 -- Include all public and application-private base tables, including arrays,
 -- text and nested JSON. Only the explicit lifecycle evidence tables are
 -- excluded; their minimization/retention is a separate release gate.
 -- Count matches; never return private row values or mutate another user.
 for c in select n.nspname as table_schema,cl.relname as table_name,
   a.attname as column_name,ty.typname as type_name
 from pg_catalog.pg_class cl
 join pg_catalog.pg_namespace n on n.oid=cl.relnamespace
 join pg_catalog.pg_attribute a on a.attrelid=cl.oid and a.attnum>0 and not a.attisdropped
 join pg_catalog.pg_type ty on ty.oid=a.atttypid
 where cl.relkind in ('r','p')
   and (n.nspname='public' or left(n.nspname::text,8)='workset_')
   and not (n.nspname='workset_deletion_private' and cl.relname in
     ('requests','completion_notices','device_erasure_receipts','final_erasure_authorizations'))
   and (ty.typname in ('uuid','json','jsonb','text','varchar','bpchar') or ty.typcategory='A')
 order by n.nspname,cl.relname,a.attnum loop
  if c.type_name='uuid' then
   execute format('select count(*) from %I.%I where %I=$1',c.table_schema,c.table_name,c.column_name) into matches using p_account;
  else
   execute format('select count(*) from %I.%I where strpos(lower(%I::text),$1::text)>0',c.table_schema,c.table_name,c.column_name) into matches using p_account;
  end if;
  if matches>0 then residual:=residual||jsonb_build_object(c.table_schema||'.'||c.table_name||'.'||c.column_name,matches); end if;
 end loop;
 select exists(select 1 from auth.users where id=p_account) into auth_present;
 select count(*) into storage_count from storage.objects where owner_id=p_account::text or owner=p_account or split_part(name,'/',1)=p_account::text;
 if r.lease_until<=clock_timestamp() then raise exception 'worker lease expired'; end if;
 return jsonb_build_object('ok',not auth_present and storage_count=0 and residual='{}'::jsonb,'authPresent',auth_present,'storageObjects',storage_count,'references',residual);
end $function$;
revoke all on function public.workset_verify_erasure_references(uuid,uuid) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.workset_complete_deletion_and_notice(p_account uuid, p_token uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r workset_deletion_private.requests%rowtype; ts timestamptz; t record;
begin
 if p_account is null or p_token is null then raise exception 'invalid worker identity'; end if;
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 ts:=clock_timestamp();
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=ts
 then raise exception 'worker lease expired or invalid'; end if;
 -- Finalization uses a fresh READ COMMITTED snapshot. Fail closed if any
 -- inventoried app table or Auth/Storage is being written. Hold these locks
 -- through completion, not across HTTP. This is deliberately conservative:
 -- lock contention retries the worker, never skips reference verification.
 -- Production schema freeze, load testing and post-commit writer gates
 -- remain prerequisites; these locks cannot govern future transactions.
 if current_setting('transaction_isolation')<>'read committed' then
  raise exception 'Read committed required for erasure completion' using errcode='25001';
 end if;
 for t in select n.nspname as schema_name,c.relname as table_name
   from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
   where c.relkind in ('r','p')
     and (n.nspname='public' or left(n.nspname::text,8)='workset_'
      or (n.nspname='auth' and c.relname='users')
      or (n.nspname='storage' and c.relname='objects'))
     and not (n.nspname='workset_deletion_private' and c.relname in
       ('requests','completion_notices','device_erasure_receipts','final_erasure_authorizations'))
   order by n.nspname,c.relname
 loop
  execute format('lock table %I.%I in share mode nowait',t.schema_name,t.table_name);
 end loop;
 -- Recheck all references independently under the locks. A worker success
 -- flag is never sufficient to finalize or enqueue the notice.
 if (public.workset_verify_erasure_references(p_account,p_token)->>'ok') is distinct from 'true'
 then raise exception 'Erasure verification incomplete' using errcode='23514'; end if;
 ts:=clock_timestamp();
 if r.lease_until<=ts then raise exception 'worker lease expired during verification';end if;
 update workset_deletion_private.completion_notices
 set state=case when recipient_email is null then 'not_applicable' else 'pending' end,
     ready_at=ts,
     next_attempt_at=case when recipient_email is not null then ts else null end,
     finished_at=case when recipient_email is null then ts else null end
 where account_id=p_account and state='awaiting_erasure';
 if not found then raise exception 'missing or invalid completion receipt'; end if;
 update workset_deletion_private.requests set status='deleted',completed_at=ts,lease_token=null,lease_until=null
 where account_id=p_account;
 return true;
end;
$function$;
revoke all on function public.workset_complete_deletion_and_notice(uuid,uuid) from public,anon,authenticated,service_role;
commit;
