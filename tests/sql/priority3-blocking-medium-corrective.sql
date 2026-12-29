-- Disposable PostgreSQL only. Verify scoped Medium corrective behavior.
\set ON_ERROR_STOP on
begin;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid$$;
create function pg_temp.sign_in(n integer, guest boolean default false) returns text language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.uid(n),'session_id',pg_temp.uid(n+1000),'is_anonymous',guest,'role','authenticated')::text,true)
$$;
create function pg_temp.check_case(label text,actual boolean) returns void language plpgsql security invoker as $$
begin
 if actual is distinct from true then raise exception 'Unexpected corrective outcome: %',label;end if;
 raise notice 'PASS corrective: %',label;
end$$;
insert into auth.users(id,email,is_anonymous,email_confirmed_at)
select pg_temp.uid(n),case when n=4 then null else 'synthetic-'||n||'@example.invalid' end,n=4,
 case when n=4 then null else now() end from generate_series(1,5) n;
insert into auth.sessions(id,user_id,not_after)
select pg_temp.uid(n+1000),pg_temp.uid(n),now()+interval '1 day' from generate_series(1,5) n;
insert into public.profiles(id,display_name,community_opt_in) select pg_temp.uid(n),'Synthetic '||n,n<>4 from generate_series(1,5) n;
insert into public.shared_sessions(id,join_code,host_user_id,program,week,lift)
values(pg_temp.uid(101),'SYNTH-A',pg_temp.uid(1),'Synthetic',1,'Bench'),
(pg_temp.uid(102),'SYNTH-C',pg_temp.uid(3),'Synthetic',1,'Bench');
insert into public.session_participants(session_id,user_id,display_name)
values(pg_temp.uid(101),pg_temp.uid(1),'Synthetic A'),(pg_temp.uid(101),pg_temp.uid(2),'Synthetic B'),
(pg_temp.uid(102),pg_temp.uid(1),'Synthetic A'),(pg_temp.uid(102),pg_temp.uid(2),'Synthetic B'),(pg_temp.uid(102),pg_temp.uid(3),'Synthetic C'),(pg_temp.uid(102),pg_temp.uid(4),'Synthetic guest');
insert into public.one_rep_maxes(user_id,bench) values(pg_temp.uid(1),100),(pg_temp.uid(2),110),(pg_temp.uid(3),120);
insert into public.program_groups(id,owner_user_id,name,program_name,join_code)
values(pg_temp.uid(201),pg_temp.uid(3),'Synthetic common group','Synthetic program','SYNTH-C-GROUP'),
(pg_temp.uid(202),pg_temp.uid(1),'Synthetic A group','Synthetic program','SYNTH-A-GROUP');
insert into public.program_group_members(group_id,user_id,display_name)
values(pg_temp.uid(201),pg_temp.uid(1),'Synthetic A'),(pg_temp.uid(201),pg_temp.uid(2),'Synthetic B'),(pg_temp.uid(201),pg_temp.uid(3),'Synthetic C'),(pg_temp.uid(202),pg_temp.uid(1),'Synthetic A');
insert into public.program_group_member_status(group_id,user_id,activity,workout_title)
values(pg_temp.uid(201),pg_temp.uid(1),'started','Synthetic A workout'),(pg_temp.uid(201),pg_temp.uid(3),'next','Synthetic C workout');
insert into public.workset_friendships(id,requester_user_id,addressee_user_id,requester_display_name,addressee_display_name,status)
values(pg_temp.uid(301),pg_temp.uid(1),pg_temp.uid(2),'Synthetic A','Synthetic B','accepted');
insert into public.workset_chats(id,kind,title,created_by,direct_pair)
values(pg_temp.uid(401),'direct','',pg_temp.uid(1),pg_temp.uid(1)::text||':'||pg_temp.uid(2)::text);
insert into public.workset_chat_members(chat_id,user_id) values(pg_temp.uid(401),pg_temp.uid(1)),(pg_temp.uid(401),pg_temp.uid(2));
insert into public.workset_chat_messages(id,chat_id,sender_user_id,body,created_at)
values(pg_temp.uid(411),pg_temp.uid(401),pg_temp.uid(1),'Synthetic reportable message 1',now()-interval '1 minute'),
(pg_temp.uid(412),pg_temp.uid(401),pg_temp.uid(1),'Synthetic reportable message 2',now()-interval '1 minute');
insert into public.together_invites(id,session_id,sender_user_id,recipient_user_id,sender_display_name)
values(pg_temp.uid(501),pg_temp.uid(101),pg_temp.uid(1),pg_temp.uid(2),'Synthetic A');
insert into public.program_group_invites(id,group_id,inviter_user_id,recipient_user_id)
values(pg_temp.uid(502),pg_temp.uid(202),pg_temp.uid(1),pg_temp.uid(2));
insert into public.community_activity(id,user_id,display_name,title)
values(pg_temp.uid(601),pg_temp.uid(1),'Synthetic A','Synthetic A workout');
set local role authenticated;
select pg_temp.sign_in(2);
select pg_temp.check_case('pre-block existing friendship visible',exists(select 1 from public.workset_friendships where id=pg_temp.uid(301)));
select pg_temp.check_case('pre-block live invitation visible',exists(select 1 from public.together_invites where id=pg_temp.uid(501)));
select pg_temp.check_case('pre-block direct conversation visible',exists(select 1 from public.workset_chats where id=pg_temp.uid(401)));
select set_config('workset.test.receipt',public.workset_report_content('message',pg_temp.uid(411),'spam',auth.uid())::text,true);
select pg_temp.check_case('pre-block report receipt returned',nullif(current_setting('workset.test.receipt'),'') is not null);
-- Legacy pending invitation across an already-existing block: decline must not disclose code.
reset role;
savepoint legacy_block;
insert into public.workset_user_blocks(blocker_user_id,blocked_user_id,blocked_display_name)
 values(pg_temp.uid(1),pg_temp.uid(2),'Synthetic B');
