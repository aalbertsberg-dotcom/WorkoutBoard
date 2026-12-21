\set ON_ERROR_STOP on
-- Only on the disposable reconciliation stack, after legacy/username tests.
-- Recreate production's remaining community INSERT/UPDATE grants and policies,
-- full relevant columns and unique conflict target (fixture previously SELECT-only).
alter table public.community_activity add column activity_date date,add column created_at timestamptz default now();
alter table public.community_activity add unique(training_session_id);
grant insert,update,delete on public.community_activity to authenticated;
create policy community_activity_insert on public.community_activity for insert to authenticated
with check (user_id=auth.uid() and exists(select 1 from public.profiles where profiles.id=auth.uid() and profiles.community_opt_in=true));
create policy community_activity_update on public.community_activity for update to authenticated
using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy community_activity_delete on public.community_activity for delete to authenticated using(user_id=auth.uid());
-- Independent synthetic actors, not the expired/blocked prior fixture actors.
insert into auth.users(id,email,is_anonymous,email_confirmed_at) values
 ('50000000-0000-4000-8000-000000000001','community-a@example.invalid',false,now()),
 ('50000000-0000-4000-8000-000000000002','community-b@example.invalid',false,now()),
 ('50000000-0000-4000-8000-000000000003',null,true,null),
 ('50000000-0000-4000-8000-000000000004','community-unverified@example.invalid',false,null);
insert into auth.sessions(id,user_id) select ('60000000-0000-4000-8000-00000000000'||right(id::text,1))::uuid,id from auth.users where id::text like '50000000-0000-4000-8000-00000000000%';
insert into public.profiles(id,display_name,community_opt_in) select id,'Synthetic member',true from auth.users where id::text like '50000000-0000-4000-8000-00000000000%' and right(id::text,1) in ('1','2');
insert into public.profiles(id,display_name,community_opt_in) select id,'Synthetic private',false from auth.users where id::text like '50000000-0000-4000-8000-00000000000%' and right(id::text,1) in ('3','4');
create function public.fixture_community_login(n int,guest boolean default false) returns void language plpgsql set search_path='' as $$
begin
 perform set_config('request.jwt.claim.sub','50000000-0000-4000-8000-00000000000'||n,false);
 perform set_config('request.jwt.claims',jsonb_build_object('sub','50000000-0000-4000-8000-00000000000'||n,'session_id','60000000-0000-4000-8000-00000000000'||n,'is_anonymous',guest,'role','authenticated')::text,false);
 perform set_config('request.path','/community_activity',false);
end$$;
grant execute on function public.fixture_community_login(int,boolean) to authenticated;
set role authenticated;
select public.fixture_community_login(1);
do $$begin
 begin
  insert into public.community_activity(user_id,training_session_id,title,display_name,activity_date,summary)
   values(auth.uid(),'70000000-0000-4000-8000-000000000001','Fixture strength','Member',current_date,'{"sets":15,"volume":4800}')
   on conflict(training_session_id) do nothing;
  raise exception 'Original RLS failure not reproduced';
 exception when insufficient_privilege then
  if position('workset_community_opt_in_visibility' in sqlerrm)=0 then raise;end if;
  raise notice 'REPRODUCED original visibility-policy INSERT failure';
 end;
end$$;
reset role;
\ir ../../docs/release-review/community-publication-visibility-candidate.sql
begin;
set role authenticated;
select public.fixture_community_login(1);
insert into public.community_activity(user_id,training_session_id,title,display_name,activity_date,summary)
 values(auth.uid(),'70000000-0000-4000-8000-000000000001','Fixture strength','Member',current_date,'{"sets":15,"volume":4800}')
 on conflict(training_session_id) do nothing;
insert into public.community_activity(user_id,training_session_id,title,display_name,activity_date,summary)
 values(auth.uid(),'70000000-0000-4000-8000-000000000001','Duplicate must not overwrite','Member',current_date,'{}')
 on conflict(training_session_id) do nothing;
