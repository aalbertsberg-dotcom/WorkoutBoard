-- Candidate: narrow community directory and friend requests, without exposing emails
-- or private workout history. Deploy only with the community moderation gate.
begin;
create schema if not exists workset_social_private;
revoke all on schema workset_social_private from public,anon,authenticated;
grant usage on schema workset_social_private to authenticated;
create function workset_social_private.public_name(preferred text, fallback text)
returns text language sql immutable security invoker set search_path='' as $$
 select case when nullif(btrim(preferred),'') is not null and position('@' in preferred)=0 then left(btrim(preferred),80)
 when nullif(btrim(fallback),'') is not null and position('@' in fallback)=0 then left(btrim(fallback),80)
 else 'WorkSet member' end
$$;
revoke all on function workset_social_private.public_name(text,text) from public,anon,authenticated;

alter table public.profiles add column community_share_badges boolean not null default false;
-- A separate explicit opt-in is required. Only badge identifiers are projected,
-- never the underlying dates, workout JSON, or personal records.
create function workset_social_private.member_badges(p_user uuid)
returns text[] language sql stable security invoker set search_path='' as $$
 with completed as (
   select distinct on (coalesce('legacy:'||t.legacy_log_id::text,'session:'||t.id::text))
     t.id,t.shared_session_id,t.workout,
     coalesce(t.session_date,(t.completed_at at time zone 'UTC')::date) as training_day,
     (coalesce(t.started_at,t.completed_at) at time zone 'UTC')::date as start_day,
     (t.completed_at at time zone 'UTC')::date as finish_day
   from public.training_sessions t where t.user_id=p_user and t.completed_at is not null
   order by coalesce('legacy:'||t.legacy_log_id::text,'session:'||t.id::text),t.id
 ), stats as (
   select count(*) as total,count(*) filter(where shared_session_id is not null) as team,
     count(distinct start_day) filter(where start_day<=finish_day
       and coalesce(nullif(workout->>'library_daily_date',''),start_day::text)=start_day::text
       and workout->>'library_workout_id'=(array['wb-369','wb-wallball-intervals','wb-hop-squat','wb-snatch-box','wb-he-aint-heavy','wb-team-three','wb-carry-snatch','wb-run-wallball','wb-run-sandbag'])[1+mod(mod(start_day-date '1970-01-01',9)+9,9)]) as wod
   from completed
 ), goal_weeks as (
   select date_trunc('week',training_day::timestamp)::date as week
   from completed group by 1 having count(distinct training_day)>=3
 ), runs as (
   select week-(7*row_number() over(order by week))::integer as streak_group from goal_weeks
 ), best as (
   select coalesce(max(n),0) as weeks from (select count(*) n from runs group by streak_group) x
 )
 select coalesce(array_agg(b.id order by b.seq) filter(where b.earned),'{}'::text[])
 from stats cross join best cross join lateral (values
  (1,'wod-first',stats.wod>=1),(2,'wod-10',stats.wod>=10),(3,'wod-25',stats.wod>=25),(4,'wod-50',stats.wod>=50),
  (5,'training-10',stats.total>=10),(6,'training-25',stats.total>=25),(7,'training-50',stats.total>=50),
  (8,'team-10',stats.team>=10),(9,'consistency-4',best.weeks>=4)
 ) b(seq,id,earned)
$$;
revoke all on function workset_social_private.member_badges(uuid) from public,anon,authenticated;