set local role authenticated;
select pg_temp.sign_in(2);
select pg_temp.check_case('legacy blocked live decline returns no code',exists(select 1 from public.respond_to_together_invite(pg_temp.uid(501),'declined') r where r.join_code is null and r.invite_status='declined'));
rollback to legacy_block;
-- Existing legacy pending pair must also retire when unblocking after deployment.
savepoint legacy_unblock;
insert into public.workset_user_blocks(blocker_user_id,blocked_user_id,blocked_display_name)
 values(pg_temp.uid(1),pg_temp.uid(2),'Synthetic B');
set local role authenticated;
select pg_temp.sign_in(1);
select pg_temp.check_case('legacy A unblocks B',public.workset_set_user_block(pg_temp.uid(2),false,auth.uid())=false);
select pg_temp.sign_in(2);
select pg_temp.check_case('legacy live invite retired on unblock',exists(select 1 from public.together_invites where id=pg_temp.uid(501) and status='declined'));
select pg_temp.check_case('legacy group invite retired on unblock',exists(select 1 from public.program_group_invites where id=pg_temp.uid(502) and status='declined'));
select pg_temp.check_case('legacy notification resolved on unblock',exists(select 1 from public.workset_notifications where related_id=pg_temp.uid(501) and read_at is not null and resolved_at is not null));
rollback to legacy_unblock;
set local role authenticated;
select pg_temp.sign_in(1);
select pg_temp.check_case('A blocks B',public.workset_set_user_block(pg_temp.uid(2),true,auth.uid(),'Synthetic B'));
select pg_temp.sign_in(2);
select pg_temp.check_case('direct chat hidden after remote block',not exists(select 1 from public.workset_chats where id=pg_temp.uid(401)));
select pg_temp.check_case('hidden direct invite absent',not exists(select 1 from public.together_invites where id=pg_temp.uid(501)));
select pg_temp.check_case('hidden notification absent',not exists(select 1 from public.workset_notifications where actor_user_id=pg_temp.uid(1)));
select pg_temp.check_case('blocked host hidden from session table',not exists(select 1 from public.shared_sessions where id=pg_temp.uid(101)));
select pg_temp.check_case('blocked roster hidden in common group',not exists(select 1 from public.program_group_members where group_id=pg_temp.uid(201) and user_id=pg_temp.uid(1)));
select pg_temp.check_case('blocked group member-status row hidden',not exists(select 1 from public.program_group_member_status where group_id=pg_temp.uid(201) and user_id=pg_temp.uid(1)));
select pg_temp.check_case('blocked peer one-rep-max hidden in common session',not exists(select 1 from public.shared_session_one_rep_maxes(pg_temp.uid(102)) r where r.user_id=pg_temp.uid(1) and r.bench=100));
select pg_temp.check_case('neutral C one-rep-max still visible',exists(select 1 from public.shared_session_one_rep_maxes(pg_temp.uid(102)) r where r.user_id=pg_temp.uid(3) and r.bench=120));
select pg_temp.check_case('neutral C group status still visible',exists(select 1 from public.program_group_member_status where group_id=pg_temp.uid(201) and user_id=pg_temp.uid(3)));
do $$begin
 begin perform public.shared_session_one_rep_maxes(pg_temp.uid(101));raise exception 'Blocked host session accepted';
 exception when insufficient_privilege then raise notice 'PASS corrective: blocked host one-rep-max denied';end;