do $$begin
 if (select count(*) from public.community_activity where training_session_id='70000000-0000-4000-8000-000000000001')<>1 or not exists(select 1 from public.community_activity where training_session_id='70000000-0000-4000-8000-000000000001' and title='Fixture strength') then raise exception 'Insert/dedupe failed';end if;
 begin insert into public.community_activity(user_id,training_session_id,title,display_name,summary) values('50000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000009','Forged','Member','{}') on conflict(training_session_id) do nothing;raise exception 'Foreign author insert allowed';exception when insufficient_privilege then null;end;
end$$;
select public.fixture_community_login(2);
do $$begin
 if not exists(select 1 from public.community_activity where training_session_id='70000000-0000-4000-8000-000000000001') then raise exception 'B cannot see post';end if;
 if not public.workset_set_user_block('50000000-0000-4000-8000-000000000001',true,auth.uid(),'Fixture peer') then raise exception 'Block failed';end if;
 if exists(select 1 from public.community_activity where training_session_id='70000000-0000-4000-8000-000000000001') then raise exception 'Blocked post exposed';end if;
 if public.workset_set_user_block('50000000-0000-4000-8000-000000000001',false,auth.uid(),'Fixture peer') is distinct from false then raise exception 'Unblock state incorrect';end if;
 if not exists(select 1 from public.community_activity where training_session_id='70000000-0000-4000-8000-000000000001') then raise exception 'Unblocked post not restored';end if;
end$$;
select public.fixture_community_login(3,true);
do $$begin
 if exists(select 1 from public.community_activity) then raise exception 'Guest can read';end if;
 begin insert into public.community_activity(user_id,training_session_id,title,display_name,summary) values(auth.uid(),'70000000-0000-4000-8000-000000000003','Guest','Member','{}') on conflict(training_session_id) do nothing;raise exception 'Guest insert allowed';exception when insufficient_privilege then null;end;
end$$;
select public.fixture_community_login(4);
do $$begin
 if exists(select 1 from public.community_activity) then raise exception 'Unverified can read';end if;
 begin insert into public.community_activity(user_id,training_session_id,title,display_name,summary) values(auth.uid(),'70000000-0000-4000-8000-000000000004','Unverified','Member','{}') on conflict(training_session_id) do nothing;raise exception 'Unverified insert allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.profiles set community_opt_in=false where id='50000000-0000-4000-8000-000000000001';
set role authenticated;
select public.fixture_community_login(1);
do $$begin
 if not exists(select 1 from public.community_activity where training_session_id='70000000-0000-4000-8000-000000000001') then raise exception 'Own management visibility changed';end if;
 begin insert into public.community_activity(user_id,training_session_id,title,display_name,summary) values(auth.uid(),'70000000-0000-4000-8000-000000000005','Opted out','Member','{}') on conflict(training_session_id) do nothing;raise exception 'Opt-out insert allowed';exception when insufficient_privilege then null;end;
end$$;
select public.fixture_community_login(2);
do $$begin
 if exists(select 1 from public.community_activity where training_session_id='70000000-0000-4000-8000-000000000001') then raise exception 'Opted-out author visible to B';end if;
end$$;
reset role;
update auth.sessions set not_after=now()-interval '1 minute' where user_id='50000000-0000-4000-8000-000000000002';
set role authenticated;
select public.fixture_community_login(2);
do $$begin
 if exists(select 1 from public.community_activity) then raise exception 'Expired session read';end if;
 begin insert into public.community_activity(user_id,training_session_id,title,display_name,summary) values(auth.uid(),'70000000-0000-4000-8000-000000000006','Expired','Member','{}') on conflict(training_session_id) do nothing;raise exception 'Expired insert allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback;
\echo 'PASS visibility policy repair: verified insert, duplicate no-op, peer read, block, opt-out, guest/unverified/stale session and foreign owner denial'