create function workset_social_private.community_people(p_query text,p_limit integer)
returns table(user_id uuid,display_name text,completed_workouts bigint,relationship text,badge_ids text[])
language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or not exists(select 1 from public.profiles p where p.id=caller and p.community_opt_in is true) then
  raise exception 'Community participation required' using errcode='42501';
 end if;
 return query
 select p.id,n.name,
  (select count(distinct a.training_session_id) from public.community_activity a join public.training_sessions t
    on t.id=a.training_session_id and t.user_id=p.id and t.completed_at is not null where a.user_id=p.id),
  case when f.status='accepted' then 'friends'
       when f.status='pending' and f.requester_user_id=caller then 'pending'
       when f.status='pending' then 'incoming'
       when f.status='declined' then 'unavailable' else 'none' end,
  case when p.community_share_badges then workset_social_private.member_badges(p.id) else '{}'::text[] end
 from public.profiles p
 cross join lateral (select workset_social_private.public_name(p.community_display_name,p.display_name) as name) n
 left join public.workset_friendships f on least(f.requester_user_id,f.addressee_user_id)=least(caller,p.id)
  and greatest(f.requester_user_id,f.addressee_user_id)=greatest(caller,p.id)
 where p.id<>caller and p.community_opt_in is true
 and (coalesce(btrim(p_query),'')='' or strpos(lower(n.name),lower(left(btrim(p_query),80)))>0)
 order by n.name,p.id limit greatest(1,least(coalesce(p_limit,30),50));
end
$$;
create function workset_social_private.request_community_friend(p_target uuid)
returns text language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); caller_name text; target_name text; existing public.workset_friendships%rowtype;
begin
 if caller is null or p_target is null or p_target=caller then raise exception 'Member unavailable' using errcode='42501'; end if;
 -- Serialize opposite-direction requests to the same unordered pair.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(caller,p_target)::text||':'||greatest(caller,p_target)::text,0));
 -- Lock both profiles in stable order so an opt-out cannot race a new request.
 perform p.id from public.profiles p where p.id in (caller,p_target) order by p.id for update;
 select workset_social_private.public_name(p.community_display_name,p.display_name) into caller_name
 from public.profiles p where p.id=caller and p.community_opt_in is true;
 select workset_social_private.public_name(p.community_display_name,p.display_name) into target_name
 from public.profiles p where p.id=p_target and p.community_opt_in is true;
 if caller_name is null or target_name is null then raise exception 'Member unavailable' using errcode='42501'; end if;
 select * into existing from public.workset_friendships f where least(f.requester_user_id,f.addressee_user_id)=least(caller,p_target)
 and greatest(f.requester_user_id,f.addressee_user_id)=greatest(caller,p_target) for update;
 if found then
  return case when existing.status='accepted' then 'friends' when existing.status='declined' then 'unavailable'
   when existing.requester_user_id=caller then 'pending' else 'incoming' end;
 end if;
 insert into public.workset_friendships(requester_user_id,addressee_user_id,requester_display_name,addressee_display_name,status)
 values(caller,p_target,caller_name,target_name,'pending') on conflict do nothing;
 -- The legacy email route may have inserted concurrently; read the actual state.
 select * into existing from public.workset_friendships f where least(f.requester_user_id,f.addressee_user_id)=least(caller,p_target)
 and greatest(f.requester_user_id,f.addressee_user_id)=greatest(caller,p_target);
 return case when existing.status='accepted' then 'friends' when existing.status='declined' then 'unavailable'
 when existing.requester_user_id=caller then 'pending' else 'incoming' end;
end
$$;
revoke all on function workset_social_private.community_people(text,integer),workset_social_private.request_community_friend(uuid) from public,anon,authenticated;
grant execute on function workset_social_private.community_people(text,integer),workset_social_private.request_community_friend(uuid) to authenticated;
create function public.workset_community_people(p_query text default '',p_limit integer default 30)
returns table(user_id uuid,display_name text,completed_workouts bigint,relationship text,badge_ids text[])
language sql stable security invoker set search_path='' as $$
 select * from workset_social_private.community_people(p_query,p_limit)
$$;
create function public.workset_request_community_friend(p_target uuid)
returns text language sql security invoker set search_path='' as $$
 select workset_social_private.request_community_friend(p_target)
$$;
revoke all on function public.workset_community_people(text,integer),public.workset_request_community_friend(uuid) from public,anon,authenticated;
grant execute on function public.workset_community_people(text,integer),public.workset_request_community_friend(uuid) to authenticated;
commit;
