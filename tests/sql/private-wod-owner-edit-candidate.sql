-- Reviewed deployment candidate. Do not apply until isolated PostgreSQL and
-- production-equivalent account-gate validation are green.
-- Preserve the existing moderation trigger and its exact administrator path.
begin;
do $patch$
declare original text; changed text;
begin
 if to_regclass('public.workset_wod_templates') is null then
  raise exception 'Whiteboard schema missing; restore the baseline first';
 end if;
 if not exists(select 1 from pg_class where oid='public.workset_wod_templates'::regclass and relrowsecurity) then
  raise exception 'Expected RLS enabled';
 end if;
 select pg_get_functiondef(oid) into original from pg_proc
 where oid='workset_moderation_private.guard_wod_template()'::regprocedure
 and md5(prosrc)='7eb9be2c61a9ea42e5a933507ee1a8f6'
 and prosecdef and proconfig=array['search_path=""'];
 if original is null then raise exception 'Existing moderation guard has drifted'; end if;
 if not exists(select 1 from pg_trigger where tgrelid='public.workset_wod_templates'::regclass
   and tgname='workset_guard_wod_template' and tgenabled='O'
   and tgfoid='workset_moderation_private.guard_wod_template()'::regprocedure) then
  raise exception 'Existing moderation trigger missing or disabled';
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='workset_wod_templates'
   and policyname='workset_wod_active_gate' and permissive='RESTRICTIVE' and cmd='ALL'
   and qual like '%current_account_active()%' and with_check like '%current_account_active()%') then
  raise exception 'Existing active-account restriction missing';
 end if;
 changed:=replace(original,
 $old$ elsif tg_op='UPDATE' then$old$,
 $new$ elsif tg_op='UPDATE' and old.status='private' and new.status='private' then
  if old.user_id is distinct from auth.uid() or workset_deletion_gate.current_account_active() is not true
   or (new.user_id,new.id,new.created_at,new.reviewed_at) is distinct from (old.user_id,old.id,old.created_at,old.reviewed_at) then
   raise exception 'Only the active owner can edit private workout instructions' using errcode='42501';
  end if;
 elsif tg_op='UPDATE' then$new$);
 if changed=original then raise exception 'Expected moderation guard branch not found'; end if;
 execute changed;
end $patch$;
create policy workset_wod_owner_edit_private on public.workset_wod_templates
 for update to authenticated
 using (user_id=(select auth.uid()) and status='private')
 with check (user_id=(select auth.uid()) and status='private');
-- status UPDATE remains exactly as before, for moderation; the trigger blocks
-- changing status and content together. No owner/id/review timestamps grants.
grant update (title,format,minutes,steps) on public.workset_wod_templates to authenticated;
commit;
