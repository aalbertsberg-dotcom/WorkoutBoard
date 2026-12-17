-- Candidate: install after all three community schemas and the canonical account access gate.
begin;
create or replace function workset_moderation_private.report_content(p_kind text,p_target uuid,p_reason text,p_expected_user uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid; snapshot text; receipt uuid;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or p_target is null
 or p_kind is null or p_kind not in ('message','community_post')
 or p_reason is null or p_reason not in ('harassment','spam','inappropriate','other') then
  raise exception 'Invalid report' using errcode='42501';
 end if;
 -- Serialize reports from each account for retry and daily-limit safety.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-report:'||caller::text,0));
 select r.id into receipt from public.workset_content_reports r
 where r.reporter_user_id=caller and r.content_kind=p_kind and r.content_id=p_target;
 if found then return receipt; end if;
 if p_kind='message' then
  select m.sender_user_id,left(m.body,2000) into subject,snapshot
  from public.workset_chat_messages m
  where m.id=p_target and not workset_block_private.pair_blocked(caller,m.sender_user_id)
  and workset_block_private.direct_chat_visible(m.chat_id) and exists(select 1 from public.workset_chat_members cm
    where cm.chat_id=m.chat_id and cm.user_id=caller);
 else
  select a.user_id,left(coalesce(a.title,''),2000) into subject,snapshot
  from public.community_activity a join public.profiles p on p.id=a.user_id and p.community_opt_in is true
  where a.id=p_target and not workset_block_private.pair_blocked(caller,a.user_id);
 end if;
 if subject is null or subject=caller then raise exception 'Content unavailable for reporting' using errcode='42501'; end if;
 if (select count(*) from public.workset_content_reports r where r.reporter_user_id=caller and r.created_at>=now()-interval '24 hours')>=20 then
  raise exception 'Report limit reached. Contact support for urgent additional reports.' using errcode='22023';
 end if;
 insert into public.workset_content_reports(reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence)
 values(caller,subject,p_kind,p_target,p_reason,coalesce(snapshot,'')) returning id into receipt;
 return receipt;
end
$$;
create or replace function workset_moderation_private.resolve_report(p_report uuid,p_action text,p_expected_user uuid)
returns text language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); report public.workset_content_reports%rowtype; chat uuid; removed_body text;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_action is null or p_action not in ('dismissed','removed') then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select * into report from public.workset_content_reports where id=p_report for update;
 if not found then raise exception 'Report unavailable' using errcode='22023'; end if;
 if report.status<>'pending' then
  if report.status=p_action then return report.status; end if;
  raise exception 'Report already resolved' using errcode='22023';
 end if;
 if p_action='removed' then
  if report.content_kind='message' then
   delete from public.workset_chat_messages where id=report.content_id and sender_user_id=report.reported_user_id
   returning chat_id,body into chat,removed_body;
   -- Remove stale previews of this specific message without touching other chats.
   if chat is not null then
    delete from public.workset_notifications where kind='message' and related_id=chat
     and actor_user_id=report.reported_user_id and body=left(removed_body,140);
   end if;
  else
   -- Only the shared post, never the underlying completed workout.
   delete from public.community_activity where id=report.content_id and user_id=report.reported_user_id;
  end if;
 end if;
 update public.workset_content_reports set status=p_action,resolved_at=now(),resolved_by=caller where id=p_report;
 return p_action;
end
$$;
create or replace function workset_moderation_private.restrict_reported_member(p_report uuid,p_days integer,p_expected_user uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid; until_time timestamptz;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_days is null or p_days not in (0,1,7,30) then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select reported_user_id into subject from public.workset_content_reports where id=p_report and status='removed' for update;
 if not found or subject=caller then raise exception 'Resolved removal report required' using errcode='22023';end if;
 if p_days=0 then
  delete from workset_moderation_private.social_restrictions where user_id=subject;
  return now();
 end if;
 until_time:=now()+make_interval(days=>p_days);
 insert into workset_moderation_private.social_restrictions values(subject,p_report,until_time,caller)
 on conflict(user_id) do update set expires_at=greatest(workset_moderation_private.social_restrictions.expires_at,excluded.expires_at),report_id=excluded.report_id,imposed_by=excluded.imposed_by
 returning expires_at into until_time;
 return until_time;
end
$$;
create or replace function workset_block_private.set_block(p_peer uuid,p_block boolean,p_expected_user uuid,p_label text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or not workset_deletion_gate.current_account_active() or caller is distinct from p_expected_user or p_peer is null or p_peer=caller or p_block is null
 or not exists(select 1 from auth.users u where u.id=p_peer) then raise exception 'Member unavailable' using errcode='42501'; end if;
 perform workset_block_private.lock_pair(caller,p_peer);
 if p_block then
  insert into public.workset_user_blocks(blocker_user_id,blocked_user_id,blocked_display_name)
  values(caller,p_peer,case when nullif(btrim(p_label),'') is not null and strpos(p_label,'@')=0 then left(btrim(p_label),80) else 'WorkSet member' end) on conflict do nothing;
 else
  delete from public.workset_user_blocks where blocker_user_id=caller and blocked_user_id=p_peer;
 end if;
 return p_block;
end
$$;
-- New tables were created after the account lifecycle's original RLS sweep.
create policy workset_active_account_gate on public.workset_content_reports as restrictive for all to authenticated using((select workset_deletion_gate.current_account_active())) with check((select workset_deletion_gate.current_account_active()));
create policy workset_active_account_gate on public.workset_user_blocks as restrictive for all to authenticated using((select workset_deletion_gate.current_account_active())) with check((select workset_deletion_gate.current_account_active()));
alter table workset_moderation_private.text_rules enable row level security;
alter table workset_moderation_private.social_restrictions enable row level security;
-- Existing permissive public feed SELECT policy does not enforce opt-in.
-- An active owner can still manage their own posts; moderators use report-scoped evidence.
-- Profiles are owner-only. Evaluate the post's visibility without exposing profile rows.
-- Apply the same active-session and block restrictions even to direct helper calls.
create function workset_moderation_private.community_post_visible(p_post uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select workset_deletion_gate.current_account_active() and exists(
  select 1 from public.community_activity a
  left join public.profiles p on p.id=a.user_id
  where a.id=p_post
    and (a.user_id=auth.uid() or p.community_opt_in is true)
    and not workset_block_private.pair_blocked(auth.uid(),a.user_id)
 )
$$;
revoke all on function workset_moderation_private.community_post_visible(uuid) from public,anon,authenticated;
grant execute on function workset_moderation_private.community_post_visible(uuid) to authenticated;
create policy workset_community_opt_in_visibility on public.community_activity as restrictive for select to authenticated
using(workset_moderation_private.community_post_visible(id));
commit;
