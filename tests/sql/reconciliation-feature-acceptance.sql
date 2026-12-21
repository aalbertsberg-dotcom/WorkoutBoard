\set ON_ERROR_STOP on
-- Run ONLY after reconciliation-feature-fixture.sql in disposable CI.
-- These are synthetic Auth rows for SQL role/claim tests, not provider signups.
insert into auth.users(id,email,is_anonymous,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','one@example.invalid',false,now()),
 ('10000000-0000-4000-8000-000000000002','two@example.invalid',false,now()),
 ('10000000-0000-4000-8000-000000000003','admin@example.invalid',false,now()),
 ('10000000-0000-4000-8000-000000000004',null,true,null),
 ('10000000-0000-4000-8000-000000000005','five@example.invalid',false,now());
insert into auth.sessions(id,user_id) select ('20000000-0000-4000-8000-00000000000'||right(id::text,1))::uuid,id from auth.users where id::text like '10000000-0000-4000-8000-00000000000%';
insert into public.admin_users values('10000000-0000-4000-8000-000000000003');
insert into public.profiles(id,display_name) select id,'Fixture member' from auth.users where id::text like '10000000-0000-4000-8000-00000000000%';
create function public.reconciliation_fixture_login(n int,guest boolean default false) returns void language plpgsql set search_path='' as $$
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-00000000000'||n,false);
 perform set_config('request.jwt.claims',jsonb_build_object('sub','10000000-0000-4000-8000-00000000000'||n,'session_id','20000000-0000-4000-8000-00000000000'||n,'is_anonymous',guest,'role','authenticated')::text,false);
 perform set_config('request.path','/workset_wod_templates',false);
end$$;
revoke all on function public.reconciliation_fixture_login(int,boolean) from public,anon,authenticated,service_role;
grant execute on function public.reconciliation_fixture_login(int,boolean) to authenticated;
-- ACL assertions include inherited/default permissions, not just policy rows.
do $$declare t text; r text; p text; f record;begin
 foreach t in array array['public.workset_wod_templates','public.workset_wod_reports','workset_username_private.handles'] loop
  if not (select relrowsecurity from pg_class where oid=t::regclass) then raise exception 'RLS disabled: %',t;end if;
  foreach r in array array['anon','service_role'] loop
   if has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE,REFERENCES') or has_table_privilege(r,t,'DELETE,TRUNCATE,TRIGGER') then raise exception 'Unexpected table access % / %',r,t;end if;
  end loop;
 end loop;
 foreach t in array array['public.workset_wod_templates','public.workset_wod_reports','public.workset_friendships','workset_username_private.handles'] loop
  foreach r in array array['anon','authenticated','service_role'] loop
   if has_table_privilege(r,t,'TRUNCATE,REFERENCES,TRIGGER') then raise exception 'Non-row privileges retained: % %',r,t;end if;
   if current_setting('server_version_num')::int>=170000 then
    if has_table_privilege(r,t,'MAINTAIN') then raise exception 'MAINTAIN retained: % %',r,t;end if;
   end if;
  end loop;
 end loop;
 if not has_table_privilege('authenticated','public.workset_friendships','SELECT') or has_table_privilege('authenticated','public.workset_friendships','INSERT,UPDATE,DELETE') then raise exception 'Friendship row grants changed';end if;
 if has_any_column_privilege('authenticated','workset_username_private.handles','SELECT,INSERT,UPDATE,REFERENCES') or has_table_privilege('authenticated','workset_username_private.handles','DELETE') then raise exception 'Handle table exposed';end if;
 if not has_column_privilege('authenticated','public.workset_wod_templates','status','UPDATE') or has_column_privilege('authenticated','public.workset_wod_templates','title','UPDATE') or has_column_privilege('authenticated','public.workset_wod_templates','reviewed_at','INSERT') then raise exception 'Template column grants incorrect';end if;
 if has_table_privilege('authenticated','public.workset_wod_reports','UPDATE,DELETE') or has_column_privilege('authenticated','public.workset_wod_reports','id','INSERT') then raise exception 'Report grants incorrect';end if;
 if (select count(*) from pg_policy where polrelid='public.workset_wod_templates'::regclass)<>5 or (select count(*) from pg_policy where polrelid='public.workset_wod_reports'::regclass)<>3 then raise exception 'WOD policy inventory changed';end if;
 for f in select p.oid,n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='workset_username_private' or (n.nspname='public' and p.proname in ('workset_username_friend','respond_workset_friend_request')) or (n.nspname='workset_moderation_private' and p.proname in ('wod_visible','guard_wod_template')) loop
  if has_function_privilege('anon',f.oid,'EXECUTE') or has_function_privilege('service_role',f.oid,'EXECUTE') or exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=f.oid and a.grantee=0 and a.privilege_type='EXECUTE') then raise exception 'Unexpected function ACL %',f.proname;end if;
 end loop;
