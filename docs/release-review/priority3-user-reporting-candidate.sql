-- P3.2 REVIEW ONLY. Transaction-neutral: execute inside an explicit transaction.
-- Do not apply to production without separate approval of the exact artifact.
-- Exact read-only production catalog baseline at v2.16.43 (2026-12-28 CST).
-- No new table, RPC, grants, RLS policy, Edge function or account-deletion action.
do $preflight$
begin
 if not exists(select 1 from pg_proc where oid='workset_moderation_private.report_content(text,uuid,text,uuid)'::regprocedure
  and md5(prosrc)='880f554a5c455605ff6106c773be0605' and prosecdef and pg_get_userbyid(proowner)='postgres'
  and proacl::text='{postgres=X/postgres,authenticated=X/postgres}' and proconfig=array['search_path=""'])
 or not exists(select 1 from pg_proc where oid='workset_moderation_private.resolve_report(uuid,text,uuid)'::regprocedure
  and md5(prosrc)='f1594151683986d9f315a2bd31109716' and prosecdef and pg_get_userbyid(proowner)='postgres'
  and proacl::text='{postgres=X/postgres,authenticated=X/postgres}' and proconfig=array['search_path=""']) then
  raise exception 'P3.2 baseline function/ACL drift';
 end if;
 if not exists(select 1 from pg_constraint where conrelid='public.workset_content_reports'::regclass
  and conname='workset_content_reports_content_kind_check'
  and pg_get_constraintdef(oid)=$check$CHECK ((content_kind = ANY (ARRAY['message'::text, 'community_post'::text])))$check$)
 or not exists(select 1 from pg_constraint where conrelid='public.workset_content_reports'::regclass
  and conname='workset_content_reports_status_check'
  and pg_get_constraintdef(oid)=$check$CHECK ((status = ANY (ARRAY['pending'::text, 'dismissed'::text, 'removed'::text])))$check$)
 or not exists(select 1 from pg_class where oid='public.workset_content_reports'::regclass and relrowsecurity)
 or not exists(select 1 from pg_policies where schemaname='public' and tablename='workset_content_reports' and policyname='workset_reports_admin_read')
 then raise exception 'P3.2 baseline reporting schema drift';end if;
 if has_table_privilege('authenticated','public.workset_content_reports','INSERT,UPDATE,DELETE')
 or has_table_privilege('anon','public.workset_content_reports','SELECT,INSERT,UPDATE,DELETE')
 or has_function_privilege('anon','public.workset_report_content(text,uuid,text,uuid)','EXECUTE')
 then raise exception 'P3.2 baseline authorization drift';end if;
end
$preflight$;

alter table public.workset_content_reports
 drop constraint workset_content_reports_content_kind_check,
 drop constraint workset_content_reports_status_check,
 add constraint workset_content_reports_content_kind_check
 check(content_kind in ('message','community_post','user')
  and (content_kind<>'user' or (content_id=reported_user_id and evidence=''))),
 add constraint workset_content_reports_status_check
 check((content_kind='user' and status in ('pending','dismissed','reviewed'))
  or (content_kind in ('message','community_post') and status in ('pending','dismissed','removed')));

CREATE OR REPLACE FUNCTION workset_moderation_private.report_content(p_kind text, p_target uuid, p_reason text, p_expected_user uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caller uuid:=auth.uid(); subject uuid; snapshot text; receipt uuid;
begin
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or p_target is null
 or p_kind is null or p_kind not in ('message','community_post','user')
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
 elsif p_kind='user' then
  -- A user-level report is scoped to a currently visible social interaction.
  -- Never copy profile fields, workout data, or conversation text into its evidence.
  if p_target<>caller and not workset_block_private.pair_blocked(caller,p_target) and (
   exists(select 1 from public.community_activity a
    join public.profiles p on p.id=a.user_id and p.community_opt_in is true
    where a.user_id=p_target)
   or exists(select 1 from public.workset_chat_messages m
    where m.sender_user_id=p_target
      and workset_block_private.direct_chat_visible(m.chat_id)
      and exists(select 1 from public.workset_chat_members cm
       where cm.chat_id=m.chat_id and cm.user_id=caller))
  ) then
   subject:=p_target; snapshot:='';
  end if;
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
 if caller is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or caller is distinct from p_expected_user or not public.is_workout_admin()
 or p_action is null or p_action not in ('dismissed','removed','reviewed') then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 select * into report from public.workset_content_reports where id=p_report for update;
 if not found then raise exception 'Report unavailable' using errcode='22023'; end if;
 if (report.content_kind='user' and p_action='removed')
  or (report.content_kind<>'user' and p_action='reviewed') then
  raise exception 'Invalid decision for report kind' using errcode='22023';
 end if;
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
  elsif report.content_kind='community_post' then
   -- Only the shared post, never the underlying completed workout.
   delete from public.community_activity where id=report.content_id and user_id=report.reported_user_id;
  end if;
 end if;
 update public.workset_content_reports set status=p_action,resolved_at=now(),resolved_by=caller where id=p_report;
 return p_action;
end
$function$;

-- CREATE OR REPLACE preserves owner and grants; assert rather than grant.
do $postflight$
begin
 if (select count(*) from pg_proc where oid in (
 'workset_moderation_private.report_content(text,uuid,text,uuid)'::regprocedure,
 'workset_moderation_private.resolve_report(uuid,text,uuid)'::regprocedure)
 and prosecdef and pg_get_userbyid(proowner)='postgres'
 and proacl::text='{postgres=X/postgres,authenticated=X/postgres}' and proconfig=array['search_path=""'])<>2
 then raise exception 'P3.2 unexpected function permissions';end if;
end
$postflight$;
