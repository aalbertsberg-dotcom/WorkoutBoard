\set ON_ERROR_STOP on
\ir ../../docs/release-review/erasure-worker-dispatch-candidate.sql
\ir ../../docs/release-review/deletion-request-notice-boundary-candidate.sql
\ir ../../docs/release-review/device-receipt-access-candidate.sql
\ir ../../docs/release-review/detached-restriction-review-candidate.sql
-- Disposable-only role activation for actual JWT/PostgREST acceptance.
grant execute on function public.workset_admin_review_detached_restriction(uuid,uuid,text,timestamptz) to authenticated;
grant execute on function workset_moderation_private.review_detached_restriction(uuid,uuid,text,timestamptz) to authenticated;
-- ONLY in disposable local CI, after the full request/ACL suites.
-- Fixture shapes are deliberately partial; install selected production-like
-- cascade relationships, not a production schema migration.
begin;
alter table public.profiles add constraint fixture_erasure_profile_fk foreign key(id) references auth.users(id) on delete cascade not valid;
alter table public.planned_workouts add constraint fixture_erasure_plan_fk foreign key(user_id) references auth.users(id) on delete cascade not valid;
alter table public.training_sessions add constraint fixture_erasure_history_fk foreign key(user_id) references auth.users(id) on delete cascade not valid;
alter table public.workset_chat_members add column if not exists joined_at timestamptz default now();
alter table public.workset_chats add constraint fixture_erasure_chat_creator_fk foreign key(created_by) references auth.users(id) on delete cascade not valid, add constraint fixture_erasure_chat_group_fk foreign key(program_group_id) references public.program_groups(id) on delete cascade not valid;
alter table public.workset_chat_members add constraint fixture_erasure_chat_member_owner_fk foreign key(user_id) references auth.users(id) on delete cascade not valid, add constraint fixture_erasure_chat_member_chat_fk foreign key(chat_id) references public.workset_chats(id) on delete cascade not valid;
alter table public.workset_chat_messages add constraint fixture_erasure_message_sender_fk foreign key(sender_user_id) references auth.users(id) on delete cascade not valid, add constraint fixture_erasure_message_chat_fk foreign key(chat_id) references public.workset_chats(id) on delete cascade not valid;
alter table public.one_rep_max_history add constraint fixture_erasure_max_owner_fk foreign key(user_id) references auth.users(id) on delete cascade not valid;
-- Selected shared-record owner and parent cascades copied from the production
-- FK model; the worker must transfer shared ownership before Auth deletion.
alter table public.program_groups add constraint fixture_erasure_group_owner_fk foreign key(owner_user_id) references auth.users(id) on delete cascade not valid;
alter table public.program_group_members add constraint fixture_erasure_group_member_fk foreign key(user_id) references auth.users(id) on delete cascade not valid, add constraint fixture_erasure_group_member_parent_fk foreign key(group_id) references public.program_groups(id) on delete cascade not valid;
alter table public.program_group_posts add constraint fixture_erasure_group_post_parent_fk foreign key(group_id) references public.program_groups(id) on delete cascade not valid;
alter table public.program_group_results add constraint fixture_erasure_group_result_owner_fk foreign key(user_id) references auth.users(id) on delete cascade not valid, add constraint fixture_erasure_group_result_post_fk foreign key(post_id) references public.program_group_posts(id) on delete cascade not valid;
alter table public.shared_sessions add constraint fixture_erasure_session_host_fk foreign key(host_user_id) references auth.users(id) on delete cascade not valid;
alter table public.session_participants add constraint fixture_erasure_participant_owner_fk foreign key(user_id) references auth.users(id) on delete cascade not valid, add constraint fixture_erasure_participant_session_fk foreign key(session_id) references public.shared_sessions(id) on delete cascade not valid;
alter table public.session_results add constraint fixture_erasure_result_owner_fk foreign key(user_id) references auth.users(id) on delete cascade not valid, add constraint fixture_erasure_result_session_fk foreign key(session_id) references public.shared_sessions(id) on delete cascade not valid;
-- Refresh the historical moderation fixture to the observed P3.2/P3.7
-- report shape. Existing FK and block-table constraints already match.
-- Run only after the prior legacy ACL/feature acceptance, in unlinked CI.
alter table public.workset_content_reports
 drop constraint workset_content_reports_content_kind_check,
 drop constraint workset_content_reports_status_check,
 add constraint workset_content_reports_content_kind_check check
  (content_kind in ('message','community_post','user') and
   (content_kind <> 'user' or (content_id=reported_user_id and evidence=''))),
 add constraint workset_content_reports_status_check check
  ((content_kind='user' and status in ('pending','dismissed','reviewed')) or
   (content_kind in ('message','community_post') and status in ('pending','dismissed','removed'))),
 add column admin_email_requested_at timestamptz,
 add column admin_email_claimed_at timestamptz,
 add column admin_email_claim_id uuid,
 add column admin_email_sent_at timestamptz;