end$$;
\echo 'PASS WOD grants, username registry isolation, friendship non-row revocations, 8 WOD policies'
set role authenticated;
select public.reconciliation_fixture_login(4,true);
select public.workset_require_active_data_request();
insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Guest private','Other',array['10 squats'],'private');
do $$begin
 if (select count(*) from public.workset_wod_templates)<>1 then raise exception 'Guest cannot access own private WOD';end if;
 begin insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Guest public','Other',array['10 squats'],'pending');raise exception 'Guest submitted public WOD';exception when insufficient_privilege then null;end;
 begin perform public.workset_username_friend('claim','guest-sample');raise exception 'Guest claimed handle';exception when insufficient_privilege then null;end;
end$$;
select public.reconciliation_fixture_login(1);
insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Author pending','AMRAP',array['10 squats','8 pushups'],'pending');
do $$begin
 if exists(select 1 from public.workset_wod_templates where title='Guest private') then raise exception 'Guest private template exposed';end if;
 begin insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Forged approval','Other',array['10 squats'],'approved');raise exception 'Forged approval';exception when insufficient_privilege then null;end;
 update public.workset_wod_templates set status='approved' where title='Author pending';
 if found then raise exception 'Author approved own template';end if;
 if public.workset_username_friend('claim','alpha')->>'username'<>'alpha' then raise exception 'Claim failed';end if;
end$$;
select public.reconciliation_fixture_login(2);
do $$begin
 if exists(select 1 from public.workset_wod_templates) then raise exception 'Private/pending WOD exposed';end if;
 if public.workset_username_friend('claim','Alpha')->>'status'<>'unavailable' then raise exception 'Duplicate claim accepted';end if;
 if public.workset_username_friend('claim','bravo')->>'username'<>'bravo' then raise exception 'Second claim failed';end if;
 if public.workset_username_friend('lookup','alp')->>'status'<>'unavailable' then raise exception 'Partial match';end if;
 if public.workset_username_friend('lookup','ALPHA')<>jsonb_build_object('status','found','username','alpha') then raise exception 'Exact lookup failed';end if;
 if public.workset_username_friend('send','alpha')->>'status'<>'outgoing' or public.workset_username_friend('send','alpha')->>'status'<>'outgoing' then raise exception 'Send duplicate failed';end if;
 if (select count(*) from public.workset_friendships)<>1 then raise exception 'Duplicate friendship';end if;
 begin perform public.respond_workset_friend_request((select id from public.workset_friendships),'accepted');raise exception 'Sender approved';exception when insufficient_privilege then null;end;
end$$;
select public.reconciliation_fixture_login(3);
update public.workset_wod_templates set status='approved' where title='Author pending';
do $$begin
 if not exists(select 1 from public.workset_wod_templates where title='Author pending' and status='approved' and reviewed_at is not null) then raise exception 'Admin approval failed';end if;
 begin update public.workset_wod_templates set title='Edited by reviewer' where title='Author pending';raise exception 'Review edited workout';exception when insufficient_privilege then null;end;
end$$;
select public.reconciliation_fixture_login(1);
do $$begin
 if public.workset_username_friend('send','bravo')->>'status'<>'incoming' then raise exception 'Crossing request autoaccepted';end if;
 if public.respond_workset_friend_request((select id from public.workset_friendships),'accepted')<>'accepted' then raise exception 'Recipient accept failed';end if;
