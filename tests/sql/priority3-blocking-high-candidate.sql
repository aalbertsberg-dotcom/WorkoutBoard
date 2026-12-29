-- Synthetic identities and data only; run after exact catalog fixture AND review candidate.
-- Candidate regression: verified callers retained; blocked and unauthorized operations denied.
-- Each probe is an invoker operation in a subtransaction; roll back even on success.
\set ON_ERROR_STOP on
begin;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid$$;
create function pg_temp.sign_in(n integer, guest boolean default false) returns text language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.uid(n),'session_id',pg_temp.uid(n+1000),'is_anonymous',guest,'role','authenticated')::text,true)
$$;
create temp table probe_results(category text,actor text,probe text,expected text,observed text,sqlstate text,detail text);
grant insert,select on probe_results to authenticated;
create function pg_temp.probe(category text,actor text,label text,expected text,statement text) returns void
language plpgsql security invoker as $$
declare got boolean; observed text; state text; detail text;
begin
 begin
  execute statement into got;
  observed:=case when got is true then 'allowed' else 'false' end;
  raise exception 'Rollback synthetic successful probe' using errcode='PZ001';
 exception when sqlstate 'PZ001' then
  state:='00000'; detail:='completed; probe rolled back';
 when others then
  get stacked diagnostics state=returned_sqlstate,detail=message_text;
  observed:=case when state='42501' or (state='P0001' and detail in ('Authentication required','Sign in required','Member unavailable','No Workset account found for that email')) then 'denied' else 'unexpected_error' end;
 end;
 insert into pg_temp.probe_results values(category,actor,label,expected,observed,state,detail);
end$$;

-- A/B blocked pair, C neutral common group host, verified active control,
-- guest, unverified member, inactive verified member, revoked session, outsider.
insert into auth.users(id,email,is_anonymous,email_confirmed_at)
select pg_temp.uid(n),case when n=5 then null else 'synthetic-'||n||'@example.invalid' end,n=5,
 case when n in (5,6) then null else now() end from generate_series(1,9) n;
