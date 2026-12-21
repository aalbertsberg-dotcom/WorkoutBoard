\set ON_ERROR_STOP on
-- Isolated PostgreSQL only; no hosted users or email.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,email text,is_anonymous boolean not null,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create schema workset_deletion_gate;
create schema workset_deletion_private;
create table workset_deletion_private.requests(account_id uuid primary key,status text);
create function workset_deletion_gate.current_account_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=auth.uid() and d.status<>'active')
$$;
create function workset_deletion_gate.current_email_verified() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'is_anonymous','false')='false' and exists(select 1 from auth.users u where u.id=auth.uid() and u.is_anonymous is false and u.email is not null and u.email_confirmed_at is not null)
$$;
create schema workset_moderation_private;
create table workset_moderation_private.social_restrictions(user_id uuid,expires_at timestamptz);
create function workset_moderation_private.assert_shareable_text(p_text text) returns void language plpgsql as $$begin if p_text='fixture-blocked' then raise exception 'Filtered' using errcode='22023';end if;end$$;
create schema workset_block_private;
create table workset_block_private.blocks(a uuid,b uuid,primary key(a,b));
create function workset_block_private.pair_blocked(a uuid,b uuid) returns boolean language sql stable as $$select exists(select 1 from workset_block_private.blocks x where (x.a=$1 and x.b=$2) or (x.a=$2 and x.b=$1))$$;
create function workset_block_private.lock_pair(a uuid,b uuid) returns void language sql as $$select pg_advisory_xact_lock(hashtextextended('workset-block:'||least(a,b)::text||':'||greatest(a,b)::text,0))$$;
create table public.profiles(id uuid primary key,display_name text);
create table public.shared_sessions(id uuid,host_user_id uuid,status text);
create table public.together_invites(id uuid default gen_random_uuid(),session_id uuid,sender_user_id uuid,recipient_user_id uuid,sender_display_name text,status text,created_at timestamptz,responded_at timestamptz,unique(session_id,recipient_user_id));
\ir ../../supabase/migrations/20261110_workset_friends.sql
\ir ../../docs/username-friend-requests.sql
-- Fixtures use the same authorization predicates as production and the actual
-- relationship schema and unique pair index. All data is disposable.
insert into auth.users(id,email,is_anonymous,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','a@example.invalid',false,now()),
 ('10000000-0000-4000-8000-000000000002','b@example.invalid',false,now()),
 ('10000000-0000-4000-8000-000000000003','c@example.invalid',false,now()),
 ('10000000-0000-4000-8000-000000000004',null,true,null);
insert into auth.sessions(id,user_id) select ('20000000-0000-4000-8000-00000000000'||right(id::text,1))::uuid,id from auth.users;
create function public.fixture_login(n int,guest boolean default false) returns text language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub','10000000-0000-4000-8000-00000000000'||n,'session_id','20000000-0000-4000-8000-00000000000'||n,'is_anonymous',guest)::text,false)
$$;
set role authenticated;
select public.fixture_login(4,true);
do $$begin
 begin perform public.workset_username_friend('claim','guest-member');raise exception 'Guest claimed username';exception when insufficient_privilege then null;end;
 begin perform public.workset_username_friend('lookup','alpha');raise exception 'Guest searched directory';exception when insufficient_privilege then null;end;
end$$;
select public.fixture_login(1);
do $$begin
 if public.workset_username_friend('lookup','bravo')->>'status'<>'choose_username' then raise exception 'Unclaimed user searched';end if;
 if public.workset_username_friend('claim','Guest-0208080A')->>'status'<>'invalid' then raise exception 'Reserved name allowed';end if;
 if public.workset_username_friend('claim','Alpha')->>'username'<>'alpha' then raise exception 'Claim failed';end if;
 if public.workset_username_friend('claim','changed')->>'username'<>'alpha' then raise exception 'Username changed';end if;
 if public.workset_username_friend('lookup','ALPHA')->>'status'<>'self' then raise exception 'Self search allowed';end if;
 begin perform public.workset_username_friend('send','fixture-blocked');exception when insufficient_privilege then null;end;
 begin perform * from workset_username_private.handles;raise exception 'Directory exposed';exception when insufficient_privilege then null;end;
end$$;
select public.fixture_login(2);
do $$begin
 if public.workset_username_friend('claim','ALPHA')->>'status'<>'unavailable' then raise exception 'Duplicate claim allowed';end if;
 if public.workset_username_friend('claim','bravo')->>'username'<>'bravo' then raise exception 'Second claim failed';end if;
 if public.workset_username_friend('lookup','alp')->>'status'<>'unavailable' then raise exception 'Partial lookup matched';end if;
 if public.workset_username_friend('lookup','ALPHA')<>jsonb_build_object('status','found','username','alpha') then raise exception 'Exact lookup returned unexpected data';end if;
 if public.workset_username_friend('send','alpha')->>'status'<>'outgoing' then raise exception 'Send failed';end if;
 if public.workset_username_friend('send','alpha')->>'status'<>'outgoing' or (select count(*) from public.workset_friendships)<>1 then raise exception 'Duplicate request';end if;
 begin perform public.respond_workset_friend_request((select id from public.workset_friendships),'accepted');raise exception 'Sender accepted own request';exception when insufficient_privilege then null;end;
end$$;
select public.fixture_login(1);
do $$declare req uuid;begin
 if public.workset_username_friend('send','bravo')->>'status'<>'incoming' then raise exception 'Crossing request autoaccepted';end if;
 select id into req from public.workset_friendships where status='pending';
 if public.respond_workset_friend_request(req,'accepted')<>'accepted' then raise exception 'Accept failed';end if;
 if public.workset_username_friend('lookup','bravo')->>'status'<>'accepted' then raise exception 'Accepted state missing';end if;
end$$;
select public.fixture_login(3);
do $$begin
 if exists(select 1 from public.workset_friendships) then raise exception 'Third-party relationship exposed';end if;
 if public.workset_username_friend('claim','charlie')->>'status'<>'claimed' then raise exception 'Third claim failed';end if;
 if public.workset_username_friend('send','alpha')->>'status'<>'outgoing' then raise exception 'Third send failed';end if;
end$$;
select public.fixture_login(1);
do $$declare req uuid;begin
 select id into req from public.workset_friendships where status='pending';
 if public.respond_workset_friend_request(req,'declined')<>'declined' then raise exception 'Decline failed';end if;
 if public.workset_username_friend('send','charlie')->>'status'<>'declined' then raise exception 'Declined pair unexpectedly reopened';end if;
end$$;
reset role;
insert into workset_block_private.blocks values('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001');
set role authenticated;
select public.fixture_login(1);
do $$begin
 if public.workset_username_friend('lookup','bravo')->>'status'<>'unavailable' or public.workset_username_friend('send','bravo')->>'status'<>'unavailable' then raise exception 'Block bypass';end if;
end$$;
reset role;
update auth.users set email_confirmed_at=null where id='10000000-0000-4000-8000-000000000003';
set role authenticated;
do $$begin
 if public.workset_username_friend('lookup','charlie')->>'status'<>'unavailable' then raise exception 'Unverified target visible';end if;
end$$;
reset role;
update auth.sessions set not_after=now()-interval '1 minute' where user_id='10000000-0000-4000-8000-000000000001';
set role authenticated;
do $$begin
 begin perform public.workset_username_friend('mine');raise exception 'Revoked session accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.workset_username_friend(text,text)','execute')
 or has_table_privilege('authenticated','workset_username_private.handles','select')
 or has_table_privilege('authenticated','workset_username_private.handles','insert')
 or has_function_privilege('authenticated','workset_username_private.eligible(uuid)','execute')
 or has_table_privilege('authenticated','public.workset_friendships','update') then raise exception 'Unexpected privilege';end if;
end$$;
\echo 'Verified username claims, requests, response permissions, and isolation PASS'
