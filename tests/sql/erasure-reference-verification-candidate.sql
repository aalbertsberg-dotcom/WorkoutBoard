\set ON_ERROR_STOP on
-- Synthetic reference verification; no real Auth erasure or production calls.
\ir ../../docs/release-review/erasure-reference-verification-candidate.sql
begin;
-- No real account exists for this fixture. Retained lifecycle evidence alone
-- must not cause a false residual. Insert additional synthetic references.
create table public.erasure_reference_fixture(id uuid primary key,owner_id uuid,body text,items text[],members uuid[],payload jsonb);
create table workset_username_private.erasure_reference_fixture(owner_id uuid);
create table workset_moderation_private.erasure_reference_fixture(actor_id uuid);
do $$
declare
 a uuid:='80000000-0000-4000-8000-000000000001';
 b uuid:='80000000-0000-4000-8000-000000000002';
 token uuid:='90000000-0000-4000-8000-000000000001';
 r jsonb; role_name text; blocked boolean;
begin
 if exists(select 1 from auth.users where id in (a,b)) then raise exception 'Fixture identity collision';end if;
 foreach role_name in array array['anon','authenticated','service_role'] loop
  if has_function_privilege(role_name,'public.workset_verify_erasure_references(uuid,uuid)','EXECUTE')
   or has_function_privilege(role_name,'public.workset_complete_deletion_and_notice(uuid,uuid)','EXECUTE')
  then raise exception 'Dormant runtime grant exposed';end if;
 end loop;
 insert into workset_deletion_private.requests(account_id,status,requested_at,purge_at,lease_token,lease_until)
 values(a,'purging',now(),now(),token,clock_timestamp()+interval '10 minutes');
 insert into workset_deletion_private.completion_notices(account_id) values(a);
 insert into workset_deletion_private.device_erasure_receipts(digest,account_id) values(sha256(convert_to('synthetic receipt','UTF8')),a);
 r:=public.workset_verify_erasure_references(a,token);
 if r->>'ok'<>'true' then raise exception 'Lifecycle evidence falsely blocks verification';end if;
 insert into public.erasure_reference_fixture values
 (gen_random_uuid(),b,'ref:'||a::text,array['embedded '||a::text],array[a],jsonb_build_object('nested',jsonb_build_array(a)));
 insert into workset_username_private.erasure_reference_fixture values(a),(b);
 insert into workset_moderation_private.erasure_reference_fixture values(a),(b);
 r:=public.workset_verify_erasure_references(a,token);
 if r->>'ok'<>'false' or r->'references'<>jsonb_build_object(
 'public.erasure_reference_fixture.body',1,
 'public.erasure_reference_fixture.items',1,
 'public.erasure_reference_fixture.members',1,
 'public.erasure_reference_fixture.payload',1,
 'workset_username_private.erasure_reference_fixture.owner_id',1,
 'workset_moderation_private.erasure_reference_fixture.actor_id',1)
 then raise exception 'Residual inventory incomplete';end if;
 blocked:=false;
 begin
  perform public.workset_complete_deletion_and_notice(a,token);
 exception when check_violation then blocked:=true;
 end;
 if not blocked or not exists(select 1 from workset_deletion_private.requests where account_id=a and status='purging')
 or not exists(select 1 from workset_deletion_private.completion_notices where account_id=a and state='awaiting_erasure')
 then raise exception 'Residual completion not blocked atomically';end if;
 blocked:=false;
 begin
  perform public.workset_verify_erasure_references(a,gen_random_uuid());
 exception when others then blocked:=true;
 end;
 if not blocked then raise exception 'Wrong lease accepted';end if;
 -- Remove only synthetic residuals, retaining the independent B record.
 update public.erasure_reference_fixture set body='retained',items=array['retained'],members=array[b],payload=jsonb_build_object('owner',b) where owner_id=b;
 delete from workset_username_private.erasure_reference_fixture where owner_id=a;
 delete from workset_moderation_private.erasure_reference_fixture where actor_id=a;
 if not public.workset_complete_deletion_and_notice(a,token) then raise exception 'Clean completion failed';end if;
 if not exists(select 1 from workset_deletion_private.requests where account_id=a and status='deleted')
 or not exists(select 1 from workset_deletion_private.completion_notices where account_id=a and state='not_applicable')
 or not exists(select 1 from workset_deletion_private.device_erasure_receipts where account_id=a)
 or (select count(*) from public.erasure_reference_fixture where owner_id=b)<>1
 or (select count(*) from workset_username_private.erasure_reference_fixture where owner_id=b)<>1
 or (select count(*) from workset_moderation_private.erasure_reference_fixture where actor_id=b)<>1
 then raise exception 'Completion or independent records not preserved';end if;
end$$;
rollback;
\echo 'PASS expanded residual verification, independent completion guard, wrong lease rejection, preserved independent records and receipt; no Auth deletion'