insert into auth.sessions(id,user_id,not_after)
select pg_temp.uid(n+1000),pg_temp.uid(n),now()+interval '1 day' from generate_series(1,9) n where n<>8;
insert into workset_deletion_private.requests(account_id,status) values(pg_temp.uid(7),'scheduled');
insert into public.profiles(id,display_name) select pg_temp.uid(n),'Synthetic '||n from generate_series(1,9) n;
insert into public.shared_sessions(id,join_code,host_user_id,program,week,lift,session_note)
values(pg_temp.uid(101),'LIVE-A',pg_temp.uid(1),'Synthetic workout',1,'Bench','Synthetic host note'),
(pg_temp.uid(102),'LIVE-C',pg_temp.uid(3),'Synthetic workout',1,'Bench','Common session'),
(pg_temp.uid(103),'INVITE-C',pg_temp.uid(3),'Synthetic workout',1,'Bench','Invite session'),
(pg_temp.uid(104),'HISTORY-A',pg_temp.uid(1),'Synthetic workout',1,'Bench','Historical shared session');
insert into public.shared_sessions(id,join_code,host_user_id,program,week,lift)
select pg_temp.uid(110+n),'OWN-'||n,pg_temp.uid(n),'Synthetic workout',1,'Bench' from generate_series(4,8) n;
insert into public.session_participants(session_id,user_id,display_name)
values(pg_temp.uid(101),pg_temp.uid(1),'Synthetic A'),
(pg_temp.uid(102),pg_temp.uid(1),'Synthetic A'),(pg_temp.uid(102),pg_temp.uid(2),'Synthetic B'),(pg_temp.uid(102),pg_temp.uid(3),'Synthetic C'),
(pg_temp.uid(103),pg_temp.uid(3),'Synthetic C'),
(pg_temp.uid(104),pg_temp.uid(1),'Synthetic A'),(pg_temp.uid(104),pg_temp.uid(2),'Synthetic B');
insert into public.session_results(session_id,user_id,workout,total_volume)
values(pg_temp.uid(102),pg_temp.uid(1),'{"fixture":"A"}',100),(pg_temp.uid(102),pg_temp.uid(3),'{"fixture":"C"}',200),
(pg_temp.uid(104),pg_temp.uid(1),'{"fixture":"A"}',100),(pg_temp.uid(104),pg_temp.uid(2),'{"fixture":"B"}',120);
insert into public.program_groups(id,owner_user_id,name,program_name,join_code)
values(pg_temp.uid(201),pg_temp.uid(3),'Common group','Synthetic program','COMMON'),
(pg_temp.uid(202),pg_temp.uid(1),'A group','Synthetic program','GROUP-A'),
(pg_temp.uid(203),pg_temp.uid(3),'Invite group','Synthetic program','INVITE-GROUP');
insert into public.program_groups(id,owner_user_id,name,program_name,join_code)
select pg_temp.uid(210+n),pg_temp.uid(n),'Owner group '||n,'Synthetic program','OWN-G-'||n from generate_series(4,8) n;
insert into public.program_group_members(group_id,user_id,display_name)
select pg_temp.uid(201),pg_temp.uid(n),'Synthetic '||n from generate_series(1,8) n;
insert into public.program_group_members(group_id,user_id,display_name)
values(pg_temp.uid(202),pg_temp.uid(1),'Synthetic A'),(pg_temp.uid(202),pg_temp.uid(3),'Synthetic C'),(pg_temp.uid(203),pg_temp.uid(3),'Synthetic C');
insert into public.program_group_members(group_id,user_id,display_name)
select pg_temp.uid(210+n),pg_temp.uid(n),'Synthetic '||n from generate_series(4,8) n;
insert into public.training_sessions(id) values(pg_temp.uid(501)),(pg_temp.uid(503));
insert into public.program_group_posts(id,group_id,week,workout_key,title,first_completed_at,updated_at)
values(pg_temp.uid(401),pg_temp.uid(201),1,'synthetic','Shared workout metadata',now(),now());
insert into public.program_group_results(post_id,user_id,training_session_id,display_name,total_volume,completed_at)
values(pg_temp.uid(401),pg_temp.uid(1),pg_temp.uid(501),'Synthetic A',100,now()),
(pg_temp.uid(401),pg_temp.uid(3),pg_temp.uid(503),'Synthetic C',200,now());

-- Seed historical contacts for negative account-state controls. No current
-- authorization is implied by these relationships; each RPC must check caller.
insert into public.workset_friendships(requester_user_id,addressee_user_id,requester_display_name,addressee_display_name,status)
select pg_temp.uid(n),pg_temp.uid(peer),'Synthetic '||n,'Synthetic '||peer,'accepted'
from generate_series(4,8) n cross join (values(1),(3)) peers(peer);
insert into public.workset_friendships(requester_user_id,addressee_user_id,requester_display_name,addressee_display_name,status)
values(pg_temp.uid(1),pg_temp.uid(2),'Synthetic A','Synthetic B','accepted');
insert into public.workset_chats(id,kind,title,created_by)
values(pg_temp.uid(301),'group','Synthetic common chat',pg_temp.uid(3));
insert into public.workset_chats(id,kind,title,created_by,direct_pair)
values(pg_temp.uid(302),'direct','',pg_temp.uid(1),pg_temp.uid(1)::text||':'||pg_temp.uid(2)::text);
insert into public.workset_chat_members(chat_id,user_id)
select pg_temp.uid(301),pg_temp.uid(n) from generate_series(1,8) n;
insert into public.workset_chat_members(chat_id,user_id)
values(pg_temp.uid(302),pg_temp.uid(1)),(pg_temp.uid(302),pg_temp.uid(2));
insert into public.workset_chat_messages(chat_id,sender_user_id,body)
values(pg_temp.uid(302),pg_temp.uid(1),'Synthetic direct message');
insert into public.together_invites(id,session_id,sender_user_id,recipient_user_id,sender_display_name)
select pg_temp.uid(600+n),pg_temp.uid(103),pg_temp.uid(3),pg_temp.uid(n),'Synthetic C' from generate_series(4,8) n;
insert into public.program_group_invites(id,group_id,inviter_user_id,recipient_user_id)
select pg_temp.uid(700+n),pg_temp.uid(203),pg_temp.uid(3),pg_temp.uid(n) from generate_series(4,8) n;
set local role authenticated;
select pg_temp.sign_in(1);
do $$begin
 if not public.workset_set_user_block(pg_temp.uid(2),true,auth.uid(),'Synthetic B') then raise exception 'Block setup failed';end if;
