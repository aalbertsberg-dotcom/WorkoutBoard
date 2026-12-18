\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,not_after timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
create function public.is_workout_admin() returns boolean language sql stable as $$select auth.uid()='00000000-0000-4000-8000-000000000003'::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid(),auth.jwt(),public.is_workout_admin() to authenticated;
create table public.program_groups(id uuid primary key,owner_user_id uuid not null);
create table public.shared_sessions(id uuid primary key,host_user_id uuid not null);
create table public.workset_chats(id uuid primary key,created_by uuid not null,program_group_id uuid);
create table public.program_group_posts(id uuid primary key,group_id uuid not null);
create table public.training_sessions(id uuid primary key,user_id uuid not null);
create table public.program_group_members(group_id uuid,user_id uuid);
create table public.program_group_results(post_id uuid,user_id uuid,training_session_id uuid);
create table public.program_group_invites(group_id uuid,inviter_user_id uuid,recipient_user_id uuid);
create table public.session_participants(session_id uuid,user_id uuid);
create table public.session_results(session_id uuid,user_id uuid);
create table public.together_invites(session_id uuid,sender_user_id uuid,recipient_user_id uuid);
create table public.workset_chat_members(chat_id uuid,user_id uuid);
create table public.workset_chat_messages(chat_id uuid,sender_user_id uuid);
create table public.community_activity(training_session_id uuid,user_id uuid);
create table public.workout_edit_audit(session_id uuid,user_id uuid);
create schema storage;
create table storage.objects(id uuid primary key default gen_random_uuid(),owner uuid,owner_id text,bucket_id text,name text);
create table public.progress_photos(id uuid primary key default gen_random_uuid(),user_id uuid);
\ir ../../docs/account-deletion-shared-record-guard.sql
\ir ../../docs/account-deletion-request-schema.sql
\ir ../../docs/account-deletion-admin-preflight.sql
\ir ../../docs/account-deletion-claim.sql
\ir ../../docs/account-deletion-service.sql
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into public.account_deletion_requests(user_id) values('00000000-0000-4000-8000-000000000001');
insert into public.program_groups values('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001');
insert into public.program_group_members values('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000002');
insert into public.progress_photos(user_id) values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into storage.objects(owner,owner_id) values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),(null,'00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002',null);
insert into storage.objects(bucket_id,name) values
 ('workoutboard-progress','00000000-0000-4000-8000-000000000001/orphan.jpg'),
 ('workoutboard-progress','00000000-0000-4000-8000-000000000002/keep.jpg');
insert into auth.sessions values('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001',now(),null);
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 begin perform public.workset_admin_deletion_preflight(auth.uid(),auth.uid());raise exception 'Nonadmin accessed preflight';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$declare target uuid:='00000000-0000-4000-8000-000000000001';begin
 if (select affected from public.workset_admin_deletion_preflight(target,auth.uid()) where dependency='group_members')<>1 then raise exception 'Missing shared dependency';end if;
 if (select affected from public.workset_admin_deletion_preflight(target,auth.uid()) where dependency='owned_storage_objects')<>3 then raise exception 'Missing media count';end if;
 if (select affected from public.workset_admin_deletion_preflight(target,auth.uid()) where dependency='private_progress_photo_records')<>1 then raise exception 'Missing private photo count';end if;
 if (select affected from public.workset_admin_deletion_preflight(target,auth.uid()) where dependency='active_auth_sessions')<>1 then raise exception 'Missing active sessions';end if;
 begin perform public.workset_admin_deletion_preflight('00000000-0000-4000-8000-000000000002',auth.uid());raise exception 'Account without deletion request inspected';exception when invalid_parameter_value then null;end;
 begin perform public.workset_admin_deletion_preflight(target,target);raise exception 'Wrong operator allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if (select count(*) from auth.users)<>3 or (select count(*) from storage.objects)<>5 or (select count(*) from public.program_group_members)<>1 then raise exception 'Preflight changed data';end if;
end$$;

