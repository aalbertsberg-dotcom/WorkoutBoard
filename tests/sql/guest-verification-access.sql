\set ON_ERROR_STOP on
-- Synthetic PostgreSQL-only fixture. No Supabase account, email or network access.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema workset_deletion_gate;
grant usage on schema auth,workset_deletion_gate to authenticated;
create table auth.users(id uuid primary key,email text,is_anonymous boolean not null,email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id));
create function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create function workset_deletion_gate.current_account_active() returns boolean language sql stable security definer set search_path to '' as $$
 select exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id')
$$;
create function public.workset_require_active_data_request() returns void language plpgsql as $$begin
 if current_user='authenticated' and not workset_deletion_gate.current_account_active() then raise insufficient_privilege;end if;
end$$;
revoke all on function public.workset_require_active_data_request() from public,anon;
grant execute on function public.workset_require_active_data_request() to authenticated;
create table public.profiles(id uuid primary key,display_name text,community_opt_in boolean not null default false,community_share_bodyweight boolean not null default false);
create table public.program_library(id integer primary key,owner_user_id uuid,visibility text not null);
create table public.training_sessions(id integer primary key,user_id uuid,shared_session_id uuid,title text);
create table public.workset_chats(id integer primary key,title text);
do $$declare t text;begin
 foreach t in array array['profiles','program_library','training_sessions','workset_chats'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select,insert,update on public.%I to authenticated',t);
 end loop;
end$$;
create policy profile_owner on public.profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy program_read on public.program_library for select to authenticated using(visibility in ('system','community') or owner_user_id=auth.uid());
create policy program_write on public.program_library for insert to authenticated with check(owner_user_id=auth.uid());
create policy training_owner on public.training_sessions for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
-- Even deliberately permissive community policies cannot bypass the new gate.
create policy chat_fixture on public.workset_chats for all to authenticated using(true) with check(true);
insert into auth.users values ('10000000-0000-4000-8000-000000000001',null,true,null),('10000000-0000-4000-8000-000000000002','peer@example.invalid',false,now());
insert into auth.sessions values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002');
insert into public.profiles(id,display_name) select id,'Fixture' from auth.users;
insert into public.program_library values (1,null,'system'),(2,'10000000-0000-4000-8000-000000000002','community');
insert into public.training_sessions values (1,'10000000-0000-4000-8000-000000000002',null,'Peer workout');
insert into public.workset_chats values (1,'Private peer chat');
\ir ../../docs/release-review/guest-verification-access-candidate.sql

set role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","session_id":"20000000-0000-4000-8000-000000000001","is_anonymous":true}',false);
select set_config('request.path','/training_sessions',false);
do $$begin
 perform public.workset_require_active_data_request();
 if public.workset_edge_email_verified() then raise exception 'Guest incorrectly verified';end if;
 if exists(select 1 from public.workset_chats) then raise exception 'Guest read community chat';end if;
 if exists(select 1 from public.training_sessions) then raise exception 'Guest read peer workout';end if;
 if (select count(*) from public.program_library)<>1 then raise exception 'Guest library visibility incorrect';end if;
 update public.profiles set display_name='Guest training' where id=auth.uid();
 insert into public.training_sessions values (2,auth.uid(),null,'My workout');
 insert into public.program_library values (3,auth.uid(),'private');
 begin insert into public.workset_chats values (2,'Blocked');raise exception 'Guest wrote chat';exception when insufficient_privilege then null;end;
 begin update public.profiles set community_opt_in=true where id=auth.uid();raise exception 'Guest enabled community sharing';exception when insufficient_privilege then null;end;
 begin insert into public.program_library values (4,auth.uid(),'community');raise exception 'Guest published program';exception when insufficient_privilege then null;end;
 begin insert into public.training_sessions values (3,auth.uid(),gen_random_uuid(),'Shared workout');raise exception 'Guest linked shared session';exception when insufficient_privilege then null;end;
 perform set_config('request.path','/rpc/workset_complete_workout',false);perform public.workset_require_active_data_request();
 begin
  perform set_config('request.path','/rpc/send_workset_message',false);
  begin perform public.workset_require_active_data_request();raise exception 'Guest passed community RPC gate';exception when insufficient_privilege then null;end;
  perform set_config('request.path','/rpc/admin_reset_training',false);
  begin perform public.workset_require_active_data_request();raise exception 'Guest passed sensitive RPC gate';exception when insufficient_privilege then null;end;
 end;
end$$;
reset role;
-- Model the provider's successful same-UUID verification, not a live Auth change.
update auth.users set is_anonymous=false,email='guest@example.invalid',email_confirmed_at=now() where id='10000000-0000-4000-8000-000000000001';
set role authenticated;
do $$begin
 if public.workset_edge_email_verified() then raise exception 'Stale guest token unlocked community';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","session_id":"20000000-0000-4000-8000-000000000001","is_anonymous":false}',false);
do $$begin
 if not public.workset_edge_email_verified() then raise exception 'Verified same-owner session rejected';end if;
 if (select count(*) from public.training_sessions where title='My workout')<>1 then raise exception 'Upgrade lost guest workout';end if;
 if (select count(*) from public.training_sessions)<>1 then raise exception 'Upgrade exposed peer workout';end if;
 if (select count(*) from public.workset_chats)<>1 then raise exception 'Verified community access not restored';end if;
 perform public.workset_require_active_data_request();
end$$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","session_id":"20000000-0000-4000-8000-000000000002","is_anonymous":false}',false);
do $$begin
 if public.workset_edge_email_verified() then raise exception 'Wrong-owner session verified';end if;
 begin perform public.workset_require_active_data_request();raise exception 'Wrong-owner session allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
\echo 'Guest verification isolation and same-owner workout preservation PASS'