end$$;

-- Existing contact controls must remain functional. A/B see neither direct
-- relationship nor direct messages, and direct invites/starts cannot bypass block.
select pg_temp.probe('control','A','blocked live invite','denied',$q$select public.invite_workset_friend_to_session(pg_temp.uid(101),pg_temp.uid(2)) is not null$q$);
select pg_temp.sign_in(2);
select pg_temp.probe('control','B','blocked direct start','denied',$q$select public.start_workset_direct_chat(pg_temp.uid(1)) is not null$q$);
select pg_temp.probe('control','B','blocked direct chat hidden','allowed',$q$select not exists(select 1 from public.workset_chats where id=pg_temp.uid(302))$q$);
select pg_temp.probe('control','B','blocked friendship hidden','allowed',$q$select not exists(select 1 from public.workset_friendships where requester_user_id=pg_temp.uid(1))$q$);
select pg_temp.probe('live','B','blocked host open session and join code visible','false',$q$select exists(select 1 from public.shared_sessions where id=pg_temp.uid(101) and join_code='LIVE-A')$q$);
select pg_temp.probe('live','B','direct participant INSERT into blocked host session','denied',$q$insert into public.session_participants(session_id,user_id,display_name) values(pg_temp.uid(101),auth.uid(),'Synthetic B') returning user_id=auth.uid()$q$);
select pg_temp.probe('live','B','blocked peer roster in shared session','false',$q$select exists(select 1 from public.session_participants where session_id=pg_temp.uid(102) and user_id=pg_temp.uid(1))$q$);
select pg_temp.probe('live','B','blocked peer workout result in shared session','false',$q$select exists(select 1 from public.session_results where session_id=pg_temp.uid(102) and user_id=pg_temp.uid(1))$q$);
select pg_temp.probe('group','B','join blocked owner group by code','denied',$q$select public.join_program_group('GROUP-A','Synthetic B')=pg_temp.uid(202)$q$);
select pg_temp.probe('group','B','blocked peer group roster','false',$q$select exists(select 1 from public.program_group_members where group_id=pg_temp.uid(201) and user_id=pg_temp.uid(1))$q$);
select pg_temp.probe('group','B','shared post metadata visible (no author column)','allowed',$q$select exists(select 1 from public.program_group_posts where id=pg_temp.uid(401))$q$);
select pg_temp.probe('group','B','blocked peer identified result in shared post','false',$q$select exists(select 1 from public.program_group_results where post_id=pg_temp.uid(401) and user_id=pg_temp.uid(1))$q$);
select pg_temp.probe('control','B','unblocked C result remains visible','allowed',$q$select exists(select 1 from public.program_group_results where post_id=pg_temp.uid(401) and user_id=pg_temp.uid(3))$q$);
select pg_temp.probe('control','B','shared group membership retained','allowed',$q$select exists(select 1 from public.program_group_members where group_id=pg_temp.uid(201) and user_id=auth.uid())$q$);
select pg_temp.probe('control','B','own participation retained after host block','allowed',$q$select exists(select 1 from public.session_participants where session_id=pg_temp.uid(104) and user_id=auth.uid())$q$);
select pg_temp.probe('control','B','own historical result retained after host block','allowed',$q$select exists(select 1 from public.session_results where session_id=pg_temp.uid(104) and user_id=auth.uid() and total_volume=120)$q$);
select pg_temp.probe('control','B','own blocked-session participation can be left','allowed',$q$delete from public.session_participants where session_id=pg_temp.uid(104) and user_id=auth.uid() returning true$q$);
select pg_temp.probe('live','B','other result hidden in blocked host historical session','false',$q$select exists(select 1 from public.session_results where session_id=pg_temp.uid(104) and user_id=pg_temp.uid(1))$q$);
select pg_temp.probe('control','B','unblocked group join succeeds','allowed',$q$select public.join_program_group('INVITE-GROUP','Synthetic B')=pg_temp.uid(203)$q$);
select pg_temp.sign_in(1);
select pg_temp.probe('live','A','blocked peer result hidden in reverse direction','false',$q$select exists(select 1 from public.session_results where session_id=pg_temp.uid(104) and user_id=pg_temp.uid(2))$q$);
select pg_temp.probe('group','A','blocked peer roster hidden in reverse direction','false',$q$select exists(select 1 from public.program_group_members where group_id=pg_temp.uid(201) and user_id=pg_temp.uid(2))$q$);
select pg_temp.sign_in(3);
select pg_temp.probe('control','C','neutral member sees both participants','allowed',$q$select count(*)=2 from public.session_participants where session_id=pg_temp.uid(102) and user_id in (pg_temp.uid(1),pg_temp.uid(2))$q$);
select pg_temp.probe('control','C','neutral member sees both group members','allowed',$q$select count(*)=2 from public.program_group_members where group_id=pg_temp.uid(201) and user_id in (pg_temp.uid(1),pg_temp.uid(2))$q$);
select pg_temp.probe('control','C','unblocked open session join','allowed',$q$insert into public.session_participants(session_id,user_id,display_name) values(pg_temp.uid(101),auth.uid(),'Synthetic C') returning user_id=auth.uid()$q$);

