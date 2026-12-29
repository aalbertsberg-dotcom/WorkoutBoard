-- Same synthetic cases run against installed baseline and combined candidate.
\set ON_ERROR_STOP on
begin;
select set_config('workset.test.corrective', :'corrective', true);
create function pg_temp.corrective() returns boolean language sql stable as $$select current_setting('workset.test.corrective')::boolean$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid$$;
create function pg_temp.sign_in(n integer, guest boolean default false) returns text language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.uid(n),'session_id',pg_temp.uid(n+1000),'is_anonymous',guest,'role','authenticated')::text,true)
$$;
create function pg_temp.check_case(label text,actual boolean) returns void language plpgsql security invoker as $$
begin if actual is distinct from true then raise exception 'Case failed: %',label;end if;raise notice 'PASS combined: %',label;end$$;
-- Each probe rolls back its own writes, including successful baseline witnesses.
create function pg_temp.probe(label text,statement text,expected_state text default '00000') returns void language plpgsql security invoker as $$
declare actual_state text; message text;
begin
 begin
  execute statement;
  raise exception 'rollback synthetic probe' using errcode='PZ001';
 exception when sqlstate 'PZ001' then actual_state:='00000';
 when others then get stacked diagnostics actual_state=returned_sqlstate,message=message_text;
 end;
 if actual_state is distinct from expected_state then raise exception 'Case failed: % expected % observed % (%)',label,expected_state,actual_state,message;end if;
 raise notice 'PASS combined: % [%]',label,actual_state;
end$$;

-- Rule data is synthetic; no production rule phrases or user records are copied.
insert into workset_moderation_private.text_rules(phrase) values('synthetic forbidden marker');
insert into auth.users(id,email,is_anonymous,email_confirmed_at)
select pg_temp.uid(n),case when n=5 then null else 'synthetic-'||n||'@example.invalid' end,n=5,
 case when n in (4,5) then null else now() end from generate_series(1,7) n;
insert into auth.sessions(id,user_id,not_after)
select pg_temp.uid(n+1000),pg_temp.uid(n),now()+interval '1 day' from generate_series(1,7) n where n<>6;
insert into workset_deletion_private.requests(account_id,status) values(pg_temp.uid(7),'scheduled');
insert into public.profiles(id,display_name,community_opt_in) select pg_temp.uid(n),'Synthetic '||n,n<>5 from generate_series(1,7) n;
insert into workset_username_private.handles(user_id,username) select pg_temp.uid(n),'synthetic-'||n from generate_series(1,7) n;
insert into public.admin_users(user_id,username) select pg_temp.uid(n),'synthetic-admin-'||n from (values(3),(4),(6),(7)) actors(n);
insert into public.shared_sessions(id,join_code,host_user_id,program,week,lift)
values(pg_temp.uid(101),'SYNTH-LIVE',pg_temp.uid(1),'Strength',1,'Bench');
insert into public.session_participants(session_id,user_id,display_name)
values(pg_temp.uid(101),pg_temp.uid(1),'Synthetic A'),(pg_temp.uid(101),pg_temp.uid(2),'Synthetic B');
insert into public.program_groups(id,owner_user_id,name,program_name,join_code)
values(pg_temp.uid(201),pg_temp.uid(1),'Strength crew','Strength','SYNTH-GROUP'),
(pg_temp.uid(202),pg_temp.uid(1),'Other crew','Other','SYNTH-JOIN');
insert into public.program_group_members(group_id,user_id,display_name,share_workouts)
values(pg_temp.uid(201),pg_temp.uid(1),'Synthetic A',true),(pg_temp.uid(201),pg_temp.uid(2),'Synthetic B',true),
(pg_temp.uid(202),pg_temp.uid(1),'Synthetic A',true);
insert into public.workset_friendships(id,requester_user_id,addressee_user_id,requester_display_name,addressee_display_name,status)
values(pg_temp.uid(301),pg_temp.uid(1),pg_temp.uid(2),'Synthetic A','Synthetic B','accepted');
insert into public.workset_chats(id,kind,title,created_by)
values(pg_temp.uid(401),'group','Training chat',pg_temp.uid(1));
insert into public.workset_chat_members(chat_id,user_id)
values(pg_temp.uid(401),pg_temp.uid(1)),(pg_temp.uid(401),pg_temp.uid(2));
insert into public.workset_chat_messages(id,chat_id,sender_user_id,body)
values(pg_temp.uid(411),pg_temp.uid(401),pg_temp.uid(2),'Synthetic reportable message');
insert into public.community_activity(id,user_id,display_name,title)
values(pg_temp.uid(601),pg_temp.uid(2),'Synthetic B','Synthetic public post');

