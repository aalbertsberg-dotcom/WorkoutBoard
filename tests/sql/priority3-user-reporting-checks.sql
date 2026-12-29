-- Run inside transaction; rollback leaves baseline intact.
insert into auth.users values
 ('00000000-0000-4000-8000-000000000001',true,true),
 ('00000000-0000-4000-8000-000000000002',true,true),
 ('00000000-0000-4000-8000-000000000003',true,true),
 ('00000000-0000-4000-8000-000000000004',true,true),
 ('00000000-0000-4000-8000-000000000005',false,true),
 ('00000000-0000-4000-8000-000000000006',true,false),
 ('00000000-0000-4000-8000-000000000007',true,true);
insert into public.profiles values ('00000000-0000-4000-8000-000000000002',true),('00000000-0000-4000-8000-000000000004',false);
insert into public.community_activity values ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000002','Synthetic post'),('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000004','Hidden post');
insert into public.workset_chat_members values ('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000007');
insert into public.workset_chat_messages values ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000007','Synthetic private message'),('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000004','Unrelated private message');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$declare r uuid; target uuid:='00000000-0000-4000-8000-000000000002';begin
 r:=public.workset_report_content('user',target,'spam',auth.uid());
 if r is null or public.workset_report_content('user',target,'spam',auth.uid()) is distinct from r then raise exception 'User receipt/dedupe failed';end if;
 perform public.workset_report_content('community_post','00000000-0000-4000-8000-000000000021','other',auth.uid());
 perform public.workset_report_content('message','00000000-0000-4000-8000-000000000011','other',auth.uid());
 perform public.workset_report_content('user','00000000-0000-4000-8000-000000000007','other',auth.uid());
 if exists(select 1 from public.workset_content_reports) then raise exception 'Regular user accessed report evidence';end if;
 begin perform public.workset_report_content('user',auth.uid(),'spam',auth.uid());raise exception 'Self report accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_report_content('user','00000000-0000-4000-8000-000000000004','spam',auth.uid());raise exception 'Hidden/unrelated user report accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_report_content('user',gen_random_uuid(),'spam',auth.uid());raise exception 'Unknown user report accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_report_content('user',target,'spam',target);raise exception 'Forged caller accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_resolve_content_report(r,'reviewed',auth.uid());raise exception 'Nonadmin resolved report';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000005',true);
do $$begin
 begin perform public.workset_report_content('user','00000000-0000-4000-8000-000000000002','spam',auth.uid());raise exception 'Guest/unverified accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_report_content('community_post','00000000-0000-4000-8000-000000000021','spam',auth.uid());raise exception 'Unverified content reporter accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000006',true);
do $$begin
 begin perform public.workset_report_content('user','00000000-0000-4000-8000-000000000002','spam',auth.uid());raise exception 'Inactive accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin if exists(select 1 from public.workset_content_reports) then raise exception 'Reported member accessed evidence';end if;end$$;
reset role;
-- Blocked and hidden chat contexts, from a fresh verified reporter.
insert into public.profiles values ('00000000-0000-4000-8000-000000000001',true);
insert into public.community_activity values ('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000001','Synthetic post');
insert into workset_block_private.blocks values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001');
insert into workset_block_private.hidden_chats values ('00000000-0000-4000-8000-000000000010');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin
 begin perform public.workset_report_content('user','00000000-0000-4000-8000-000000000001','spam',auth.uid());raise exception 'Blocked user accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',true);
do $$begin
 begin perform public.workset_report_content('user','00000000-0000-4000-8000-000000000004','spam',auth.uid());raise exception 'Unrelated context accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
-- Fill the same reporter's daily quota with synthetic existing reports.
insert into public.workset_content_reports(reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence)
 select '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','message',gen_random_uuid(),'other','' from generate_series(1,16);
delete from workset_block_private.blocks;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$begin
 begin perform public.workset_report_content('community_post','00000000-0000-4000-8000-000000000022','spam',auth.uid());raise exception 'Hidden post accepted';exception when insufficient_privilege then null;end;
 -- Make a new visible post for quota test in the next privileged step.
end$$;
reset role;
insert into public.community_activity values ('00000000-0000-4000-8000-000000000024','00000000-0000-4000-8000-000000000002','Another visible post');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$begin
 begin perform public.workset_report_content('community_post','00000000-0000-4000-8000-000000000024','spam',auth.uid());raise exception 'Daily combined quota bypass';exception when invalid_parameter_value then null;end;
 if public.workset_report_content('user','00000000-0000-4000-8000-000000000002','spam',auth.uid()) is null then raise exception 'Duplicate retry after quota failed';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$declare r uuid; content uuid;begin
 select id into r from public.workset_content_reports where content_kind='user' and reported_user_id='00000000-0000-4000-8000-000000000002';
 if r is null or exists(select 1 from public.workset_content_reports where content_kind='user' and (evidence<>'' or content_id<>reported_user_id)) then raise exception 'User evidence or identity invalid';end if;
 begin perform public.workset_resolve_content_report(r,'removed',auth.uid());raise exception 'User removal accepted';exception when invalid_parameter_value then null;end;
 if public.workset_resolve_content_report(r,'reviewed',auth.uid())<>'reviewed' or public.workset_resolve_content_report(r,'reviewed',auth.uid())<>'reviewed' then raise exception 'Review retry failed';end if;
 select id into content from public.workset_content_reports where content_kind='community_post';
 begin perform public.workset_resolve_content_report(content,'reviewed',auth.uid());raise exception 'Content review accepted';exception when invalid_parameter_value then null;end;
 if public.workset_resolve_content_report(content,'dismissed',auth.uid())<>'dismissed' then raise exception 'Post dismissal failed';end if;
 select id into content from public.workset_content_reports where content_kind='message' and content_id='00000000-0000-4000-8000-000000000011';
 if public.workset_resolve_content_report(content,'removed',auth.uid())<>'removed' then raise exception 'Message removal failed';end if;
end$$;
reset role;
do $$begin
 if (select count(*) from auth.users)<>7 or (select count(*) from public.community_activity)<>4 or (select count(*) from public.workset_chat_messages)<>1 then raise exception 'Unexpected account/content deletion';end if;
 if not exists(select 1 from public.workset_content_reports where content_kind='user' and status='reviewed' and resolved_by='00000000-0000-4000-8000-000000000003' and resolved_at is not null) then raise exception 'Review audit missing';end if;
end$$;
select 'PASS standalone reporting, scope, role gates, dedupe/quota, no account removal, existing content reporting' as result;