alter table public.workset_content_reports alter column admin_email_requested_at set default now();
alter table public.workset_content_reports
 add constraint workset_report_alert_claim_valid check
  (admin_email_claim_id is null or (admin_email_claimed_at is not null and admin_email_sent_at is null and admin_email_requested_at is not null)),
 add constraint workset_report_alert_sent_valid check
  (admin_email_sent_at is null or (admin_email_requested_at is not null and admin_email_claim_id is null));
-- Confirm the exact current moderation FK graph; never relax a fixture FK
-- merely to make Auth erasure pass.
do $moderation_fk$
declare e record;
begin
 for e in select * from (values
 ('public.workset_content_reports','reporter_user_id','auth.users','c'),
 ('public.workset_content_reports','reported_user_id','auth.users','c'),
 ('public.workset_content_reports','resolved_by','auth.users','n'),
 ('public.workset_user_blocks','blocker_user_id','auth.users','c'),
 ('public.workset_user_blocks','blocked_user_id','auth.users','c'),
 ('workset_moderation_private.social_restrictions','user_id','auth.users','c'),
 ('workset_moderation_private.social_restrictions','imposed_by','auth.users','n'),
 ('workset_moderation_private.social_restrictions','report_id','public.workset_content_reports','n')
 ) v(table_name,column_name,parent_name,delete_action) loop
  if not exists(select 1 from pg_constraint f join pg_attribute a on a.attrelid=f.conrelid and a.attnum=f.conkey[1]
   where f.contype='f' and f.conrelid=to_regclass(e.table_name) and cardinality(f.conkey)=1
   and a.attname=e.column_name and f.confrelid=to_regclass(e.parent_name) and f.confdeltype::text=e.delete_action)
  then raise exception 'Moderation FK drift: %.%',e.table_name,e.column_name;end if;
 end loop;
end $moderation_fk$;
-- Hydration CAS uses actual authenticated PostgREST; replace only the
-- previously empty ACL-test placeholder with the observed live shape.
alter table public.hydration_entries
 alter column id set default gen_random_uuid(),
 add column user_id uuid not null references auth.users(id) on delete cascade,
 add column entry_date date not null,
 add column amount_oz numeric not null,
 add column created_at timestamptz not null default now(),
 add column updated_at timestamptz not null default now(),
 add column deleted_at timestamptz;
grant select,insert,update,delete on public.hydration_entries to authenticated;
create policy hydration_entries_owner on public.hydration_entries for all to authenticated
 using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy workset_active_account_gate on public.hydration_entries as restrictive for all to authenticated
 using((select workset_deletion_gate.current_account_active())) with check((select workset_deletion_gate.current_account_active()));
-- Upload via real Storage API as guest. Exact local test bucket, owner folder
-- and active account gate. Never use SQL to delete Storage metadata.
insert into storage.buckets(id,name,public) values('workoutboard-progress','workoutboard-progress',false);
grant insert on storage.objects to authenticated;
create policy local_erasure_fixture_upload on storage.objects for insert to authenticated
 with check(bucket_id='workoutboard-progress' and split_part(name,'/',1)=auth.uid()::text and (select workset_deletion_gate.current_account_active()));