-- Installed normalization controls (owner path deliberately exercises exact helper).
select pg_temp.probe('existing case/spacing/punctuation guard',$q$select workset_moderation_private.assert_shareable_text('SYNTHETIC,  FORBIDDEN—MARKER')$q$,'22023');
select pg_temp.probe('existing NFKC guard',$q$select workset_moderation_private.assert_shareable_text('ＳＹＮＴＨＥＴＩＣ forbidden marker')$q$,'22023');
select pg_temp.probe('intra-word invisible format character', $q$select workset_moderation_private.assert_shareable_text(U&'synthetic forbi\200Bdden marker')$q$,case when pg_temp.corrective() then '22023' else '00000' end);
select pg_temp.probe('ordinary training language allowed',$q$select workset_moderation_private.assert_shareable_text('Killed that workout; skill development, 5 x 5 squats, 185 lb')$q$);
select pg_temp.probe('substring boundary allowed',$q$select workset_moderation_private.assert_shareable_text('synthetic forbidden markers')$q$);
select pg_temp.check_case('filter helper not callable by anonymous/authenticated',not has_function_privilege('anon','workset_moderation_private.assert_shareable_text(text)','execute') and not has_function_privilege('authenticated','workset_moderation_private.assert_shareable_text(text)','execute'));
set local role authenticated;
select pg_temp.sign_in(1);
select pg_temp.probe('existing Community title guard',$q$insert into public.community_activity(user_id,display_name,title) values(auth.uid(),'Synthetic A','synthetic forbidden marker')$q$,'22023');
select pg_temp.probe('existing nested Community summary guard',$q$insert into public.community_activity(user_id,display_name,title,summary) values(auth.uid(),'Synthetic A','Bench','{"nested":[{"text":"synthetic forbidden marker"}]}')$q$,'22023');
select pg_temp.probe('existing Community display name guard',$q$update public.profiles set community_display_name='synthetic forbidden marker' where id=auth.uid()$q$,'22023');
select pg_temp.probe('existing chat send guard via RPC',$q$select public.send_workset_message(pg_temp.uid(401),'synthetic forbidden marker')$q$,'22023');
select pg_temp.probe('ordinary chat send via RPC',$q$select public.send_workset_message(pg_temp.uid(401),'Great bench session, 5 x 5')$q$);
select pg_temp.probe('host note edit',$q$update public.shared_sessions set session_note='synthetic forbidden marker' where id=pg_temp.uid(101)$q$,case when pg_temp.corrective() then '22023' else '00000' end);
select pg_temp.probe('host session program',$q$update public.shared_sessions set program='synthetic forbidden marker' where id=pg_temp.uid(101)$q$,case when pg_temp.corrective() then '22023' else '00000' end);
select pg_temp.probe('host note normal',$q$update public.shared_sessions set session_note='Warm up with 5 reps' where id=pg_temp.uid(101)$q$);
select pg_temp.probe('shared group status title',$q$insert into public.program_group_member_status(group_id,user_id,activity,workout_title) values(pg_temp.uid(201),auth.uid(),'started','synthetic forbidden marker')$q$,case when pg_temp.corrective() then '22023' else '00000' end);
select pg_temp.probe('normal shared group status',$q$insert into public.program_group_member_status(group_id,user_id,activity,workout_title) values(pg_temp.uid(201),auth.uid(),'started','Bench Day')$q$);
savepoint label_probe;
delete from public.session_participants where session_id=pg_temp.uid(101) and user_id=auth.uid();
insert into public.session_participants(session_id,user_id,display_name) values(pg_temp.uid(101),auth.uid(),'synthetic forbidden marker');
select pg_temp.check_case('shared participant label projection',exists(select 1 from public.session_participants where session_id=pg_temp.uid(101) and user_id=auth.uid() and display_name=case when pg_temp.corrective() then 'WorkSet member' else 'synthetic forbidden marker' end));
rollback to label_probe;
select pg_temp.sign_in(2);
savepoint group_label_probe;
select public.join_program_group('SYNTH-JOIN','synthetic forbidden marker');
select pg_temp.check_case('group join RPC label projection',exists(select 1 from public.program_group_members where group_id=pg_temp.uid(202) and user_id=auth.uid() and display_name=case when pg_temp.corrective() then 'WorkSet member' else 'synthetic forbidden marker' end));
insert into public.training_sessions(id,user_id,title,program,week,primary_lift,completed_at) values(pg_temp.uid(820),auth.uid(),'Bench Day','Other',1,'Bench',now());
select pg_temp.check_case('derived group result label projection',exists(select 1 from public.program_group_results where training_session_id=pg_temp.uid(820) and display_name=case when pg_temp.corrective() then 'WorkSet member' else 'synthetic forbidden marker' end));
rollback to group_label_probe;
select pg_temp.sign_in(1);
savepoint invite_labels;
update public.profiles set display_name='synthetic forbidden marker' where id=auth.uid();
select public.invite_workset_friend_to_session(pg_temp.uid(101),pg_temp.uid(2));
select pg_temp.check_case('friend live invite sender label projection',exists(select 1 from public.together_invites where session_id=pg_temp.uid(101) and sender_user_id=auth.uid() and sender_display_name=case when pg_temp.corrective() then 'WorkSet member' else 'synthetic forbidden marker' end));
select pg_temp.sign_in(2);
select pg_temp.check_case('email friend RPC return label projection',exists(select 1 from public.request_workset_friend_by_email('synthetic-1@example.invalid') r where r.friend_display_name=case when pg_temp.corrective() then 'WorkSet member' else 'synthetic forbidden marker' end));
select pg_temp.sign_in(1);
select pg_temp.check_case('private profile label unchanged',exists(select 1 from public.profiles where id=auth.uid() and display_name='synthetic forbidden marker'));
rollback to invite_labels;
savepoint email_labels;
select pg_temp.sign_in(2);
update public.profiles set display_name='synthetic forbidden marker' where id=auth.uid();
select pg_temp.sign_in(1);
select pg_temp.check_case('email live invite RPC return label projection',exists(select 1 from public.invite_workset_user_by_email(pg_temp.uid(101),'synthetic-2@example.invalid') r where r.recipient_display_name=case when pg_temp.corrective() then 'WorkSet member' else 'synthetic forbidden marker' end));
rollback to email_labels;
savepoint current_identity;
select pg_temp.sign_in(2);
update public.profiles set display_name='synthetic forbidden marker' where id=auth.uid();
select pg_temp.sign_in(1);
select pg_temp.check_case('current friend identity safe projection',(public.workset_friend_identities(array[pg_temp.uid(301)])->0->>'display_name') is not distinct from case when pg_temp.corrective() then null::text else 'synthetic forbidden marker' end);
select pg_temp.check_case('current Community identity safe projection',(public.workset_community_members(array[pg_temp.uid(601)])->0->>'display_name') is not distinct from case when pg_temp.corrective() then null::text else 'synthetic forbidden marker' end);
select pg_temp.check_case('identity still has stable username',public.workset_friend_identities(array[pg_temp.uid(301)])->0->>'username'='synthetic-2');
rollback to current_identity;
savepoint new_friend_label;
update public.profiles set display_name='synthetic forbidden marker' where id=auth.uid();
select * from public.request_workset_friend_by_email('synthetic-3@example.invalid');
select pg_temp.check_case('stored new friendship label projection',exists(select 1 from public.workset_friendships where requester_user_id=auth.uid() and addressee_user_id=pg_temp.uid(3) and requester_display_name=case when pg_temp.corrective() then 'WorkSet member' else 'synthetic forbidden marker' end));
rollback to new_friend_label;
savepoint shared_payload;
insert into public.session_results(session_id,user_id,workout,total_volume)
values(pg_temp.uid(101),auth.uid(),'{"sets":[{"note":"synthetic forbidden marker","reps":5}]}',100);
select pg_temp.check_case('nested shared workout text projection',exists(select 1 from public.session_results where session_id=pg_temp.uid(101) and user_id=auth.uid() and total_volume=100 and workout=case when pg_temp.corrective() then '{"workset_shared_text_withheld":true}'::jsonb else '{"sets":[{"note":"synthetic forbidden marker","reps":5}]}'::jsonb end));
rollback to shared_payload;
savepoint shared_key;
insert into public.session_results(session_id,user_id,workout,total_volume)
values(pg_temp.uid(101),auth.uid(),'{"nested":{"synthetic forbidden marker":5}}',100);
select pg_temp.check_case('shared JSON key projection',exists(select 1 from public.session_results where session_id=pg_temp.uid(101) and user_id=auth.uid() and workout=case when pg_temp.corrective() then '{"workset_shared_text_withheld":true}'::jsonb else '{"nested":{"synthetic forbidden marker":5}}'::jsonb end));
rollback to shared_key;
savepoint normal_payload;
insert into public.session_results(session_id,user_id,workout,total_volume)
values(pg_temp.uid(101),auth.uid(),'{"sets":[{"name":"Bench","weight":185,"reps":5,"done":true}],"note":"Great workout"}',925);
select pg_temp.check_case('normal shared JSON remains byte-equivalent as jsonb',exists(select 1 from public.session_results where session_id=pg_temp.uid(101) and user_id=auth.uid() and workout='{"sets":[{"name":"Bench","weight":185,"reps":5,"done":true}],"note":"Great workout"}'::jsonb and total_volume=925));
rollback to normal_payload;
select pg_temp.probe('community program publication',$q$insert into public.program_library(owner_user_id,name,visibility,plan) values(auth.uid(),'synthetic forbidden marker','community','{}')$q$,case when pg_temp.corrective() then '22023' else '00000' end);
select pg_temp.probe('community nested program publication',$q$insert into public.program_library(owner_user_id,name,visibility,plan) values(auth.uid(),'Training','community','{"steps":["synthetic forbidden marker"]}')$q$,case when pg_temp.corrective() then '22023' else '00000' end);
select pg_temp.probe('ordinary member cannot masquerade as system program',$q$insert into public.program_library(owner_user_id,name,visibility,plan) values(auth.uid(),'Training','system','{}')$q$,case when pg_temp.corrective() then '42501' else '00000' end);
select pg_temp.probe('private program text is not scanned',$q$insert into public.program_library(owner_user_id,name,visibility,plan) values(auth.uid(),'synthetic forbidden marker','private','{"notes":"synthetic forbidden marker"}')$q$);
select pg_temp.probe('private WOD text is not scanned',$q$insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'synthetic forbidden marker','Strength',array['5 squats'],'private')$q$);
select pg_temp.probe('existing pending WOD guard',$q$insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'synthetic forbidden marker','Strength',array['5 squats'],'pending')$q$,'22023');
select pg_temp.probe('normal pending WOD',$q$insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Bench','Strength',array['5 squats'],'pending')$q$);
select pg_temp.probe('pending WOD step filter',$q$insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Bench','Strength',array['synthetic forbidden marker'],'pending')$q$,'22023');
savepoint wod_review;
with inserted as (insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Bench review','Strength',array['5 squats'],'pending') returning id) select set_config('workset.test.wod',id::text,true) from inserted;
select pg_temp.sign_in(3);
update public.workset_wod_templates set status='approved' where id=current_setting('workset.test.wod')::uuid;
select pg_temp.check_case('verified admin approves ordinary WOD',exists(select 1 from public.workset_wod_templates where id=current_setting('workset.test.wod')::uuid and status='approved'));
update public.workset_wod_templates set status='rejected' where id=current_setting('workset.test.wod')::uuid;
select pg_temp.check_case('verified admin can remove WOD from publication',exists(select 1 from public.workset_wod_templates where id=current_setting('workset.test.wod')::uuid and status='rejected'));
rollback to wod_review;

-- Existing group completion trigger could reject private history due to title.
select pg_temp.probe('private workout with rejected optional recap',$q$insert into public.training_sessions(user_id,title,program,week,primary_lift,completed_at) values(auth.uid(),'synthetic forbidden marker','Strength',1,'Bench',now())$q$,case when pg_temp.corrective() then '00000' else '22023' end);
savepoint completion;
do $completion$
declare p jsonb;s jsonb;r jsonb;receipt jsonb; payload jsonb:='{"sets":[{"note":"synthetic forbidden marker","reps":5}]}';
begin
 p:=jsonb_build_object('id',pg_temp.uid(801),'user_id',auth.uid(),'scheduled_date',current_date,'title','Bench','workout',payload,'status','completed','created_at',now(),'updated_at',now());
 s:=jsonb_build_object('id',pg_temp.uid(802),'user_id',auth.uid(),'planned_workout_id',pg_temp.uid(801),'shared_session_id',pg_temp.uid(101),'title','Bench','program','Strength','week',1,'primary_lift','Bench','session_date',current_date,'workout',payload,'total_volume',100,'created_at',now(),'updated_at',now(),'completed_at',now());
 r:=jsonb_build_object('session_id',pg_temp.uid(101),'user_id',auth.uid(),'workout',payload,'total_volume',100,'completed_at',now(),'updated_at',now());
 receipt:=public.workset_complete_workout(p,'{"kind":"insert"}',s,r);
 perform pg_temp.check_case('real atomic completion receipt',receipt->>'committed'='true');
 perform pg_temp.check_case('private completion text unchanged',exists(select 1 from public.training_sessions where id=pg_temp.uid(802) and workout=payload));
 perform pg_temp.check_case('completion shared copy filtered independently',exists(select 1 from public.session_results where session_id=pg_temp.uid(101) and user_id=auth.uid() and workout=case when pg_temp.corrective() then '{"workset_shared_text_withheld":true}'::jsonb else payload end));
 if pg_temp.corrective() then perform pg_temp.check_case('completion reports withheld text',receipt->>'shared_text_withheld'='true');end if;
 perform pg_temp.check_case('exact completion retry idempotent',public.workset_complete_workout(p,'{"kind":"insert"}',s,r)=receipt);
end $completion$;
rollback to completion;
savepoint classic;
do $classic$
declare w jsonb;h jsonb;r jsonb;receipt jsonb; payload jsonb:='{"sets":[{"note":"synthetic forbidden marker","reps":5}]}';
begin
 w:=jsonb_build_object('id',pg_temp.uid(811),'user_id',auth.uid(),'program','Strength','week',1,'lift','Bench','workout_date',current_date,'workout',payload,'created_at',now(),'updated_at',now(),'completed_at',now());
 h:=jsonb_build_object('id',pg_temp.uid(812),'user_id',auth.uid(),'shared_session_id',pg_temp.uid(101),'title','Bench','program','Strength','week',1,'primary_lift','Bench','session_date',current_date,'workout',payload,'total_volume',100,'created_at',now(),'updated_at',now(),'completed_at',now());
 r:=jsonb_build_object('session_id',pg_temp.uid(101),'user_id',auth.uid(),'workout',payload,'total_volume',100,'completed_at',now(),'updated_at',now());
 receipt:=public.workset_save_classic_workout(w,'{"kind":"insert"}',h,r);
 perform pg_temp.check_case('classic save receipt',receipt->'session'->>'id'=pg_temp.uid(812)::text);
 perform pg_temp.check_case('classic private history unchanged',exists(select 1 from public.training_sessions where id=pg_temp.uid(812) and workout=payload));
 perform pg_temp.check_case('classic shared copy filtered independently',exists(select 1 from public.session_results where session_id=pg_temp.uid(101) and user_id=auth.uid() and workout=case when pg_temp.corrective() then '{"workset_shared_text_withheld":true}'::jsonb else payload end));
 if pg_temp.corrective() then perform pg_temp.check_case('classic receipt reports withheld text',receipt->>'shared_text_withheld'='true');end if;
end $classic$;
rollback to classic;

-- Report lifecycle, reviewed member sanction, verified admin gate and appeals.
select set_config('workset.test.member_report',public.workset_report_content('user',pg_temp.uid(2),'harassment',auth.uid())::text,true);
select set_config('workset.test.message_report',public.workset_report_content('message',pg_temp.uid(411),'spam',auth.uid())::text,true);
select pg_temp.check_case('nonadmin cannot read report evidence',not exists(select 1 from public.workset_content_reports));
select pg_temp.probe('nonadmin cannot resolve report',$q$select public.workset_resolve_content_report(current_setting('workset.test.member_report')::uuid,'reviewed',auth.uid())$q$,'42501');
select pg_temp.sign_in(3);
select pg_temp.check_case('admin sees report-scoped evidence',exists(select 1 from public.workset_content_reports where id=current_setting('workset.test.message_report')::uuid and evidence='Synthetic reportable message'));
select pg_temp.check_case('member report has no attached evidence',exists(select 1 from public.workset_content_reports where id=current_setting('workset.test.member_report')::uuid and evidence=''));
select pg_temp.probe('member report cannot remove account or content',$q$select public.workset_resolve_content_report(current_setting('workset.test.member_report')::uuid,'removed',auth.uid())$q$,'22023');
select pg_temp.check_case('member report reviewed',public.workset_resolve_content_report(current_setting('workset.test.member_report')::uuid,'reviewed',auth.uid())='reviewed');
select pg_temp.check_case('specific message removal',public.workset_resolve_content_report(current_setting('workset.test.message_report')::uuid,'removed',auth.uid())='removed');
select pg_temp.probe('reviewed member report can support explicit sanction',$q$select public.workset_restrict_reported_member(current_setting('workset.test.member_report')::uuid,7,auth.uid())$q$,case when pg_temp.corrective() then '00000' else '22023' end);
select pg_temp.sign_in(4);
select pg_temp.probe('unverified admin restriction gate',$q$select public.workset_restrict_reported_member(current_setting('workset.test.message_report')::uuid,7,auth.uid())$q$,case when pg_temp.corrective() then '42501' else '00000' end);
select pg_temp.sign_in(6);
select pg_temp.probe('revoked admin denied',$q$select public.workset_restrict_reported_member(current_setting('workset.test.message_report')::uuid,7,auth.uid())$q$,'42501');
select pg_temp.sign_in(7);
select pg_temp.probe('inactive admin denied',$q$select public.workset_restrict_reported_member(current_setting('workset.test.message_report')::uuid,7,auth.uid())$q$,'42501');
select pg_temp.sign_in(3);
select pg_temp.check_case('verified admin can restrict',public.workset_restrict_reported_member(current_setting('workset.test.message_report')::uuid,7,auth.uid())>now());
select pg_temp.check_case('shorter sanction cannot shorten existing expiry',public.workset_restrict_reported_member(current_setting('workset.test.message_report')::uuid,1,auth.uid())>=now()+interval '7 days');
\if :corrective
select pg_temp.check_case('admin sees report-scoped current expiry',(public.workset_posting_status(current_setting('workset.test.member_report')::uuid)->>'restricted')::boolean);
\endif
select pg_temp.sign_in(2);
select pg_temp.probe('restricted account cannot send message',$q$select public.send_workset_message(pg_temp.uid(401),'Normal message')$q$,'42501');
select pg_temp.probe('restricted account cannot publish Community post',$q$insert into public.community_activity(user_id,display_name,title) values(auth.uid(),'Synthetic B','Normal post')$q$,'42501');
select pg_temp.probe('restricted account pending WOD',$q$insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Bench','Strength',array['5 squats'],'pending')$q$,case when pg_temp.corrective() then '42501' else '00000' end);
select pg_temp.probe('restricted account community program',$q$insert into public.program_library(owner_user_id,name,visibility) values(auth.uid(),'Bench','community')$q$,case when pg_temp.corrective() then '42501' else '00000' end);
select pg_temp.probe('restricted account private WOD remains usable',$q$insert into public.workset_wod_templates(user_id,title,format,steps,status) values(auth.uid(),'Bench','Strength',array['5 squats'],'private')$q$);
savepoint restricted_private;
insert into public.training_sessions(id,user_id,title,program,week,completed_at) values(pg_temp.uid(830),auth.uid(),'Private bench','Strength',1,now());
select pg_temp.check_case('restricted account private fitness remains usable',exists(select 1 from public.training_sessions where id=pg_temp.uid(830) and user_id=auth.uid()));
select pg_temp.check_case('restricted automatic group recap behavior',exists(select 1 from public.program_group_results where training_session_id=pg_temp.uid(830)) is distinct from pg_temp.corrective());
rollback to restricted_private;
\if :corrective
select pg_temp.check_case('self status exposes expiry only',(public.workset_posting_status()->>'restricted')::boolean and (select count(*) from jsonb_object_keys(public.workset_posting_status()))=2);
select pg_temp.probe('nonadmin cannot query another report status',$q$select public.workset_posting_status(current_setting('workset.test.message_report')::uuid)$q$,'42501');
select pg_temp.sign_in(1);
select pg_temp.check_case('unrestricted account does not see subject status',public.workset_posting_status()='{"restricted":false,"expires_at":null}'::jsonb);
\endif
select pg_temp.sign_in(3);
select pg_temp.check_case('admin lifts restriction',public.workset_restrict_reported_member(current_setting('workset.test.message_report')::uuid,0,auth.uid())<=now());
select pg_temp.sign_in(2);
select pg_temp.probe('posting restored after lift',$q$select public.send_workset_message(pg_temp.uid(401),'Normal message after lift')$q$);
\if :corrective
select pg_temp.check_case('self status confirms lift',public.workset_posting_status()='{"restricted":false,"expires_at":null}'::jsonb);
select pg_temp.sign_in(5,true);
select pg_temp.probe('guest cannot access posting status',$q$select public.workset_posting_status()$q$,'42501');
\endif
reset role;
select pg_temp.check_case('no account removed', (select count(*)=7 from auth.users));
select pg_temp.check_case('only reported message removed',not exists(select 1 from public.workset_chat_messages where id=pg_temp.uid(411)) and exists(select 1 from public.community_activity where id=pg_temp.uid(601)));
select pg_temp.check_case('report evidence retained',(select count(*)=2 from public.workset_content_reports));
rollback;
do $$begin if exists(select 1 from auth.users) or exists(select 1 from public.training_sessions) then raise exception 'Synthetic teardown failed';end if;end$$;
select 'PASS: combined P3.4-P3.6 database cases; no live data used' as result;