-- Exercise the exact installed definitions with role=authenticated and a
-- synthetic JWT/session, including all installed relevant triggers. An
-- Only the verified active control is allowed.
do $matrix$
declare n integer; label text; active_expected boolean; verified_expected boolean;
begin
 for n in 4..8 loop
  label:=case n when 4 then 'verified active control' when 5 then 'guest' when 6 then 'unverified' when 7 then 'inactive' else 'revoked session' end;
  active_expected:=n in (4,5,6); verified_expected:=n in (4,7,8);
  perform pg_temp.sign_in(n,n=5);
  perform pg_temp.probe('gate',label,'active helper matches seeded account','allowed',format('select workset_deletion_gate.current_account_active() is %s',active_expected::text));
  perform pg_temp.probe('gate',label,'verified helper matches seeded account','allowed',format('select workset_deletion_gate.current_email_verified() is %s',verified_expected::text));
  perform pg_temp.probe('rpc',label,'send_workset_message',case when n=4 then 'allowed' else 'denied' end,$q$select public.send_workset_message(pg_temp.uid(301),'Synthetic RPC message') is not null$q$);
  perform pg_temp.probe('rpc',label,'start_workset_direct_chat',case when n=4 then 'allowed' else 'denied' end,$q$select public.start_workset_direct_chat(pg_temp.uid(3)) is not null$q$);
  perform pg_temp.probe('rpc',label,'start_workset_group_chat',case when n=4 then 'allowed' else 'denied' end,$q$select public.start_workset_group_chat('Synthetic RPC chat',array[pg_temp.uid(1),pg_temp.uid(3)]) is not null$q$);
  perform pg_temp.probe('rpc',label,'start_workset_program_chat',case when n=4 then 'allowed' else 'denied' end,$q$select public.start_workset_program_chat(pg_temp.uid(201)) is not null$q$);
  perform pg_temp.probe('rpc',label,'create_program_group',case when n=4 then 'allowed' else 'denied' end,$q$select public.create_program_group('Synthetic RPC group','Synthetic program','Synthetic actor') is not null$q$);
  perform pg_temp.probe('rpc',label,'join_program_group',case when n=4 then 'allowed' else 'denied' end,$q$select public.join_program_group('INVITE-GROUP','Synthetic actor')=pg_temp.uid(203)$q$);
  perform pg_temp.probe('rpc',label,'request_workset_friend_by_email (accepted)',case when n=4 then 'allowed' else 'denied' end,$q$select count(*)=1 from public.request_workset_friend_by_email('synthetic-3@example.invalid')$q$);
  perform pg_temp.probe('rpc',label,'request_workset_friend_by_email (new)',case when n=4 then 'allowed' else 'denied' end,$q$select count(*)=1 from public.request_workset_friend_by_email('synthetic-9@example.invalid')$q$);
  perform pg_temp.probe('rpc',label,'invite_workset_user_by_email',case when n=4 then 'allowed' else 'denied' end,format($q$select count(*)=1 from public.invite_workset_user_by_email(pg_temp.uid(%s),'synthetic-9@example.invalid')$q$,110+n));
  perform pg_temp.probe('rpc',label,'invite_workset_friend_to_session',case when n=4 then 'allowed' else 'denied' end,format('select public.invite_workset_friend_to_session(pg_temp.uid(%s),pg_temp.uid(3)) is not null',110+n));
  perform pg_temp.probe('rpc',label,'invite_workset_friend_to_group',case when n=4 then 'allowed' else 'denied' end,format('select public.invite_workset_friend_to_group(pg_temp.uid(%s),pg_temp.uid(3)) is not null',210+n));
  perform pg_temp.probe('rpc',label,'respond_to_together_invite',case when n=4 then 'allowed' else 'denied' end,format($q$select count(*)=1 from public.respond_to_together_invite(pg_temp.uid(%s),'accepted')$q$,600+n));
  perform pg_temp.probe('rpc',label,'respond_workset_program_group_invite',case when n=4 then 'allowed' else 'denied' end,format($q$select public.respond_workset_program_group_invite(pg_temp.uid(%s),'accepted')=pg_temp.uid(203)$q$,700+n));
  perform pg_temp.probe('rpc',label,'workset_set_user_block',case when n=4 then 'allowed' else 'denied' end,$q$select public.workset_set_user_block(pg_temp.uid(9),true,auth.uid(),'Synthetic outsider')$q$);
 end loop;
