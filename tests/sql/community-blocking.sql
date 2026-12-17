\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.profiles(id uuid primary key,display_name text);
create table public.workset_friendships(requester_user_id uuid,addressee_user_id uuid,status text default 'pending',id uuid primary key default gen_random_uuid(),requester_display_name text,addressee_display_name text,created_at timestamptz default now(),responded_at timestamptz);
create table public.program_group_invites(inviter_user_id uuid,recipient_user_id uuid,status text);
create table public.together_invites(sender_user_id uuid,recipient_user_id uuid,status text);
create table public.workset_chats(id uuid primary key,kind text,created_by uuid,direct_pair text);
create table public.workset_chat_members(chat_id uuid,user_id uuid);
create table public.workset_chat_messages(id uuid primary key,chat_id uuid,sender_user_id uuid,body text);
create table public.workset_notifications(actor_user_id uuid,recipient_user_id uuid,body text);
create table public.community_activity(user_id uuid,title text);
-- Deliberately broad fixture policies exercise restrictive AND semantics.
do $$declare t text;begin
 foreach t in array array['workset_friendships','program_group_invites','together_invites','workset_chats','workset_chat_members','workset_chat_messages','workset_notifications','community_activity'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy fixture_read on public.%I for select to authenticated using(true)',t);
 end loop;
end$$;
\ir ../../docs/community-blocking-schema.sql
insert into auth.users values ('00000000-0000-4000-8000-000000000001','a@example.test'),('00000000-0000-4000-8000-000000000002','b@example.test'),('00000000-0000-4000-8000-000000000003','c@example.test');
insert into public.workset_friendships(requester_user_id,addressee_user_id,status) values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','accepted');
insert into public.workset_chats values
 ('00000000-0000-4000-8000-000000000010','direct','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001:00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000020','group','00000000-0000-4000-8000-000000000003',null);
insert into public.workset_chat_members values
 ('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000003');
insert into public.workset_chat_messages values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000002','direct'),
 ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000002','blocked group peer'),
 ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000003','other group peer');
insert into public.community_activity values('00000000-0000-4000-8000-000000000002','blocked post'),('00000000-0000-4000-8000-000000000003','visible post');
insert into public.workset_notifications values('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','old notification');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$declare b uuid:='00000000-0000-4000-8000-000000000002';begin
 if (select count(*) from public.workset_chat_messages)<>3 then raise exception 'Preblock messages missing';end if;
 if not public.workset_set_user_block(b,true,auth.uid(),'Teammate') then raise exception 'Block failed';end if;
 if not public.workset_set_user_block(b,true,auth.uid()) then raise exception 'Block retry failed';end if;
 if (select count(*) from public.workset_user_blocks)<>1 then raise exception 'Duplicate block';end if;
 if (select blocked_display_name from public.workset_user_blocks)<>'Teammate' then raise exception 'Contact label not preserved';end if;
 if exists(select 1 from public.workset_friendships) then raise exception 'Blocked friend visible';end if;
 begin perform public.request_workset_friend_by_email('b@example.test');raise exception 'Existing email friend lookup bypassed block';exception when insufficient_privilege then null;end;
 if (select count(*) from public.workset_chats)<>1 or (select count(*) from public.workset_chat_messages)<>1 then raise exception 'Direct or group visibility wrong';end if;
 if (select count(*) from public.community_activity)<>1 or exists(select 1 from public.workset_notifications) then raise exception 'Feed or notification still visible';end if;
 begin perform public.workset_set_user_block(b,false,b);raise exception 'Wrong owner permitted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin
 if exists(select 1 from public.workset_user_blocks) then raise exception 'Incoming block list exposed';end if;
 if exists(select 1 from public.workset_friendships) then raise exception 'Reverse block not enforced';end if;
 begin perform public.request_workset_friend_by_email('a@example.test');raise exception 'Reverse email block bypass';exception when insufficient_privilege then null;end;
 if public.workset_set_user_block('00000000-0000-4000-8000-000000000001',false,auth.uid()) then raise exception 'Unexpected result';end if;
 if exists(select 1 from public.workset_friendships) then raise exception 'Peer removed another user block';end if;
end$$;
reset role;
-- Simulate legacy SECURITY DEFINER writes (which bypass RLS).
do $$declare a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002';begin
 begin insert into public.workset_friendships(requester_user_id,addressee_user_id,status) values(b,a,'pending');raise exception 'Legacy friend bypass';exception when insufficient_privilege then null;end;
 begin insert into public.program_group_invites values(b,a,'pending');raise exception 'Group invite bypass';exception when insufficient_privilege then null;end;
 begin insert into public.together_invites values(a,b,'pending');raise exception 'Live invite bypass';exception when insufficient_privilege then null;end;
 begin update public.workset_chats set direct_pair=direct_pair where kind='direct';raise exception 'Direct chat reuse bypass';exception when insufficient_privilege then null;end;
 begin insert into public.workset_chat_messages values(gen_random_uuid(),'00000000-0000-4000-8000-000000000010',b,'new direct');raise exception 'Direct send bypass';exception when insufficient_privilege then null;end;
 insert into public.workset_chat_messages values(gen_random_uuid(),'00000000-0000-4000-8000-000000000020',b,'shared group message');
 insert into public.workset_notifications values(b,a,'new notification');
 if (select count(*) from public.workset_notifications)<>1 then raise exception 'Blocked notification was inserted';end if;
end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$begin
 if (select count(*) from public.workset_chat_messages)<>3 then raise exception 'Unrelated group member lost messages';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 if public.workset_set_user_block('00000000-0000-4000-8000-000000000002',false,auth.uid()) then raise exception 'Unblock failed';end if;
 if (select count(*) from public.workset_chat_messages)<>4 or (select count(*) from public.workset_friendships)<>1 then raise exception 'Unblock did not restore preserved history';end if;
 if (select friendship_status from public.request_workset_friend_by_email('b@example.test'))<>'accepted' then raise exception 'Existing friendship not preserved on unblock';end if;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.workset_set_user_block(uuid,boolean,uuid,text)','execute') or has_function_privilege('authenticated','workset_block_private.pair_blocked(uuid,uuid)','execute') then raise exception 'Overbroad function privilege';end if;
end$$;

-- Integrated regression: actual hardening migration over both base schemas,
-- with owner-only profile RLS and a fail-closed synthetic session gate.
alter table public.profiles add column community_opt_in boolean default false;
alter table public.community_activity add column id uuid default gen_random_uuid() primary key;
alter table public.workset_notifications add column kind text, add column related_id uuid;
alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;
create policy fixture_profile_owner on public.profiles for select to authenticated using(id=auth.uid());
create function public.is_workout_admin() returns boolean language sql stable as $$
 select auth.uid()='00000000-0000-4000-8000-000000000003'::uuid
$$;
create schema workset_deletion_gate;
create function workset_deletion_gate.current_account_active() returns boolean language sql stable as $$
 select auth.uid() is not null and coalesce(current_setting('workset.fixture_active',true),'')='yes'
$$;
grant usage on schema workset_deletion_gate to authenticated;
grant execute on function workset_deletion_gate.current_account_active() to authenticated;
\ir ../../docs/community-reporting-schema.sql
\ir ../../docs/community-moderation-enforcement.sql
\ir ../../supabase/staging/community-access-hardening.sql
insert into public.profiles(id,display_name,community_opt_in) values
 ('00000000-0000-4000-8000-000000000001','A',false),
 ('00000000-0000-4000-8000-000000000002','B',true),
 ('00000000-0000-4000-8000-000000000003','C',false);
insert into public.community_activity(id,user_id,title) values
 ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000001','Own post'),
 ('00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000002','Opted-in post'),
 ('00000000-0000-4000-8000-000000000033','00000000-0000-4000-8000-000000000003','Opted-out post');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('workset.fixture_active','yes',false);
do $$declare b uuid:='00000000-0000-4000-8000-000000000002'; r uuid;begin
 if (select count(*) from public.profiles)<>1 then raise exception 'Profile privacy regression';end if;
 if (select count(*) from public.community_activity where id in ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000033'))<>2 then raise exception 'Opt-in visibility mismatch';end if;
 if exists(select 1 from public.community_activity where id='00000000-0000-4000-8000-000000000033') then raise exception 'Opted-out post visible';end if;
 r:=public.workset_report_content('community_post','00000000-0000-4000-8000-000000000032','spam',auth.uid());
 if r is null or exists(select 1 from public.workset_content_reports) then raise exception 'Report receipt or evidence privacy failed';end if;
 begin perform public.workset_report_content('community_post','00000000-0000-4000-8000-000000000033','spam',auth.uid());raise exception 'Hidden post reported';exception when insufficient_privilege then null;end;
 perform public.workset_set_user_block(b,true,auth.uid(),'B');
 if exists(select 1 from public.community_activity where user_id=b) or workset_moderation_private.community_post_visible('00000000-0000-4000-8000-000000000032') then raise exception 'Block visibility bypass';end if;
 perform public.workset_set_user_block(b,false,auth.uid());
 if not exists(select 1 from public.community_activity where id='00000000-0000-4000-8000-000000000032') then raise exception 'Unblock did not restore opted-in post';end if;
end$$;
select set_config('workset.fixture_active','no',false);
do $$begin
 if exists(select 1 from public.community_activity) or exists(select 1 from public.workset_content_reports) or exists(select 1 from public.workset_user_blocks) then raise exception 'Inactive account read bypass';end if;
 begin perform public.workset_set_user_block('00000000-0000-4000-8000-000000000002',true,auth.uid());raise exception 'Inactive account block bypass';exception when insufficient_privilege then null;end;
 begin perform public.workset_report_content('community_post','00000000-0000-4000-8000-000000000032','spam',auth.uid());raise exception 'Inactive account reporting bypass';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','workset_moderation_private.community_post_visible(uuid)','execute') then raise exception 'Anonymous visibility helper access';end if;
end$$;

-- Regression for the canonical erasure worker's exact deleted:<chat-id> sentinel.
-- Fixture-only worker role and lease table; no production Auth manipulation.
create role service_role nologin bypassrls;
create schema workset_deletion_private;
create table workset_deletion_private.requests(account_id uuid primary key,status text,lease_token uuid,lease_until timestamptz);
grant select,update on public.workset_chats to service_role;
\ir ../../supabase/staging/community-erasure-compatibility.sql
begin;
insert into public.workset_user_blocks(blocker_user_id,blocked_user_id) values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
do $$begin
 begin update public.workset_chats set direct_pair='deleted:'||id::text where id='00000000-0000-4000-8000-000000000010';
 raise exception 'Untrusted retirement accepted';exception when insufficient_privilege then null;end;
end$$;
set local role service_role;
do $$begin
 begin update public.workset_chats set direct_pair='deleted:'||id::text where id='00000000-0000-4000-8000-000000000010';
 raise exception 'Worker without live purge accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
insert into workset_deletion_private.requests values
 ('00000000-0000-4000-8000-000000000001','purging',gen_random_uuid(),clock_timestamp()+interval '5 minutes');
set local role service_role;
do $$begin
 begin update public.workset_chats set direct_pair=direct_pair where id='00000000-0000-4000-8000-000000000010';
 raise exception 'Blocked normal chat update accepted';exception when insufficient_privilege then null;end;
 update public.workset_chats set created_by='00000000-0000-4000-8000-000000000002' where id='00000000-0000-4000-8000-000000000010';
 update public.workset_chats set direct_pair='deleted:'||id::text where id='00000000-0000-4000-8000-000000000010';
 if not exists(select 1 from public.workset_chats where id='00000000-0000-4000-8000-000000000010' and direct_pair='deleted:'||id::text and created_by='00000000-0000-4000-8000-000000000002') then raise exception 'Worker did not preserve and retire chat';end if;
end$$;
reset role;
do $$begin
 if not exists(select 1 from public.workset_chat_messages where id='00000000-0000-4000-8000-000000000011') then raise exception 'Surviving message lost';end if;
 begin insert into public.workset_chat_messages values(gen_random_uuid(),'00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000002','Retired conversation');
 raise exception 'Retired message accepted';exception when insufficient_privilege then null;end;
 begin insert into public.workset_chat_members values('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000003');
 raise exception 'Retired member accepted';exception when insufficient_privilege then null;end;
end$$;
rollback;

-- Isolated fixture: account erasure must not leave moderation PII or unrelated blocks.
-- These IDs belong to the synthetic auth.users table created by this test.
do $test$
declare
 a constant uuid := '00000000-0000-4000-8000-000000000001';
 b constant uuid := '00000000-0000-4000-8000-000000000002';
 c constant uuid := '00000000-0000-4000-8000-000000000003';
 r uuid;
 keep_report uuid;
begin
 insert into public.workset_content_reports(reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence,status)
 values(b,a,'community_post',gen_random_uuid(),'spam','Synthetic deletion evidence','removed') returning id into r;
 insert into workset_moderation_private.social_restrictions(user_id,report_id,expires_at,imposed_by)
 values(b,r,now()+interval '1 day',c),(a,r,now()+interval '1 day',c);
 insert into public.workset_user_blocks(blocker_user_id,blocked_user_id)
 values(a,b),(b,c),(a,c);
 insert into public.workset_content_reports(reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence)
 values(a,c,'community_post',gen_random_uuid(),'spam','Independent fixture evidence') returning id into keep_report;
 delete from auth.users where id=b;
 if exists(select 1 from public.workset_content_reports where reporter_user_id=b or reported_user_id=b) then raise exception 'Deleted account report evidence retained';end if;
 if exists(select 1 from public.workset_user_blocks where blocker_user_id=b or blocked_user_id=b) then raise exception 'Deleted account block retained';end if;
 if exists(select 1 from workset_moderation_private.social_restrictions where user_id=b) then raise exception 'Deleted account restriction retained';end if;
 if not exists(select 1 from workset_moderation_private.social_restrictions where user_id=a and report_id is null and expires_at>now()) then raise exception 'Reporter deletion removed a surviving account restriction';end if;
 if not exists(select 1 from public.workset_user_blocks where blocker_user_id=a and blocked_user_id=c) or not exists(select 1 from public.workset_content_reports where id=keep_report) then raise exception 'Independent moderation records lost';end if;
end $test$;
