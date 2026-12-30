-- REVIEW ONLY. This changes production capabilities; not authorized.
-- Run only after approved recovery, exact preflight, dormant migration,
-- verified hosted disabled-state probe, signed client and operator controls.
begin;
set local lock_timeout='5s';
do $gate$
begin
 if exists(select 1 from pg_namespace where left(nspname,15)='backup_workset_') then raise exception 'Legacy backups not retired';end if;
 if not exists(select 1 from workset_deletion_private.runtime_control where singleton and not lifecycle_ready and not intake_enabled and not fulfillment_enabled) then raise exception 'Runtime state drift';end if;
 if exists(select 1 from workset_deletion_private.requests) or exists(select 1 from workset_deletion_private.completion_notices) then raise exception 'Existing lifecycle state requires review';end if;
 if exists(select 1 from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal and (tgtype&8)=8) then raise exception 'Auth DELETE trigger drift';end if;
end $gate$;
grant execute on function public.workset_deletion_runtime(text,jsonb) to service_role;
grant execute on function workset_deletion_private.runtime_dispatch(text,jsonb) to service_role;
grant execute on function public.workset_register_device_erasure_receipt(text,uuid) to authenticated;
grant execute on function public.workset_check_device_erasure_receipt(text) to anon;
grant execute on function public.workset_admin_review_detached_restriction(uuid,uuid,text,timestamptz) to authenticated;
grant execute on function workset_moderation_private.review_detached_restriction(uuid,uuid,text,timestamptz) to authenticated;
create trigger workset_00_runtime_hard_delete before delete on auth.users for each row execute function workset_deletion_private.guard_runtime_hard_delete();
create trigger workset_guard_canonical_hard_delete before delete on auth.users for each row execute function workset_deletion_private.guard_canonical_hard_delete();
-- Keep all flags FALSE until live readiness, receipt and worker checks pass.
-- Operator separately enables lifecycle_ready and fulfillment, then intake.
notify pgrst,'reload schema';
commit;
