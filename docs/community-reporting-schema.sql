-- Candidate reporting workflow. No arbitrary access to private conversations.
-- Blocking, moderation decisions, filtering and retention must be completed
-- before the public community is released.
begin;
create schema if not exists workset_moderation_private;
revoke all on schema workset_moderation_private from public,anon,authenticated;
grant usage on schema workset_moderation_private to authenticated;
create table public.workset_content_reports(
 id uuid primary key default gen_random_uuid(),
 reporter_user_id uuid not null references auth.users(id) on delete cascade,
 reported_user_id uuid not null references auth.users(id) on delete cascade,
 content_kind text not null check(content_kind in ('message','community_post')),
 content_id uuid not null,
 reason text not null check(reason in ('harassment','spam','inappropriate','other')),
 evidence text not null check(char_length(evidence)<=2000),
 status text not null default 'pending' check(status in ('pending','dismissed','removed')),
 resolved_at timestamptz,
 resolved_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(reporter_user_id,content_kind,content_id),
 check(reporter_user_id<>reported_user_id)
);
alter table public.workset_content_reports enable row level security;
revoke all on public.workset_content_reports from public,anon,authenticated;
grant select on public.workset_content_reports to authenticated;
create policy workset_reports_admin_read on public.workset_content_reports for select to authenticated
 using((select public.is_workout_admin()));
create function workset_moderation_private.report_content(p_kind text,p_target uuid,p_reason text,p_expected_user uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid; snapshot text; receipt uuid;
begin
 if caller is null or caller is distinct from p_expected_user or p_target is null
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
  where m.id=p_target and exists(select 1 from public.workset_chat_members cm
    where cm.chat_id=m.chat_id and cm.user_id=caller);
 else
  select a.user_id,left(coalesce(a.title,''),2000) into subject,snapshot
  from public.community_activity a join public.profiles p on p.id=a.user_id and p.community_opt_in is true
  where a.id=p_target;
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
revoke all on function workset_moderation_private.report_content(text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function workset_moderation_private.report_content(text,uuid,text,uuid) to authenticated;
create function public.workset_report_content(p_kind text,p_target uuid,p_reason text,p_expected_user uuid)
returns uuid language sql security invoker set search_path='' as $$
 select workset_moderation_private.report_content(p_kind,p_target,p_reason,p_expected_user)
$$;
revoke all on function public.workset_report_content(text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.workset_report_content(text,uuid,text,uuid) to authenticated;

-- Deliberate, report-scoped administrator decisions; no general deletion API.
create function workset_moderation_private.resolve_report(p_report uuid,p_action text,p_expected_user uuid)
returns text language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); report public.workset_content_reports%rowtype; chat uuid; removed_body text;
begin
 if caller is null or caller is distinct from p_expected_user or not public.is_workout_admin()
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
revoke all on function workset_moderation_private.resolve_report(uuid,text,uuid) from public,anon,authenticated;
grant execute on function workset_moderation_private.resolve_report(uuid,text,uuid) to authenticated;
create function public.workset_resolve_content_report(p_report uuid,p_action text,p_expected_user uuid)
returns text language sql security invoker set search_path='' as $$
 select workset_moderation_private.resolve_report(p_report,p_action,p_expected_user)
$$;
revoke all on function public.workset_resolve_content_report(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.workset_resolve_content_report(uuid,text,uuid) to authenticated;

commit;
