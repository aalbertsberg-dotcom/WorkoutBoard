-- Review candidate only. No production grants here. Apply exact body in
-- disposable acceptance; separate activation manifest must explicitly grant.
-- Preserve sanction expiry when the reporter's personal report is erased.
-- Administrator can inspect/lift only a detached, active restriction.
create function workset_moderation_private.review_detached_restriction(
 p_target uuid,p_expected_user uuid,p_action text,p_expected_expiry timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $review$
declare caller uuid:=auth.uid(); expiry timestamptz;
begin
 if caller is null or caller is distinct from p_expected_user
  or not workset_deletion_gate.current_account_active()
  or not workset_deletion_gate.current_email_verified()
  or not public.is_workout_admin() then
  raise exception 'Administrator authorization required' using errcode='42501';
 end if;
 if p_target is null or p_target=caller or p_action is null
  or p_action not in ('inspect','lift') or
  (p_action='inspect' and p_expected_expiry is not null) or
  (p_action='lift' and p_expected_expiry is null) then
  raise exception 'Invalid restriction review' using errcode='22023';
 end if;
 -- Same subject lock as the approved report-based sanction path.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-sanction:'||p_target::text,0));
 select expires_at into expiry from workset_moderation_private.social_restrictions
  where user_id=p_target and report_id is null and expires_at>now() for update;
 if not found then return jsonb_build_object('status','none');end if;
 if p_action='inspect' then
  return jsonb_build_object('status','active','expires_at',expiry);
 end if;
 if expiry is distinct from p_expected_expiry then
  return jsonb_build_object('status','changed');
 end if;
 delete from workset_moderation_private.social_restrictions
  where user_id=p_target and report_id is null and expires_at=expiry;
 return jsonb_build_object('status','lifted');
end $review$;
revoke all on function workset_moderation_private.review_detached_restriction(uuid,uuid,text,timestamptz) from public,anon,authenticated,service_role;
create function public.workset_admin_review_detached_restriction(
 p_target uuid,p_expected_user uuid,p_action text,p_expected_expiry timestamptz default null)
returns jsonb language sql security invoker set search_path='' as $wrapper$
 select workset_moderation_private.review_detached_restriction(p_target,p_expected_user,p_action,p_expected_expiry)
$wrapper$;
revoke all on function public.workset_admin_review_detached_restriction(uuid,uuid,text,timestamptz) from public,anon,authenticated,service_role;
-- No table grants, retention expansion, new identity record, or deletion grant.
