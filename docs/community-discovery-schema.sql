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

create function workset_social_private.community_people(p_query text,p_limit integer)
returns table(user_id uuid,display_name text,completed_workouts bigint,relationship text)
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
       when f.status='declined' then 'unavailable' else 'none' end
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
returns table(user_id uuid,display_name text,completed_workouts bigint,relationship text)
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