-- Verify the service boundary and durable claim semantics independently.
do $$begin
 if has_function_privilege('authenticated','public.workset_claim_account_deletion(uuid,uuid)','execute')
 or has_function_privilege('anon','public.workset_claim_account_deletion(uuid,uuid)','execute')
 or has_function_privilege('authenticated','public.workset_deletion_service_plan(uuid,uuid,text)','execute')
 or has_function_privilege('anon','public.workset_deletion_service_plan(uuid,uuid,text)','execute')
 or has_table_privilege('authenticated','workset_private.account_deletion_claims','select') then raise exception 'Claim exposed to app users';end if;
end$$;
begin;
set local role service_role;
do $$declare target uuid:='00000000-0000-4000-8000-000000000001'; op uuid:='00000000-0000-4000-8000-000000000099'; stamp timestamptz;begin
 begin perform public.workset_claim_account_deletion('00000000-0000-4000-8000-000000000002',op);raise exception 'Unrequested claim succeeded';exception when invalid_parameter_value then null;end;
 stamp:=public.workset_claim_account_deletion(target,op);
 if stamp is null or public.workset_claim_account_deletion(target,op) is distinct from stamp then raise exception 'Claim retry changed receipt';end if;
 begin perform public.workset_claim_account_deletion(target,'00000000-0000-4000-8000-000000000098');raise exception 'Competing claim succeeded';exception when object_not_in_prerequisite_state then null;end;
 if (select status from public.account_deletion_requests where user_id=target)<>'processing' then raise exception 'Claim did not transition request';end if;
end$$;
rollback;

-- The actual service must check shared dependencies before banning a user.
begin;
do $$declare target uuid:='00000000-0000-4000-8000-000000000001'; op uuid:='00000000-0000-4000-8000-000000000099'; result jsonb;begin
 perform public.workset_claim_account_deletion(target,op);
 begin perform public.workset_deletion_service_plan(target,op,'check');raise exception 'Shared loss not blocked';exception when check_violation then null;end;
 perform workset_private.transfer_departing_group(target,'00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000002');
 begin perform public.workset_deletion_service_plan(target,op,'revoke');raise exception 'Unbanned user revoked';exception when check_violation then null;end;
 update auth.users set banned_until=now()+interval '365 days' where id=target;
 result:=public.workset_deletion_service_plan(target,op,'revoke');
 if result->>'ready'<>'false' or exists(select 1 from auth.sessions where user_id=target) then raise exception 'Revocation or drain failed';end if;
 if (public.workset_deletion_service_plan(target,op,'media')->>'ready')<>'false' then raise exception 'Drain bypass';end if;
 update workset_private.account_deletion_claims set drain_until=now()-interval '1 second' where user_id=target;
 -- The synthetic owner-tagged objects have no known bucket/path; fail closed.
 begin perform public.workset_deletion_service_plan(target,op,'media');raise exception 'Ambiguous storage accepted';exception when check_violation then null;end;
 delete from storage.objects where owner=target or owner_id=target::text;
 result:=public.workset_deletion_service_plan(target,op,'media');
 if result->>'ready'<>'true' or jsonb_array_length(result->'objects')<>1 then raise exception 'Media plan failed';end if;
 begin perform public.workset_deletion_service_plan(target,op,'finalize');raise exception 'Media not removed';exception when check_violation then null;end;
 delete from storage.objects where name=target::text||'/orphan.jpg';
 result:=public.workset_deletion_service_plan(target,op,'finalize');
 if (result->>'authorized_until')::timestamptz<=clock_timestamp() then raise exception 'Final authorization missing';end if;
 perform public.workset_deletion_service_plan(target,op,'revoke');
 if exists(select 1 from workset_private.account_deletion_claims where user_id=target and final_authorized_until is not null) then raise exception 'Revocation failed to invalidate approval';end if;
 if exists(select 1 from public.progress_photos where user_id=target) then raise exception 'Photo metadata not removed';end if;