end $matrix$;
reset role;
-- The new trigger must deny a blocked host join even on the owner path that
-- bypasses RLS, without affecting the previously seeded membership/history.
select pg_temp.probe('live','owner path','blocked host join trigger bypass check','denied',$q$insert into public.session_participants(session_id,user_id,display_name) values(pg_temp.uid(101),pg_temp.uid(2),'Synthetic B') returning true$q$);
\pset pager off
select category,actor,probe,expected,observed,sqlstate,detail from pg_temp.probe_results order by category,actor,probe;
select category,actor,observed,count(*) from pg_temp.probe_results group by category,actor,observed order by category,actor,observed;
do $assert$
begin
 if (select count(*) from pg_temp.probe_results)<>105 then raise exception 'Incomplete probe matrix: %',(select count(*) from pg_temp.probe_results);end if;
 if exists(select 1 from pg_temp.probe_results where observed is distinct from expected) then raise exception 'Unexpected candidate outcome; inspect all probe results before proposing approval';end if;
 if exists(select 1 from public.session_participants where session_id=pg_temp.uid(101) and user_id=pg_temp.uid(2))
 or exists(select 1 from public.program_group_members where group_id=pg_temp.uid(202) and user_id=pg_temp.uid(2)) then raise exception 'Probe rollback failed';end if;
end $assert$;
select 'PASS: high-priority candidate denies reproduced gaps and preserves synthetic control paths' as result;
rollback;
-- Entire synthetic seed, temp probes, and all effects gone.
do $$begin if exists(select 1 from auth.users) or exists(select 1 from public.workset_user_blocks) then raise exception 'Synthetic teardown failed';end if;end$$;
