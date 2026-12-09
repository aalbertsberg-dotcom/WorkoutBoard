-- STAGING ONLY: read-only residual-reference verification and narrow actor-ID scrub.
begin;
create function public.workset_scrub_erasure_actor_refs(p_account uuid,p_token uuid)
returns integer language plpgsql security invoker set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype; changed integer;
begin
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp() then raise exception 'worker lease invalid'; end if;
 update public.one_rep_max_history set changed_by=null where changed_by=p_account and user_id<>p_account;
 get diagnostics changed=row_count;
 if r.lease_until<=clock_timestamp() then raise exception 'worker lease expired'; end if;
 return changed;
end $$;
revoke all on function public.workset_scrub_erasure_actor_refs(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_scrub_erasure_actor_refs(uuid,uuid) to service_role;
create function public.workset_verify_erasure_references(p_account uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype; c record; matches bigint; residual jsonb:='{}'::jsonb; auth_present boolean; storage_count bigint;
begin
 select * into r from workset_deletion_private.requests where account_id=p_account for update;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp() then raise exception 'worker lease invalid'; end if;
 -- Counts only. Other users' JSON is not automatically modified.
 for c in select col.table_name,col.column_name,col.data_type from information_schema.columns col
 join information_schema.tables t on t.table_schema=col.table_schema and t.table_name=col.table_name
 where col.table_schema='public' and t.table_type='BASE TABLE'
 and (col.data_type in ('uuid','json','jsonb') or (col.table_name='workset_chats' and col.column_name='direct_pair'))
 order by col.table_name,col.column_name loop
  if c.data_type='uuid' then
   execute format('select count(*) from public.%I where %I=$1',c.table_name,c.column_name) into matches using p_account;
  else
   execute format('select count(*) from public.%I where strpos(lower(%I::text),$1::text)>0',c.table_name,c.column_name) into matches using p_account;
  end if;
  if matches>0 then residual:=residual||jsonb_build_object(c.table_name||'.'||c.column_name,matches); end if;
 end loop;
 select exists(select 1 from auth.users where id=p_account) into auth_present;
 select count(*) into storage_count from storage.objects where owner_id=p_account::text or owner=p_account or split_part(name,'/',1)=p_account::text;
 if r.lease_until<=clock_timestamp() then raise exception 'worker lease expired'; end if;
 return jsonb_build_object('ok',not auth_present and storage_count=0 and residual='{}'::jsonb,'authPresent',auth_present,'storageObjects',storage_count,'references',residual);
end $$;
revoke all on function public.workset_verify_erasure_references(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_verify_erasure_references(uuid,uuid) to service_role;
commit;
