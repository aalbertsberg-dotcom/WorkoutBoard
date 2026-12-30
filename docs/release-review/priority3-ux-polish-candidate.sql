-- P3.7 UX polish backend REVIEW ONLY. Apply transactionally only after exact approval.
-- Existing report evidence, block ownership, deletion controls, and four text rules unchanged.
do $preflight$
declare e record;
begin
 for e in select * from (values
 ('public.is_workout_admin()','a4edbef05d8113cdc3467a837ab6179c','{postgres=X/postgres,authenticated=X/postgres}','search_path=pg_catalog, pg_temp',true),
 ('workset_deletion_gate.current_account_active()','858acc478c71c8b30bdb34b9df45820c','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_deletion_gate.current_email_verified()','082551968d1689c5a0eae54866daad82','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true),
 ('workset_moderation_private.report_content(text,uuid,text,uuid)','8e3fb6cf80fa81f8240f8c293104c66b','{postgres=X/postgres,authenticated=X/postgres}','search_path=""',true)
 ) v(signature,body_hash,acl,config,definer) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(e.signature) and md5(prosrc)=e.body_hash and proacl::text=e.acl and proconfig=array[e.config] and prosecdef=e.definer and pg_get_userbyid(proowner)='postgres') then raise exception 'Polish function drift: %',e.signature;end if;
 end loop;
 for e in select * from (values
 ('admin_users','{postgres=arwdDxtm/postgres}','c0a1251f7d0b474f712bb241a977006a','d41d8cd98f00b204e9800998ecf8427e'),
 ('workset_content_reports','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','e04db5fadbd1ed60a28ff0216e64cc88','d41d8cd98f00b204e9800998ecf8427e'),
 ('workset_user_blocks','{postgres=arwdDxtm/postgres,authenticated=r/postgres}','0fe15761d81d367e9d3fb48bad2afebd','d41d8cd98f00b204e9800998ecf8427e')
 ) v(table_name,acl,policy_hash,trigger_hash) loop
  if not exists(select 1 from pg_class c where c.oid=to_regclass('public.'||e.table_name)
   and c.relrowsecurity and not c.relforcerowsecurity and c.relacl::text=e.acl and pg_get_userbyid(c.relowner)='postgres'
   and md5(coalesce((select string_agg(to_jsonb(p)::text,E'\n' order by policyname) from pg_policies p where p.schemaname='public' and p.tablename=c.relname),''))=e.policy_hash
   and md5(coalesce((select string_agg(pg_get_triggerdef(t.oid)||':'||t.tgenabled::text,E'\n' order by t.tgname) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal),''))=e.trigger_hash)
  then raise exception 'Polish table drift: %',e.table_name;end if;
 end loop;
 if to_regprocedure('public.workset_admin_block_status(uuid)') is not null or to_regprocedure('public.workset_report_alert_claim(uuid,uuid,uuid)') is not null or to_regprocedure('public.workset_report_alert_finish(uuid,uuid,boolean)') is not null or exists(select 1 from pg_attribute where attrelid='public.workset_content_reports'::regclass and attname like 'admin_email_%' and not attisdropped) then raise exception 'Polish candidate already present';end if;
end $preflight$;