create trigger workset_guard_canonical_hard_delete before delete on auth.users
 for each row execute function workset_deletion_private.guard_canonical_hard_delete();
-- The previous least-privilege fixture deliberately preserves historical
-- service_role DELETE grants. The current production catalog (Dec 28)
-- denies SELECT/INSERT/UPDATE/DELETE on these five worker-related tables.
-- Match that observed row-DML boundary here, AFTER the earlier ACL tests.
-- No change to production or to earlier fixture expectations; no extra grants.
revoke select,insert,update,delete on public.workset_chats,public.workset_chat_members,public.workset_chat_messages,public.program_groups,public.one_rep_max_history from service_role;
-- Test-only grants on the two exact functions, never on private tables.
-- Name each unexpected permission rather than hide the failing predicate.
do $acl$
declare role_name text; signature text; table_name text; privilege_name text;
begin
 foreach role_name in array array['anon','authenticated','service_role'] loop
  foreach signature in array array['public.workset_erasure_worker_dispatch(text,uuid,uuid)','workset_deletion_private.worker_dispatch(text,uuid,uuid)'] loop
   if has_function_privilege(role_name,signature,'execute') then
    raise exception 'Unexpected pre-grant EXECUTE: % on %',role_name,signature;
   end if;
  end loop;
 end loop;
 foreach table_name in array array['workset_deletion_private.requests','public.workset_chats','public.workset_chat_members','public.workset_chat_messages','public.program_groups','public.one_rep_max_history'] loop
  foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE'] loop
   if has_table_privilege('service_role',table_name,privilege_name) then
    raise exception 'Unexpected pre-grant table access: service_role % on %',privilege_name,table_name;
   end if;
  end loop;
 end loop;
end $acl$;
grant execute on function workset_deletion_private.worker_dispatch(text,uuid,uuid) to service_role;
grant execute on function public.workset_erasure_worker_dispatch(text,uuid,uuid) to service_role;
-- Assert the exact post-grant boundary, not merely successful GRANT.
do $post_acl$
declare table_name text; privilege_name text; signature text; role_name text;
begin
 foreach signature in array array['public.workset_erasure_worker_dispatch(text,uuid,uuid)','workset_deletion_private.worker_dispatch(text,uuid,uuid)'] loop
  if not has_function_privilege('service_role',signature,'execute') then raise exception 'Service dispatcher unavailable: %',signature;end if;
  foreach role_name in array array['anon','authenticated'] loop
   if has_function_privilege(role_name,signature,'execute') then raise exception 'Unexpected dispatcher access: % on %',role_name,signature;end if;
  end loop;
 end loop;
 foreach table_name in array array['workset_deletion_private.requests','public.workset_chats','public.workset_chat_members','public.workset_chat_messages','public.program_groups','public.one_rep_max_history'] loop
  foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE'] loop
   if has_table_privilege('service_role',table_name,privilege_name) then raise exception 'Worker grant exposed table access: % on %',privilege_name,table_name;end if;
  end loop;
 end loop;
end $post_acl$;
-- Exact server-only grants for the request and notification path, CI ONLY.
do $request_acl$
declare signature text; role_name text; table_name text; privilege_name text;
begin
 foreach signature in array array['public.workset_deletion_session_valid(uuid,uuid)','public.workset_deletion_allow_attempt(uuid,uuid)','public.workset_deletion_request_for_session(uuid,uuid,text)','public.workset_claim_deletion_notice()','public.workset_finish_deletion_notice(uuid,uuid,text)','public.workset_guest_deletion_dispatch(uuid,uuid,text,text)','workset_deletion_private.guest_dispatch(uuid,uuid,text,text)'] loop
  foreach role_name in array array['anon','authenticated','service_role'] loop
   if has_function_privilege(role_name,signature,'execute') then raise exception 'Unexpected pre-grant request/notice access: % on %',role_name,signature;end if;
  end loop;
 end loop;