end$$;
select public.reconciliation_fixture_login(2);
do $$begin
 if not exists(select 1 from public.workset_wod_templates where title='Author pending' and status='approved') then raise exception 'Approved template unavailable';end if;
 insert into public.workset_wod_reports(template_id,reporter_user_id,reason) select id,auth.uid(),'unsafe' from public.workset_wod_templates where title='Author pending';
 if (select count(*) from public.workset_wod_reports)<>1 then raise exception 'Reporter cannot see report';end if;
 if not public.workset_set_user_block('10000000-0000-4000-8000-000000000001',true,auth.uid(),'Fixture peer') then raise exception 'Block failed';end if;
 if exists(select 1 from public.workset_wod_templates where title='Author pending') then raise exception 'Blocked WOD visible';end if;
 if public.workset_username_friend('lookup','alpha')->>'status'<>'unavailable' then raise exception 'Blocked username visible';end if;
end$$;
select public.reconciliation_fixture_login(4,true);
do $$begin
 if exists(select 1 from public.workset_wod_templates where status='approved') or exists(select 1 from public.workset_wod_reports) then raise exception 'Guest social exposure';end if;
end$$;
reset role;
update auth.sessions set not_after=now()-interval '1 minute' where user_id='10000000-0000-4000-8000-000000000001';
set role authenticated;
select public.reconciliation_fixture_login(1);
do $$begin
 if exists(select 1 from public.workset_wod_templates) then raise exception 'Stale session read WOD';end if;
 begin perform public.workset_username_friend('mine');raise exception 'Stale username session accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
\echo 'PASS guest/private isolation, explicit review, reporting/blocking, exact usernames and stale sessions'
-- Assert the canonical 18 public + five private function definitions and no activation.
do $$declare f record; r text; n int;begin
 for f in select p.oid,n.nspname,p.proname,p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname ~ '^workset_(deletion|erasure|authorize_final_erasure|prepare_shared_erasure|scrub_erasure|capture_deletion|complete_deletion|claim_deletion|finish_deletion|register_device_erasure|check_device_erasure|prune_device_erasure|verify_erasure)') or (n.nspname='workset_private' and p.proname in ('account_deletion_dependencies','assert_no_shared_deletion_loss','transfer_departing_group')) or (n.nspname='workset_deletion_private' and p.proname in ('assert_final_erasure_ready','guard_canonical_hard_delete')) loop
  foreach r in array array['anon','authenticated','service_role'] loop
   if has_function_privilege(r,f.oid,'EXECUTE') then raise exception 'Deletion executable % %',r,f.proname;end if;
  end loop;
  if exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=f.oid and a.grantee=0 and a.privilege_type='EXECUTE') then raise exception 'PUBLIC deletion execute';end if;
 end loop;
 select count(*) into n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname ~ '^workset_(deletion|erasure|authorize_final_erasure|prepare_shared_erasure|scrub_erasure|capture_deletion|complete_deletion|claim_deletion|finish_deletion|register_device_erasure|check_device_erasure|prune_device_erasure|verify_erasure)' and not p.prosecdef;
 if n<>5 then raise exception 'Expected five INVOKER functions, found %',n;end if;
 select count(*) into n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname ~ '^workset_(deletion|erasure|authorize_final_erasure|prepare_shared_erasure|scrub_erasure|capture_deletion|complete_deletion|claim_deletion|finish_deletion|register_device_erasure|check_device_erasure|prune_device_erasure|verify_erasure)' and p.prosecdef;
 if n<>13 then raise exception 'Expected 13 DEFINER functions, found %',n;end if;
 if exists(select 1 from pg_trigger t where t.tgrelid='auth.users'::regclass and not t.tgisinternal and (t.tgtype & 8)=8) then raise exception 'Unexpected hard-delete trigger';end if;
 if exists(select 1 from workset_deletion_private.requests) or exists(select 1 from workset_deletion_private.completion_notices) or exists(select 1 from workset_deletion_private.final_erasure_authorizations) then raise exception 'Deletion state changed';end if;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='workset_deletion_private' and c.relkind='r' and c.relrowsecurity)<>5 then raise exception 'Dormant table RLS mismatch';end if;
end$$;
\echo 'PASS dormant deletion: 18/18 RPCs (5 INVOKER, 13 DEFINER), five private helpers, empty lifecycle; no Auth deletion trigger'
