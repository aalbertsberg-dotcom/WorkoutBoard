-- STAGING CANDIDATE. Narrow text filtering and report-scoped social restrictions.
-- Install after reporting and blocking schemas. No client access to rule table.
begin;
create table workset_moderation_private.text_rules(
 phrase text primary key check(char_length(phrase) between 3 and 100),
 check(phrase=lower(btrim(phrase)))
);
revoke all on workset_moderation_private.text_rules from public,anon,authenticated;
-- Initial exact high-risk phrases; moderators must review rules and false positives.
insert into workset_moderation_private.text_rules values
 ('kill yourself'),('go kill yourself'),('i will kill you'),('i will rape you');
create table workset_moderation_private.social_restrictions(
 user_id uuid primary key references auth.users(id) on delete cascade,
 report_id uuid references public.workset_content_reports(id) on delete set null,
 expires_at timestamptz not null,
 imposed_by uuid references auth.users(id) on delete set null
);
revoke all on workset_moderation_private.social_restrictions from public,anon,authenticated;
create function workset_moderation_private.restrict_reported_member(p_report uuid,p_days integer,p_expected_user uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid; until_time timestamptz;
begin
 if caller is null or caller is distinct from p_expected_user or not public.is_workout_admin()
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
revoke all on function workset_moderation_private.restrict_reported_member(uuid,integer,uuid) from public,anon,authenticated;
grant execute on function workset_moderation_private.restrict_reported_member(uuid,integer,uuid) to authenticated;
create function public.workset_restrict_reported_member(p_report uuid,p_days integer,p_expected_user uuid)
returns timestamptz language sql security invoker set search_path='' as $$
 select workset_moderation_private.restrict_reported_member(p_report,p_days,p_expected_user)
$$;
revoke all on function public.workset_restrict_reported_member(uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.workset_restrict_reported_member(uuid,integer,uuid) to authenticated;
create function workset_moderation_private.guard_social_content()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid; body_text text;
begin
 if tg_table_name='workset_chat_messages' then actor:=new.sender_user_id;body_text:=new.body;
 else actor:=new.user_id;body_text:=new.title;end if;
 if exists(select 1 from workset_moderation_private.social_restrictions where user_id=actor and expires_at>now()) then
  raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
 end if;
 if exists(select 1 from workset_moderation_private.text_rules r
  where strpos(lower(regexp_replace(coalesce(body_text,''),'[[:space:]]+',' ','g')),r.phrase)>0) then
  raise exception 'This content cannot be shared. Please revise it.' using errcode='22023';
 end if;
 return new;
end
$$;
revoke all on function workset_moderation_private.guard_social_content() from public,anon,authenticated;
create trigger workset_moderation_message_guard before insert or update of body on public.workset_chat_messages for each row execute function workset_moderation_private.guard_social_content();
create trigger workset_moderation_post_guard before insert or update of title on public.community_activity for each row execute function workset_moderation_private.guard_social_content();
commit;
