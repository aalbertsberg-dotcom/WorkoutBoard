-- Exact installed report/resolve bodies at review baseline. Synthetic gates in fixture.
CREATE OR REPLACE FUNCTION workset_moderation_private.report_content(p_kind text, p_target uuid, p_reason text, p_expected_user uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION workset_moderation_private.resolve_report(p_report uuid, p_action text, p_expected_user uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
