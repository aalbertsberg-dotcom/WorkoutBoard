\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.profiles(id uuid primary key,display_name text,community_display_name text,community_opt_in boolean);
create table public.training_sessions(id uuid primary key,user_id uuid,completed_at timestamptz, legacy_log_id uuid, shared_session_id uuid, workout jsonb, session_date date, started_at timestamptz);
create table public.community_activity(user_id uuid,training_session_id uuid);
create table public.workset_friendships(id uuid primary key default gen_random_uuid(),requester_user_id uuid,addressee_user_id uuid,requester_display_name text,addressee_display_name text,status text);
create unique index pair_unique on public.workset_friendships(least(requester_user_id,addressee_user_id),greatest(requester_user_id,addressee_user_id));
alter table public.profiles enable row level security;
alter table public.training_sessions enable row level security;
alter table public.community_activity enable row level security;
alter table public.workset_friendships enable row level security;
\ir ../../docs/community-discovery-schema.sql
insert into public.profiles(id,display_name,community_display_name,community_opt_in) values
 ('00000000-0000-4000-8000-000000000001','First',null,true),
 ('00000000-0000-4000-8000-000000000002','private@example.test','Runner',true),
 ('00000000-0000-4000-8000-000000000003','Hidden',null,false),
 ('00000000-0000-4000-8000-000000000004','email@example.test',null,true);
insert into public.training_sessions(id,user_id,completed_at) values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000002',now()),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002',now()),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000002',null);
insert into public.community_activity values
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000013');
-- Add ten historical qualifying completions to the opted-in runner.
insert into public.training_sessions(id,user_id,completed_at,started_at,session_date,workout)
select gen_random_uuid(),'00000000-0000-4000-8000-000000000002',
 d::timestamp at time zone 'UTC',d::timestamp at time zone 'UTC',d,
 jsonb_build_object('library_workout_id',(array['wb-369','wb-wallball-intervals','wb-hop-squat','wb-snatch-box','wb-he-aint-heavy','wb-team-three','wb-carry-snatch','wb-run-wallball','wb-run-sandbag'])[1+mod(mod(d-date '1970-01-01',9)+9,9)])
from (select date '2026-11-01'+i as d from generate_series(0,9) i) x;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$
declare b uuid:='00000000-0000-4000-8000-000000000002'; hidden uuid:='00000000-0000-4000-8000-000000000003';
begin
 if (select count(*) from public.workset_community_people('',30))<>2 then raise exception 'Opt-in filtering failed'; end if;
 if (select cardinality(badge_ids) from public.workset_community_people('Runner',30))<>0 then raise exception 'Badge sharing must default off'; end if;
 if (select completed_workouts from public.workset_community_people('Runner',30))<>1 then raise exception 'Private/duplicate/unfinished activity counted'; end if;
 if exists(select 1 from public.workset_community_people('',30) where display_name like '%@%') then raise exception 'Email exposed'; end if;
 if public.workset_request_community_friend(b)<>'pending' or public.workset_request_community_friend(b)<>'pending' then raise exception 'Idempotent request failed'; end if;
 begin perform public.workset_request_community_friend(hidden);raise exception 'Hidden user requested'; exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin
 if public.workset_request_community_friend('00000000-0000-4000-8000-000000000001')<>'incoming' then raise exception 'Consent bypass'; end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$begin
 begin perform public.workset_community_people('',30);raise exception 'Opted-out requester discovered members'; exception when insufficient_privilege then null; end;
end$$;
reset role;
update public.profiles set community_share_badges=true where id='00000000-0000-4000-8000-000000000002';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 if not (select badge_ids @> array['wod-first','wod-10','training-10'] and not (badge_ids @> array['wod-25']) from public.workset_community_people('Runner',30)) then raise exception 'Badge projection incorrect'; end if;
 if has_function_privilege('authenticated','workset_social_private.member_badges(uuid)','execute') then raise exception 'Private badge helper exposed'; end if;
end$$;
reset role;
update public.profiles set community_share_badges=false where id='00000000-0000-4000-8000-000000000002';
set role authenticated;
do $$begin
 if (select cardinality(badge_ids) from public.workset_community_people('Runner',30))<>0 then raise exception 'Badge opt-out ignored'; end if;
end$$;
reset role;
update public.workset_friendships set status='declined';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 if public.workset_request_community_friend('00000000-0000-4000-8000-000000000002')<>'unavailable' then raise exception 'Decline overridden'; end if;
end$$;
reset role;
update public.profiles set community_opt_in=false where id='00000000-0000-4000-8000-000000000002';
set role authenticated;
do $$begin
 if exists(select 1 from public.workset_community_people('Runner',30)) then raise exception 'Opt-out ignored'; end if;
 begin perform public.workset_request_community_friend('00000000-0000-4000-8000-000000000002');raise exception 'Opt-out request allowed'; exception when insufficient_privilege then null; end;
end$$;
reset role;
do $$begin
 if (select count(*) from public.workset_friendships)<>1 then raise exception 'Duplicate friendships'; end if;
 if has_function_privilege('anon','public.workset_community_people(text,integer)','execute') or has_function_privilege('anon','public.workset_request_community_friend(uuid)','execute') then raise exception 'Anonymous access'; end if;
end$$;
