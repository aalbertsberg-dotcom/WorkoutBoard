-- DORMANT REVIEW CANDIDATE. Apply only in isolated CI before approval.
-- Existing guest/request/worker/notice prerequisites must be installed first.
begin;
create table workset_deletion_private.runtime_control(
 singleton boolean primary key default true check(singleton),
 lifecycle_ready boolean not null default false,
 intake_enabled boolean not null default false,
 fulfillment_enabled boolean not null default false,
 check(lifecycle_ready or (not intake_enabled and not fulfillment_enabled)),
 check(not intake_enabled or fulfillment_enabled)
);
alter table workset_deletion_private.runtime_control enable row level security;
revoke all on workset_deletion_private.runtime_control from public,anon,authenticated,service_role;
insert into workset_deletion_private.runtime_control default values;
create function workset_deletion_private.runtime_dispatch(p_operation text,p_args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $runtime$
declare gate workset_deletion_private.runtime_control%rowtype; a uuid; s uuid; action text; token uuid;
begin
 if current_setting('role',true) is distinct from 'service_role' or (auth.jwt()->>'role') is distinct from 'service_role' then
  raise exception 'Trusted lifecycle service required' using errcode='42501';end if;
 if p_operation is null or p_args is null or jsonb_typeof(p_args)<>'object' then raise exception 'Invalid runtime request' using errcode='22023';end if;
 select * into strict gate from workset_deletion_private.runtime_control where singleton for share;
 if p_operation='readiness' and p_args='{}'::jsonb then
  return jsonb_build_object('ready',gate.lifecycle_ready,'intake',gate.intake_enabled,'fulfillment',gate.fulfillment_enabled);
 end if;
 if not gate.lifecycle_ready or exists(select 1 from pg_namespace where left(nspname,15)='backup_workset_') then
  raise exception 'Lifecycle unavailable' using errcode='42501';end if;
 a:=(p_args->>'account')::uuid; s:=(p_args->>'session')::uuid;
 action:=p_args->>'action'; token:=(p_args->>'token')::uuid;
 case p_operation
 when 'session' then
  return to_jsonb(public.workset_deletion_session_valid(a,s));
 when 'attempt' then
  return to_jsonb(public.workset_deletion_allow_attempt(a,s));
 when 'request' then
  if action is null or action not in ('status','restore','schedule','delete_now') then raise exception 'Invalid request';end if;
  if action in ('schedule','delete_now') and not gate.intake_enabled then raise exception 'Intake paused' using errcode='42501';end if;
  return public.workset_deletion_request_for_session(a,s,action);
 when 'guest' then
  if not gate.intake_enabled then raise exception 'Intake paused' using errcode='42501';end if;
  return workset_deletion_private.guest_request(a,s,action,p_args->>'digest');
 when 'worker' then
  if not gate.fulfillment_enabled then raise exception 'Fulfillment paused' using errcode='42501';end if;
  return workset_deletion_private.worker_dispatch(action,a,token);
 when 'notice_claim' then
  if not gate.fulfillment_enabled or p_args<>'{}'::jsonb then raise exception 'Notice delivery paused or invalid';end if;
  return public.workset_claim_deletion_notice();
 when 'notice_finish' then
  -- Finish an already-issued notice lease even if intake/fulfillment paused.
  return to_jsonb(public.workset_finish_deletion_notice((p_args->>'notice')::uuid,token,p_args->>'outcome'));
 else raise exception 'Unknown runtime operation' using errcode='22023';
 end case;
end $runtime$;
revoke all on function workset_deletion_private.runtime_dispatch(text,jsonb) from public,anon,authenticated,service_role;
create function public.workset_deletion_runtime(p_operation text,p_args jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $api$
 select workset_deletion_private.runtime_dispatch(p_operation,p_args)
$api$;
revoke all on function public.workset_deletion_runtime(text,jsonb) from public,anon,authenticated,service_role;
create function workset_deletion_private.guard_runtime_hard_delete()
returns trigger language plpgsql security definer set search_path='' as $guard$
declare gate workset_deletion_private.runtime_control%rowtype;
begin
 select * into strict gate from workset_deletion_private.runtime_control where singleton for share;
 if not gate.lifecycle_ready or not gate.fulfillment_enabled or exists(select 1 from pg_namespace where left(nspname,15)='backup_workset_') then
  raise exception 'Erasure fulfillment unavailable' using errcode='42501';end if;
 return old;
end $guard$;
revoke all on function workset_deletion_private.guard_runtime_hard_delete() from public,anon,authenticated,service_role;
-- Trigger creation and grants intentionally separate from dormant install.
commit;
