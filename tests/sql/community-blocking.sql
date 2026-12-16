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