end$$;
rollback;
-- Exercise the last-transaction guard with disposable users, not a live Auth
-- instance. Production fulfillment must use Auth and Storage APIs.
\ir ../../docs/account-deletion-final-guard.sql
do $$declare target uuid:='00000000-0000-4000-8000-000000000001'; other_user uuid:='00000000-0000-4000-8000-000000000002';begin
 begin delete from auth.users where id=other_user;raise exception 'Unrequested deletion succeeded';exception when insufficient_privilege then null;end;
 begin delete from auth.users where id=target;raise exception 'Unclaimed deletion succeeded';exception when insufficient_privilege then null;end;
 update public.account_deletion_requests set status='processing' where user_id=target;
 begin delete from auth.users where id=target;raise exception 'Processing without claim succeeded';exception when insufficient_privilege then null;end;
 update public.account_deletion_requests set status='requested' where user_id=target;
 perform public.workset_claim_account_deletion(target,'00000000-0000-4000-8000-000000000099');
 begin delete from auth.users where id=target;raise exception 'Shared dependency deletion succeeded';exception when check_violation then null;end;
 perform workset_private.transfer_departing_group(target,'00000000-0000-4000-8000-000000000010',other_user);
 begin delete from auth.users where id=target;raise exception 'Unbanned deletion succeeded';exception when check_violation then null;end;
 update auth.users set banned_until=now()+interval '365 days' where id=target;
 perform public.workset_deletion_service_plan(target,'00000000-0000-4000-8000-000000000099','revoke');
 begin delete from auth.users where id=target;raise exception 'Drain bypassed';exception when check_violation then null;end;
 update workset_private.account_deletion_claims set drain_until=now()-interval '1 second' where user_id=target;
 begin delete from auth.users where id=target;raise exception 'Missing final authorization accepted';exception when check_violation then null;end;
 -- Synthetic storage rows only; production removes actual blobs via Storage API.
 delete from storage.objects where owner=target or owner_id=target::text;
 begin perform public.workset_deletion_service_plan(target,'00000000-0000-4000-8000-000000000099','finalize');raise exception 'Ownerless media bypassed';exception when check_violation then null;end;
 delete from storage.objects where bucket_id='workoutboard-progress' and split_part(name,'/',1)=target::text;
 begin perform public.workset_deletion_service_plan(target,'00000000-0000-4000-8000-000000000098','finalize');raise exception 'Wrong operation authorized';exception when insufficient_privilege then null;end;
 perform public.workset_deletion_service_plan(target,'00000000-0000-4000-8000-000000000099','finalize');
 update workset_private.account_deletion_claims set final_authorized_until=now()-interval '1 second' where user_id=target;
 begin delete from auth.users where id=target;raise exception 'Expired approval accepted';exception when check_violation then null;end;
 perform public.workset_deletion_service_plan(target,'00000000-0000-4000-8000-000000000099','finalize');
 insert into auth.sessions values(gen_random_uuid(),target,now(),now()-interval '1 second');
 begin delete from auth.users where id=target;raise exception 'Reappeared expired session accepted';exception when check_violation then null;end;
 delete from auth.sessions where user_id=target;
 insert into storage.objects(bucket_id,name) values('workoutboard-progress',target::text||'/late.jpg');
 begin delete from auth.users where id=target;raise exception 'New private media accepted';exception when check_violation then null;end;
 delete from storage.objects where name=target::text||'/late.jpg';
 insert into public.program_group_members values('00000000-0000-4000-8000-000000000010',target);
 -- A newly created owned group with another member must stop final deletion.
 insert into public.program_groups values('00000000-0000-4000-8000-000000000019',target);
 insert into public.program_group_members values('00000000-0000-4000-8000-000000000019',other_user);
 begin delete from auth.users where id=target;raise exception 'Late shared dependency accepted';exception when check_violation then null;end;
 delete from public.program_group_members where group_id='00000000-0000-4000-8000-000000000019';
 delete from public.program_groups where id='00000000-0000-4000-8000-000000000019';
 update auth.users set banned_until=null where id=target;
 begin delete from auth.users where id=target;raise exception 'Lifted ban accepted';exception when check_violation then null;end;
 update auth.users set banned_until=now()+interval '365 days' where id=target;
 delete from auth.users where id=target;
 if exists(select 1 from auth.users where id=target) or exists(select 1 from public.account_deletion_requests where user_id=target) then raise exception 'Synthetic deletion incomplete';end if;
 if not exists(select 1 from auth.users where id=other_user) or not exists(select 1 from public.program_groups where owner_user_id=other_user)
 or not exists(select 1 from public.program_group_members where user_id=other_user)
 or (select count(*) from public.progress_photos where user_id=other_user)<>1
 or (select count(*) from storage.objects where owner=other_user or split_part(name,'/',1)=other_user::text)<>2 then raise exception 'Unrelated account data lost';end if;
end$$;