-- Read-only aggregate for the selected administrator's user inspection. No
-- counterpart IDs, content, labels, new table grants, or admin unblock ability.
create function workset_moderation_private.admin_block_status(p_target uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $status$
begin
 if auth.uid() is null or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified() or not public.is_workout_admin() then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 if p_target is null or not exists(select 1 from auth.users where id=p_target) then raise exception 'Account unavailable' using errcode='22023';end if;
 return jsonb_build_object('outgoing',(select count(*)::integer from public.workset_user_blocks where blocker_user_id=p_target),'incoming',(select count(*)::integer from public.workset_user_blocks where blocked_user_id=p_target));
end $status$;
revoke all on function workset_moderation_private.admin_block_status(uuid) from public,anon,authenticated,service_role;
grant execute on function workset_moderation_private.admin_block_status(uuid) to authenticated;
create function public.workset_admin_block_status(p_target uuid)
returns jsonb language sql stable security invoker set search_path='' as $wrapper$
 select workset_moderation_private.admin_block_status(p_target)
$wrapper$;
revoke all on function public.workset_admin_block_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.workset_admin_block_status(uuid) to authenticated;

-- Existing reports retain null requested_at; no historical alert backfill.
-- Metadata belongs to the existing report, not a new personal-data table.
alter table public.workset_content_reports
 add column admin_email_requested_at timestamptz,
 add column admin_email_claimed_at timestamptz,
 add column admin_email_claim_id uuid,
 add column admin_email_sent_at timestamptz;
alter table public.workset_content_reports alter column admin_email_requested_at set default now();
alter table public.workset_content_reports add constraint workset_report_alert_claim_valid
 check(admin_email_claim_id is null or (admin_email_claimed_at is not null and admin_email_sent_at is null and admin_email_requested_at is not null));
alter table public.workset_content_reports add constraint workset_report_alert_sent_valid
 check(admin_email_sent_at is null or (admin_email_requested_at is not null and admin_email_claim_id is null));

-- Only the trusted server may claim. A browser-triggered call is constrained
-- to its authenticated reporter and exact receipt; a scheduled worker uses
-- two null selectors. Single verified andy administrator only, otherwise fail closed.
-- Ten-minute lease/cooldown and <23h retry window stay inside provider idempotency.
create function public.workset_report_alert_claim(p_report uuid,p_reporter uuid,p_claim uuid)
returns jsonb language plpgsql security definer set search_path='' as $claim$
declare recipient text; selected_id uuid;
begin
 if p_claim is null or (p_report is null) is distinct from (p_reporter is null) then return null;end if;
 if (select count(*) from public.admin_users)<>1 then return null;end if;
 select u.email into recipient from public.admin_users a join auth.users u on u.id=a.user_id
 where lower(a.username)='andy' and u.is_anonymous=false and u.email_confirmed_at is not null and nullif(u.email,'') is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=u.id and d.status<>'active');
 if recipient is null then return null;end if;
 with next_report as (
  select r.id from public.workset_content_reports r
  where r.status='pending' and r.admin_email_requested_at>now()-interval '23 hours'
   and r.admin_email_sent_at is null and (r.admin_email_claimed_at is null or r.admin_email_claimed_at<now()-interval '10 minutes')
   and (p_report is null or (r.id=p_report and r.reporter_user_id=p_reporter))
  order by r.admin_email_requested_at,r.id limit 1 for update skip locked
 )
 update public.workset_content_reports r set admin_email_claim_id=p_claim,admin_email_claimed_at=now()
 from next_report n where r.id=n.id returning r.id into selected_id;
 if selected_id is null then return null;end if;
 return jsonb_build_object('report_id',selected_id,'email',recipient);
end $claim$;
revoke all on function public.workset_report_alert_claim(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.workset_report_alert_claim(uuid,uuid,uuid) to service_role;
create function public.workset_report_alert_finish(p_report uuid,p_claim uuid,p_sent boolean)
returns boolean language plpgsql security definer set search_path='' as $finish$
declare changed integer;
begin
 if p_report is null or p_claim is null or p_sent is null then return false;end if;
 update public.workset_content_reports set admin_email_sent_at=case when p_sent then now() else null end,
 admin_email_claim_id=null,admin_email_claimed_at=case when p_sent then null else now() end
 where id=p_report and admin_email_claim_id=p_claim and admin_email_sent_at is null;
 get diagnostics changed=row_count;
 return changed=1;
end $finish$;
revoke all on function public.workset_report_alert_finish(uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.workset_report_alert_finish(uuid,uuid,boolean) to service_role;

do $postflight$
declare e record;
begin
 for e in select * from (values
 ('workset_moderation_private.admin_block_status(uuid)',true,true,false),
 ('public.workset_admin_block_status(uuid)',false,true,false),
 ('public.workset_report_alert_claim(uuid,uuid,uuid)',true,false,true),
 ('public.workset_report_alert_finish(uuid,uuid,boolean)',true,false,true)
 ) v(signature,definer,auth_grant,service_grant) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(e.signature) and prosecdef=e.definer and proconfig=array['search_path=""'] and pg_get_userbyid(proowner)='postgres' and has_function_privilege('authenticated',oid,'execute')=e.auth_grant and has_function_privilege('service_role',oid,'execute')=e.service_grant and not has_function_privilege('anon',oid,'execute')) then raise exception 'Polish ACL mismatch: %',e.signature;end if;
 end loop;
 if (select count(*) from pg_attribute where attrelid='public.workset_content_reports'::regclass and attname in ('admin_email_requested_at','admin_email_claimed_at','admin_email_claim_id','admin_email_sent_at') and not attisdropped)<>4 then raise exception 'Alert metadata mismatch';end if;
end $postflight$;
