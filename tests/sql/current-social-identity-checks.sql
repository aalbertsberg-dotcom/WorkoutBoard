-- Runs after the exact review candidate, in the disposable CI database.
set role authenticated;
select set_config('test.actor','00000000-0000-4000-8000-000000000001',false);
select set_config('test.active','yes',false);
select set_config('test.verified','yes',false);
do $$
declare m jsonb; f jsonb;
begin
 select public.workset_community_members(array['00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102']::uuid[]) into m;
 if jsonb_array_length(m)<>1 or m->0->>'display_name' is distinct from 'Current Athlete' or m->0->>'username' is distinct from 'peer-handle' or m->0->>'status' is distinct from 'accepted' then raise exception 'Visible current Community identity failed: %',m;end if;
 select public.workset_friend_identities(array['00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202']::uuid[]) into f;
 if jsonb_array_length(f)<>1 or f->0->>'display_name' is distinct from 'Current Athlete' or f->0->>'username' is distinct from 'peer-handle' then raise exception 'Relationship identity scope failed: %',f;end if;
 if workset_username_private.friend_identity('00000000-0000-4000-8000-000000000202') is not null then raise exception 'Direct unrelated friendship disclosure';end if;
 if workset_username_private.community_member('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000003','status') is distinct from '{"status":"unavailable"}'::jsonb then raise exception 'Mismatched author allowed';end if;
 if exists(select 1 from public.profiles where id='00000000-0000-4000-8000-000000000002') then raise exception 'Profile RLS weakened';end if;
end$$;
reset role;
update public.profiles set display_name='Renamed Athlete' where id='00000000-0000-4000-8000-000000000002';
set role authenticated;
do $$begin
 if public.workset_community_members(array['00000000-0000-4000-8000-000000000101']::uuid[])->0->>'display_name' is distinct from 'Renamed Athlete' then raise exception 'Existing post did not resolve new name';end if;
 if public.workset_friend_identities(array['00000000-0000-4000-8000-000000000201']::uuid[])->0->>'display_name' is distinct from 'Renamed Athlete' then raise exception 'Friend name did not refresh';end if;
end$$;
reset role;
update public.profiles set display_name='hidden@example.test' where id='00000000-0000-4000-8000-000000000002';
set role authenticated;
do $$begin
 if public.workset_community_members(array['00000000-0000-4000-8000-000000000101']::uuid[])->0->>'display_name' is not null then raise exception 'Email disclosed via Community';end if;
 if public.workset_friend_identities(array['00000000-0000-4000-8000-000000000201']::uuid[])->0->>'display_name' is not null then raise exception 'Email disclosed via friends';end if;
end$$;
reset role;
update public.profiles set display_name='Renamed Athlete',community_display_name='Intentional public alias' where id='00000000-0000-4000-8000-000000000002';
set role authenticated;
do $$begin
 if public.workset_community_members(array['00000000-0000-4000-8000-000000000101']::uuid[])->0->>'display_name' is distinct from 'Intentional public alias' then raise exception 'Explicit public alias overwritten';end if;
end$$;
reset role;
insert into workset_block_private.test_pairs values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set role authenticated;
do $$begin
 if public.workset_community_members(array['00000000-0000-4000-8000-000000000101']::uuid[]) is distinct from '[]'::jsonb then raise exception 'Blocked post visible';end if;
 if public.workset_friend_identities(array['00000000-0000-4000-8000-000000000201']::uuid[]) is distinct from '[]'::jsonb or workset_username_private.friend_identity('00000000-0000-4000-8000-000000000201') is not null then raise exception 'Blocked identity visible';end if;
end$$;
reset role;
delete from workset_block_private.test_pairs;
delete from workset_username_private.test_eligible where user_id='00000000-0000-4000-8000-000000000002';
set role authenticated;
do $$declare m jsonb; begin
 select public.workset_community_members(array['00000000-0000-4000-8000-000000000101']::uuid[])->0 into m;
 if m->>'status' is distinct from 'unavailable' or m ? 'display_name' or m->>'username' is not null then raise exception 'Restricted Community identity disclosed';end if;
 if public.workset_friend_identities(array['00000000-0000-4000-8000-000000000201']::uuid[]) is distinct from '[]'::jsonb then raise exception 'Restricted friend identity disclosed';end if;
 begin perform public.workset_friend_identities(array_fill('00000000-0000-4000-8000-000000000201'::uuid,array[101]));raise exception 'Unbounded identity batch';exception when sqlstate '22023' then null;end;
end$$;
select set_config('test.verified','no',false);
do $$begin
 begin perform public.workset_friend_identities(array[]::uuid[]);raise exception 'Unverified caller allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.workset_friend_identities(uuid[])','EXECUTE') or has_function_privilege('service_role','public.workset_friend_identities(uuid[])','EXECUTE') or not has_function_privilege('authenticated','public.workset_friend_identities(uuid[])','EXECUTE') then raise exception 'Unexpected public identity RPC grants';end if;
 if has_function_privilege('authenticated','workset_username_private.safe_display_name(text)','EXECUTE') then raise exception 'Private sanitizer exposed';end if;
 if (select display_name from public.community_activity where id='00000000-0000-4000-8000-000000000101') is distinct from 'Historic Athlete' or (select addressee_display_name from public.workset_friendships where id='00000000-0000-4000-8000-000000000201') is distinct from 'Historic Athlete' or (select username from workset_username_private.handles where user_id='00000000-0000-4000-8000-000000000002') is distinct from 'peer-handle' then raise exception 'Stored history or handle changed';end if;
end$$;