end$$;
select pg_temp.check_case('report retry after block returns original receipt',public.workset_report_content('message',pg_temp.uid(411),'spam',auth.uid())::text=current_setting('workset.test.receipt'));
do $$begin
 begin
  perform public.workset_report_content('message',pg_temp.uid(412),'spam',auth.uid());
  raise exception 'New blocked message report unexpectedly accepted';
 exception when insufficient_privilege then raise notice 'PASS corrective: new blocked-message report denied';end;
 begin
  perform public.workset_report_content('user',pg_temp.uid(1),'harassment',auth.uid());
  raise exception 'New blocked user report unexpectedly accepted';
 exception when insufficient_privilege then raise notice 'PASS corrective: new blocked-user report denied';end;
 begin
  perform public.workset_report_content('community_post',pg_temp.uid(601),'spam',auth.uid());
  raise exception 'New blocked post report unexpectedly accepted';
 exception when insufficient_privilege then raise notice 'PASS corrective: new blocked-post report denied';end;
 begin
  perform public.respond_to_together_invite(pg_temp.uid(501),'accepted');
  raise exception 'Blocked live acceptance unexpectedly allowed';
 exception when insufficient_privilege then raise notice 'PASS corrective: stale live acceptance denied';end;
 begin
  perform public.respond_workset_program_group_invite(pg_temp.uid(502),'accepted');
  raise exception 'Blocked group acceptance unexpectedly allowed';
 exception when raise_exception then
  if sqlerrm<>'Invitation no longer pending' then raise;end if;
  raise notice 'PASS corrective: stale group acceptance denied';
 end;
end$$;
do $$begin
 begin perform public.respond_to_together_invite(pg_temp.uid(501),'declined');raise exception 'Retired live invite response accepted';
 exception when insufficient_privilege then raise notice 'PASS corrective: retired live invite decline rejected';end;
end$$;
select pg_temp.check_case('B also blocks A',public.workset_set_user_block(pg_temp.uid(1),true,auth.uid(),'Synthetic A'));
select pg_temp.sign_in(1);
select pg_temp.check_case('A unblocks B',public.workset_set_user_block(pg_temp.uid(2),false,auth.uid())=false);
select pg_temp.check_case('unilateral unblock keeps friendship hidden',not exists(select 1 from public.workset_friendships where id=pg_temp.uid(301)));
select pg_temp.check_case('unilateral unblock keeps conversation hidden',not exists(select 1 from public.workset_chats where id=pg_temp.uid(401)));
select pg_temp.sign_in(2);
select pg_temp.check_case('B unblocks A',public.workset_set_user_block(pg_temp.uid(1),false,auth.uid())=false);
select pg_temp.check_case('mutual unblock restores historical accepted friendship',exists(select 1 from public.workset_friendships where id=pg_temp.uid(301)));
select pg_temp.check_case('mutual unblock restores historical direct conversation',exists(select 1 from public.workset_chats where id=pg_temp.uid(401)));
select pg_temp.check_case('old live invitation no longer pending',exists(select 1 from public.together_invites where id=pg_temp.uid(501) and status='declined'));
select pg_temp.check_case('old group invitation no longer pending',exists(select 1 from public.program_group_invites where id=pg_temp.uid(502) and status='declined'));
select pg_temp.check_case('old invite notification resolved/read',exists(select 1 from public.workset_notifications where related_id=pg_temp.uid(501) and read_at is not null and resolved_at is not null));
select pg_temp.check_case('post-unblock report retry still idempotent',public.workset_report_content('message',pg_temp.uid(411),'spam',auth.uid())::text=current_setting('workset.test.receipt'));
select pg_temp.sign_in(1);
select pg_temp.check_case('fresh live invitation after both unblock',public.invite_workset_friend_to_session(pg_temp.uid(101),pg_temp.uid(2))=pg_temp.uid(501));
select pg_temp.check_case('fresh program invitation after both unblock',public.invite_workset_friend_to_group(pg_temp.uid(202),pg_temp.uid(2))=pg_temp.uid(502));
select pg_temp.sign_in(2);
select pg_temp.check_case('fresh live invitation can be accepted',exists(select 1 from public.respond_to_together_invite(pg_temp.uid(501),'accepted') r where r.join_code='SYNTH-A' and r.invite_status='accepted'));
select pg_temp.check_case('fresh program invitation can be accepted',public.respond_workset_program_group_invite(pg_temp.uid(502),'accepted')=pg_temp.uid(202));
select pg_temp.sign_in(4,true);
select pg_temp.check_case('guest table roster denied',not exists(select 1 from public.session_participants where session_id=pg_temp.uid(102)));
do $$begin
 begin perform public.shared_session_one_rep_maxes(pg_temp.uid(102));raise exception 'Guest historical member accepted';
 exception when insufficient_privilege then raise notice 'PASS corrective: guest historical member denied';end;
end$$;
select pg_temp.sign_in(5);
do $$begin
 begin
  perform public.shared_session_one_rep_maxes(pg_temp.uid(102));
  raise exception 'Unrelated caller unexpectedly allowed';
 exception when insufficient_privilege then
  if sqlerrm<>'Shared session membership required' then raise;end if;
  raise notice 'PASS corrective: unrelated caller denied one-rep-max RPC';
 end;
end$$;
reset role;
select pg_temp.check_case('report evidence preserved and no duplicate', (select count(*)=1 from public.workset_content_reports where content_id=pg_temp.uid(411)));
select pg_temp.check_case('no account or shared-group deletion', (select count(*)=5 from auth.users) and (select count(*)=2 from public.program_groups));
rollback;
do $$begin if exists(select 1 from auth.users) then raise exception 'Synthetic teardown failed';end if;end$$;
select 'PASS: Medium corrective cases verified in disposable PG17' as result;
