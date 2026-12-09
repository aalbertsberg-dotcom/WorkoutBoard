-- Synthetic accounts only. Rollback all fixture data.
begin;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-000000000001';
 b constant uuid:='00000000-0000-4000-8000-000000000002';
 c constant uuid:='00000000-0000-4000-8000-000000000003';
 g constant uuid:='10000000-0000-4000-8000-000000000001';
 orphan constant uuid:='10000000-0000-4000-8000-000000000002';
 post constant uuid:='20000000-0000-4000-8000-000000000001';
 orphan_post constant uuid:='20000000-0000-4000-8000-000000000002';
 s constant uuid:='30000000-0000-4000-8000-000000000001';
 ta constant uuid:='40000000-0000-4000-8000-000000000001';
 tb constant uuid:='40000000-0000-4000-8000-000000000002';
 chat constant uuid:='50000000-0000-4000-8000-000000000001';
 direct constant uuid:='50000000-0000-4000-8000-000000000002';
 ma constant uuid:='60000000-0000-4000-8000-000000000001';
 mb constant uuid:='60000000-0000-4000-8000-000000000002';
 md constant uuid:='60000000-0000-4000-8000-000000000003';
 na constant uuid:='70000000-0000-4000-8000-000000000001';
 nb constant uuid:='70000000-0000-4000-8000-000000000002';
 job jsonb; outcome jsonb; token uuid; denied boolean;
begin
 if has_function_privilege('authenticated','public.workset_prepare_shared_erasure(uuid,uuid)','EXECUTE') or has_function_privilege('anon','public.workset_prepare_shared_erasure(uuid,uuid)','EXECUTE') then raise exception 'worker function exposed'; end if;
 insert into auth.users values(a),(b),(c);
 insert into public.program_groups values(g,a),(orphan,a);
 insert into public.program_group_members(group_id,user_id,joined_at) values(g,a,now()),(g,b,now()),(g,c,now()-interval '1 day'),(orphan,a,now());
 insert into public.program_group_posts values(post,g),(orphan_post,orphan);
 insert into public.shared_sessions values(s,a);
 insert into public.session_participants(session_id,user_id) values(s,a),(s,b);
 insert into public.session_results values(s,a),(s,b);
 insert into public.training_sessions values(ta,a,s),(tb,b,s);
 insert into public.program_group_results values(post,a,ta),(post,b,tb),(orphan_post,b,tb);
 insert into public.workset_chats values(chat,a,'program',null,g),(direct,b,'direct',a::text||':'||b::text,null);
 insert into public.workset_chat_members(chat_id,user_id) values(chat,a),(chat,b),(direct,a),(direct,b);
 insert into public.workset_chat_messages values(ma,chat,a,'A private content'),(mb,chat,b,'B retained content'),(md,direct,b,'B direct content');
 insert into public.workset_notifications values(na,b,a,'A preview'),(nb,b,c,'C preview');
 -- C joined earlier but is scheduled; B is preferred as active successor.
 perform public.workset_deletion_request(c,'schedule');
 perform public.workset_deletion_request(a,'delete_now');
 job:=public.workset_deletion_claim(); token:=(job->>'leaseToken')::uuid;
 if job->>'accountId' is distinct from a::text then raise exception 'wrong claim'; end if;
 denied:=false;
 begin perform public.workset_prepare_shared_erasure(a,gen_random_uuid()); exception when others then denied:=true; end;
 if not denied then raise exception 'wrong token allowed'; end if;
 denied:=false;
 begin perform public.workset_prepare_shared_erasure(a,token); exception when others then
   if sqlerrm not like 'shared records require preservation review%' then raise; end if;
   denied:=true;
 end;
 if not denied then raise exception 'orphaned other-user record not protected'; end if;
 if (select owner_user_id from public.program_groups where id=g)<>a then raise exception 'failure did not roll back transfer'; end if;
 -- Resolve the blocked orphan by restoring the existing historical member
 -- in the synthetic fixture. No automatic membership grants in the worker.
 insert into public.program_group_members(group_id,user_id) values(orphan,b);
 outcome:=public.workset_prepare_shared_erasure(a,token);
 if outcome->>'groupsTransferred'<>'2' or outcome->>'sessionsTransferred'<>'1' or outcome->>'chatsTransferred'<>'1' or outcome->>'directPairsScrubbed'<>'1' then raise exception 'wrong transfer counts %',outcome; end if;
 if (select owner_user_id from public.program_groups where id=g)<>b then raise exception 'wrong successor'; end if;
 if public.workset_prepare_shared_erasure(a,token)->>'groupsTransferred'<>'0' then raise exception 'retry not idempotent'; end if;
 -- Simulate Auth Admin delete only in this disposable fixture.
 delete from auth.users where id=a;
 if exists(select 1 from public.training_sessions where id=ta) or exists(select 1 from public.workset_chat_messages where id=ma) then raise exception 'departing rows survived cascade'; end if;
 if not exists(select 1 from public.training_sessions where id=tb and user_id=b and shared_session_id=s)
    or not exists(select 1 from public.session_results where session_id=s and user_id=b)
    or not exists(select 1 from public.program_group_results where post_id=post and user_id=b)
    or not exists(select 1 from public.program_group_results where post_id=orphan_post and user_id=b)
    or not exists(select 1 from public.workset_chat_messages where id=mb and body='B retained content')
    or not exists(select 1 from public.workset_chat_messages where id=md and body='B direct content')
    or not exists(select 1 from public.workset_chats where id=direct and direct_pair='deleted:'||direct::text)
    or not exists(select 1 from public.workset_notifications where id=nb)
    or exists(select 1 from public.workset_notifications where id=na)
 then raise exception 'survivor data lost or departing notification leaked'; end if;
end $$;
-- Exercise actual service_role privileges, not just superuser execution.
set local role service_role;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-000000000001';
 token uuid;
begin
 select lease_token into token from workset_deletion_private.requests where account_id=a;
 perform public.workset_prepare_shared_erasure(a,token);
end $$;
rollback;
