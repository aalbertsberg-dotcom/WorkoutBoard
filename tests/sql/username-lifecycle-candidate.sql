\set ON_ERROR_STOP on
-- Run after reconciled schema + legacy acceptance in a fresh disposable stack.
\ir ../../docs/release-review/username-lifecycle-candidate.sql
begin;
insert into auth.users(id,email,is_anonymous,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000006','synthetic-six@example.invalid',false,now()),
 ('10000000-0000-4000-8000-000000000007','synthetic-seven@example.invalid',false,now()),
 ('10000000-0000-4000-8000-000000000008',null,true,null),
 ('10000000-0000-4000-8000-000000000009','synthetic-nine@example.invalid',false,now());
insert into auth.sessions(id,user_id) select ('20000000-0000-4000-8000-00000000000'||right(id::text,1))::uuid,id from auth.users where id::text like '10000000-0000-4000-8000-00000000000%' and right(id::text,1) in ('6','7','8','9');
insert into public.profiles(id,display_name) select id,'Synthetic test member' from auth.users where id::text like '10000000-0000-4000-8000-00000000000%' and right(id::text,1) in ('6','7','8','9');
insert into workset_username_private.handles(user_id,username) values('10000000-0000-4000-8000-000000000009','existing-synthetic');
set role authenticated;
select public.reconciliation_fixture_login(6);
do $$declare initial text; a jsonb;begin
 a:=public.workset_username_friend('ensure',null);
 initial:=a->>'username';
 if a->>'status'<>'ok' or initial !~ '^member-[0-9a-f]{16}$' then raise exception 'Default not opaque';end if;
 if public.workset_username_friend('ensure',null)<>a then raise exception 'Provision not idempotent';end if;
 if public.workset_username_friend('claim','different-name')->>'status'<>'already_claimed' then raise exception 'Legacy claim mismatch accepted';end if;
 if public.workset_username_friend('claim',initial)->>'username'<>initial then raise exception 'Legacy same-name retry failed';end if;
 if public.workset_username_change('existing-synthetic',initial,auth.uid())->>'status'<>'conflict' then raise exception 'Taken name accepted';end if;
 if public.workset_username_change('guest-reserved',initial,auth.uid())->>'status'<>'invalid' then raise exception 'Reserved name accepted';end if;
 if public.workset_username_change('six@example.invalid',initial,auth.uid())->>'status'<>'invalid' then raise exception 'Email handle accepted';end if;
 if public.workset_username_change('owner-six','wrong-old',auth.uid())->>'status'<>'stale' then raise exception 'Stale change accepted';end if;
 begin perform public.workset_username_change('owner-six',initial,'10000000-0000-4000-8000-000000000007');raise exception 'Wrong account accepted';exception when insufficient_privilege then null;end;
 if public.workset_username_friend('ensure',null)->>'username'<>initial then raise exception 'Rejected change altered name';end if;
 if public.workset_username_change(' @Owner-Six ',initial,auth.uid())<>jsonb_build_object('status','changed','username','owner-six') then raise exception 'Exact change failed';end if;
 if public.workset_username_change('owner-six',initial,auth.uid())->>'status'<>'changed' then raise exception 'Same name retry failed';end if;
 if public.workset_username_change('another-name','owner-six',auth.uid())->>'status'<>'change_rate_limited' then raise exception 'Cooldown absent';end if;
end$$;
select public.reconciliation_fixture_login(7);
do $$declare initial text;begin
 initial:=public.workset_username_friend('ensure',null)->>'username';
 if initial !~ '^member-[0-9a-f]{16}$' then raise exception 'Second default failed';end if;
 if public.workset_username_change('owner-six',initial,auth.uid())->>'status'<>'conflict' then raise exception 'Taken name accepted';end if;
 if public.workset_username_friend('lookup','Owner-Six')->>'status'<>'found' then raise exception 'Exact lookup failed';end if;
 if public.workset_username_friend('lookup','owner-si')->>'status'<>'unavailable' then raise exception 'Partial lookup matched';end if;
 if public.workset_username_friend('send','owner-six')->>'status'<>'outgoing' then raise exception 'Request failed';end if;
 if public.workset_username_friend('send','owner-six')->>'status'<>'outgoing' or (select count(*) from public.workset_friendships)<>1 then raise exception 'Duplicate request';end if;
end$$;
reset role;
-- Advance only the fixture cooldown, then rename with a pending request.
update workset_username_private.handles set changed_at=now()-interval '6 minutes' where username='owner-six';
set role authenticated;
select public.reconciliation_fixture_login(6);
do $$declare req uuid;begin
 select id into req from public.workset_friendships where status='pending';
 if req is null then raise exception 'Missing pending request';end if;
 if public.workset_username_change('renamed-six','owner-six',auth.uid())->>'username'<>'renamed-six' then raise exception 'Second rename failed';end if;
 if public.respond_workset_friend_request(req,'accepted')<>'accepted' then raise exception 'Pending request lost on rename';end if;
end$$;
select public.reconciliation_fixture_login(7);
do $$declare initial text;begin
 initial:=public.workset_username_friend('ensure',null)->>'username';
 if public.workset_username_friend('lookup','owner-six')->>'status'<>'unavailable' then raise exception 'Old alias still resolves';end if;
 if public.workset_username_change('owner-six',initial,auth.uid())->>'status'<>'conflict' then raise exception 'Retired name reused';end if;
 if public.workset_username_friend('send','renamed-six')->>'status'<>'accepted' or (select count(*) from public.workset_friendships)<>1 then raise exception 'Accepted friendship changed';end if;
end$$;
select public.reconciliation_fixture_login(9);
do $$begin
 if public.workset_username_friend('ensure',null)->>'username'<>'existing-synthetic' then raise exception 'Existing handle overwritten';end if;
end$$;
select public.reconciliation_fixture_login(8,true);
do $$begin
 begin perform public.workset_username_friend('ensure',null);raise exception 'Guest provisioned';exception when insufficient_privilege then null;end;
 begin perform public.workset_username_change('guest-change','old-name',auth.uid());raise exception 'Guest renamed';exception when insufficient_privilege then null;end;
 begin perform public.workset_username_friend('lookup','renamed-six');raise exception 'Guest searched';exception when insufficient_privilege then null;end;
end$$;
reset role;
update auth.users set is_anonymous=false,email='upgraded-eight@example.invalid',email_confirmed_at=now() where id='10000000-0000-4000-8000-000000000008';
set role authenticated;
select public.reconciliation_fixture_login(8,true);
do $$begin
 begin perform public.workset_username_friend('ensure',null);raise exception 'Stale guest claims accepted';exception when insufficient_privilege then null;end;
end$$;
select public.reconciliation_fixture_login(8,false);
do $$begin
 if public.workset_username_friend('ensure',null)->>'username' !~ '^member-[0-9a-f]{16}$' then raise exception 'Verified upgrade not provisioned';end if;
end$$;
reset role;
do $$declare r text;begin
 foreach r in array array['anon','authenticated','service_role'] loop
  if has_table_privilege(r,'workset_username_private.retired_handles','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') or has_function_privilege(r,'workset_username_private.ensure_handle()','EXECUTE') then raise exception 'Internal access exposed: %',r;end if;
 end loop;
 if has_function_privilege('anon','public.workset_username_change(text,text,uuid)','EXECUTE') or has_function_privilege('service_role','public.workset_username_change(text,text,uuid)','EXECUTE') or not has_function_privilege('authenticated','public.workset_username_change(text,text,uuid)','EXECUTE') then raise exception 'Change RPC grant mismatch';end if;
 if exists(select 1 from workset_deletion_private.requests) or exists(select 1 from workset_deletion_private.final_erasure_authorizations) then raise exception 'Deletion state changed';end if;
end$$;
rollback;
\echo 'PASS opaque default, exact rename/conflict, existing handles, pending/accepted continuity, retired names, verified upgrade, private ACLs'
