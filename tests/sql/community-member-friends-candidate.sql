\set ON_ERROR_STOP on
\ir ../../docs/release-review/community-member-friends-candidate.sql
begin;
-- Community fixture actors are retained, the earlier test's post transaction rolled back.
insert into public.community_activity(id,user_id,training_session_id,title,display_name,summary) values
 ('71000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','72000000-0000-4000-8000-000000000001','Fixture A','Member','{}'),
 ('71000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','72000000-0000-4000-8000-000000000002','Fixture B','Published B','{}');
set role authenticated;
select public.fixture_community_login(1);
select public.workset_username_friend('ensure');
do $$declare a uuid:='71000000-0000-4000-8000-000000000001';b uuid:='71000000-0000-4000-8000-000000000002';peer uuid:='50000000-0000-4000-8000-000000000002';r jsonb;begin
 r:=public.workset_community_members(array[a,b]);
 if jsonb_array_length(r)<>2 or not exists(select 1 from jsonb_array_elements(r) x where x->>'post_id'=a::text and x->>'username' like 'member-%') or not exists(select 1 from jsonb_array_elements(r) x where x->>'post_id'=b::text and x->>'username' is null) then raise exception 'Visible current username join failed';end if;
 if exists(select 1 from jsonb_array_elements(r) x cross join lateral jsonb_object_keys(x) k where k not in ('post_id','user_id','username','status')) then raise exception 'Private identity leaked';end if;
 if public.workset_community_friend(b,peer,'status')->>'status'<>'none' then raise exception 'Not friends';end if;
 if public.workset_community_friend(a,peer,'send')->>'status'<>'unavailable' then raise exception 'Mismatched post owner allowed';end if;
 if public.workset_community_friend(b,peer,'send')->>'status'<>'outgoing' or public.workset_community_friend(b,peer,'send')->>'status'<>'outgoing' then raise exception 'Direct send/dedupe failed';end if;
 if public.workset_community_friend(b,peer,'cancel')->>'status'<>'none' then raise exception 'Cancel failed';end if;
 if public.workset_community_friend(b,peer,'send')->>'status'<>'outgoing' then raise exception 'Resend failed';end if;
end$$;
select public.fixture_community_login(2);
do $$declare a uuid:='71000000-0000-4000-8000-000000000001';peer uuid:='50000000-0000-4000-8000-000000000001';begin
 if public.workset_community_friend(a,peer,'status')->>'status'<>'incoming' then raise exception 'Incoming missing';end if;
 if public.workset_community_friend(a,peer,'cancel')->>'status'<>'incoming' then raise exception 'Recipient canceled sender request';end if;
 if public.workset_community_friend(a,peer,'send')->>'status'<>'incoming' then raise exception 'Crossing autoaccepted';end if;
 if public.workset_community_friend(a,peer,'accept')->>'status'<>'accepted' then raise exception 'Acceptance failed';end if;
end$$;
select public.fixture_community_login(1);
do $$declare b uuid:='71000000-0000-4000-8000-000000000002';peer uuid:='50000000-0000-4000-8000-000000000002';begin
 if public.workset_community_friend(b,peer,'status')->>'status'<>'accepted' then raise exception 'Friend state missing';end if;
 if public.workset_community_friend(b,peer,'remove')->>'status'<>'none' then raise exception 'Remove failed';end if;
 if public.workset_community_friend(b,peer,'send')->>'status'<>'outgoing' then raise exception 'Send failed';end if;
end$$;
select public.fixture_community_login(2);
do $$declare a uuid:='71000000-0000-4000-8000-000000000001';peer uuid:='50000000-0000-4000-8000-000000000001';begin
 if public.workset_community_friend(a,peer,'decline')->>'status'<>'declined' then raise exception 'Decline failed';end if;
 if public.workset_community_friend(a,peer,'send')->>'status'<>'declined' then raise exception 'Declined request revived';end if;
 perform public.workset_set_user_block(peer,true,auth.uid(),'Fixture');
 if public.workset_community_members(array[a])<>'[]'::jsonb or public.workset_community_friend(a,peer,'send')->>'status'<>'unavailable' then raise exception 'Blocked identity or send exposed';end if;
 if workset_username_private.community_member(a,peer,'status')->>'status'<>'unavailable' then raise exception 'Private helper bypassed visibility';end if;
end$$;
select public.fixture_community_login(3,true);
do $$begin
 begin perform public.workset_community_members(array['71000000-0000-4000-8000-000000000001'::uuid]);raise exception 'Guest identity allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.workset_community_members(uuid[])','EXECUTE') or has_function_privilege('service_role','public.workset_community_friend(uuid,uuid,text)','EXECUTE') then raise exception 'Unexpected RPC grant';end if;
 if has_table_privilege('authenticated','workset_username_private.handles','SELECT') then raise exception 'Registry exposed';end if;
 if exists(select 1 from workset_deletion_private.final_erasure_authorizations) then raise exception 'Deletion activated';end if;
end$$;
rollback;
\echo 'PASS Community identity join, direct send by post owner (including no handle), four states, cancel/decline/remove, crossing/dedupe, guest/block and registry ACL'
