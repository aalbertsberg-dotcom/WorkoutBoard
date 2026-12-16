\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,not_after timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
create function public.is_workout_admin() returns boolean language sql stable as $$select auth.uid()='00000000-0000-4000-8000-000000000003'::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid(),auth.jwt(),public.is_workout_admin() to authenticated;
\ir ../../docs/account-deletion-request-schema.sql
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into auth.sessions values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001',now(),null),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002',now()-interval '1 hour',null);
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claims',jsonb_build_object('session_id','00000000-0000-4000-8000-000000000011','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',extract(epoch from now()))))::text,false);
do $$declare first_request timestamptz;begin
 begin perform public.workset_request_account_deletion('NO',auth.uid());raise exception 'Wrong confirmation accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_request_account_deletion('DELETE','00000000-0000-4000-8000-000000000002');raise exception 'Wrong expected account accepted';exception when insufficient_privilege then null;end;
 first_request:=public.workset_request_account_deletion('DELETE',auth.uid());
 if first_request is null or public.workset_request_account_deletion('DELETE',auth.uid()) is distinct from first_request then raise exception 'Idempotency failed';end if;
 if (select count(*) from public.account_deletion_requests)<>1 then raise exception 'Missing own request';end if;
 begin update public.account_deletion_requests set status='processing';raise exception 'Client changed request status';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin
 if exists(select 1 from public.account_deletion_requests) then raise exception 'Cross-account request visibility';end if;
 begin perform public.workset_request_account_deletion('DELETE',auth.uid());raise exception 'Wrong session accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims',jsonb_build_object('session_id','00000000-0000-4000-8000-000000000012','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',extract(epoch from now()))))::text,false);
do $$begin
 begin perform public.workset_request_account_deletion('DELETE',auth.uid());raise exception 'Stale session accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$begin
 if (select count(*) from public.account_deletion_requests)<>1 then raise exception 'Admin queue unavailable';end if;
end$$;
reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000011';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claims',jsonb_build_object('session_id','00000000-0000-4000-8000-000000000011','amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',extract(epoch from now()))))::text,false);
do $$begin
 begin perform public.workset_request_account_deletion('DELETE',auth.uid());raise exception 'Revoked session accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if (select count(*) from auth.users)<>3 then raise exception 'Request unexpectedly deleted a user';end if;
 if has_function_privilege('anon','public.workset_request_account_deletion(text,uuid)','execute') or has_table_privilege('anon','public.account_deletion_requests','select') then raise exception 'Anonymous access';end if;
 if (select count(*) from public.account_deletion_requests)<>1 then raise exception 'Duplicate or unauthorized request';end if;
end$$;