end $request_acl$;
grant execute on function public.workset_deletion_session_valid(uuid,uuid) to service_role;
grant execute on function public.workset_deletion_allow_attempt(uuid,uuid) to service_role;
grant execute on function public.workset_deletion_request_for_session(uuid,uuid,text) to service_role;
grant execute on function public.workset_claim_deletion_notice() to service_role;
grant execute on function public.workset_finish_deletion_notice(uuid,uuid,text) to service_role;
grant execute on function public.workset_guest_deletion_dispatch(uuid,uuid,text,text) to service_role;
grant execute on function workset_deletion_private.guest_dispatch(uuid,uuid,text,text) to service_role;
do $request_post$
declare signature text; role_name text; table_name text; privilege_name text;
begin
 foreach signature in array array['public.workset_deletion_session_valid(uuid,uuid)','public.workset_deletion_allow_attempt(uuid,uuid)','public.workset_deletion_request_for_session(uuid,uuid,text)','public.workset_claim_deletion_notice()','public.workset_finish_deletion_notice(uuid,uuid,text)','public.workset_guest_deletion_dispatch(uuid,uuid,text,text)','workset_deletion_private.guest_dispatch(uuid,uuid,text,text)'] loop
  if not has_function_privilege('service_role',signature,'execute') then raise exception 'Missing server-only function %',signature;end if;
  foreach role_name in array array['anon','authenticated'] loop
   if has_function_privilege(role_name,signature,'execute') then raise exception 'Client request/notice access: % on %',role_name,signature;end if;
  end loop;
 end loop;
 foreach table_name in array array['workset_deletion_private.requests','workset_deletion_private.guest_confirmation','workset_deletion_private.reauth_attempts','workset_deletion_private.completion_notices'] loop
  foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE'] loop
   if has_table_privilege('service_role',table_name,privilege_name) then raise exception 'Unexpected direct private table access: % on %',privilege_name,table_name;end if;
  end loop;
 end loop;
end $request_post$;
-- Exact CI-only client grants for device receipt proof. No worker capability.
do $receipt_acl$
declare signature text; role_name text;
begin
 foreach signature in array array['public.workset_register_device_erasure_receipt(text,uuid)','public.workset_check_device_erasure_receipt(text)','public.workset_prune_device_erasure_receipts()'] loop
  foreach role_name in array array['anon','authenticated','service_role'] loop
   if has_function_privilege(role_name,signature,'execute') then raise exception 'Unexpected receipt pre-grant: % on %',role_name,signature;end if;
  end loop;
 end loop;
end $receipt_acl$;
grant execute on function public.workset_register_device_erasure_receipt(text,uuid) to authenticated;
grant execute on function public.workset_check_device_erasure_receipt(text) to anon;
do $receipt_post$
begin
 if not has_function_privilege('authenticated','public.workset_register_device_erasure_receipt(text,uuid)','execute')
 or not has_function_privilege('anon','public.workset_check_device_erasure_receipt(text)','execute')
 or has_function_privilege('anon','public.workset_register_device_erasure_receipt(text,uuid)','execute')
 or has_function_privilege('authenticated','public.workset_check_device_erasure_receipt(text)','execute')
 or has_function_privilege('service_role','public.workset_register_device_erasure_receipt(text,uuid)','execute')
 or has_function_privilege('service_role','public.workset_check_device_erasure_receipt(text)','execute')
 or has_table_privilege('anon','workset_deletion_private.device_erasure_receipts','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','workset_deletion_private.device_erasure_receipts','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('service_role','workset_deletion_private.device_erasure_receipts','SELECT,INSERT,UPDATE,DELETE')
 then raise exception 'Unexpected device receipt boundary';end if;
end $receipt_post$;
notify pgrst,'reload schema';
commit;
