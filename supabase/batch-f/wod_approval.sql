-- Additive production migration. Apply with Supabase migration tool after CI.
-- No photos or raw OCR uploads; only explicitly reviewed reusable text.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create table public.workset_wod_templates (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 100),
 format text not null check (format in ('AMRAP','EMOM','For time','Strength','Intervals','Other')),
 minutes integer check (minutes between 1 and 240),
 steps text[] not null check (cardinality(steps) between 1 and 40 and array_position(steps,null) is null and char_length(array_to_string(steps,E'\n')) <= 6000),
 status text not null default 'private' check (status in ('private','pending','approved','rejected')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz
);
create index workset_wod_owner_idx on public.workset_wod_templates(user_id,created_at desc);
create index workset_wod_status_idx on public.workset_wod_templates(status,created_at desc);
alter table public.workset_wod_templates enable row level security;
revoke all on public.workset_wod_templates from public,anon,authenticated,service_role;
grant select,delete on public.workset_wod_templates to authenticated;
grant insert(user_id,title,format,minutes,steps,status) on public.workset_wod_templates to authenticated;
grant update(status) on public.workset_wod_templates to authenticated;

-- Existing private moderation helpers are not public RPCs. This wrapper
-- only answers whether a specific approved workout is visible to the caller.
create function workset_moderation_private.wod_visible(p_id uuid)
returns boolean language sql stable security definer set search_path to ''
as $$
 select (select workset_deletion_gate.current_account_active())
 and (select workset_deletion_gate.current_email_verified())
 and exists(select 1 from public.workset_wod_templates w where w.id=p_id and w.status='approved'
 and not workset_block_private.pair_blocked(auth.uid(),w.user_id)
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=w.user_id and d.status<>'active'))
$$;
revoke all on function workset_moderation_private.wod_visible(uuid) from public,anon,authenticated,service_role;
grant execute on function workset_moderation_private.wod_visible(uuid) to authenticated;

create function workset_moderation_private.guard_wod_template()
returns trigger language plpgsql security definer set search_path to ''
as $$
declare step text;
begin
 if tg_op='INSERT' then
  if new.user_id is distinct from auth.uid() or new.status not in ('private','pending') then
   raise exception 'Invalid workout submission' using errcode='42501';
  end if;
  new.reviewed_at:=null;
 elsif tg_op='UPDATE' then
  if not public.is_workout_admin() or not workset_deletion_gate.current_email_verified()
   or not ((old.status='pending' and new.status in ('approved','rejected')) or (old.status='approved' and new.status='rejected')) then
   raise exception 'Only an administrator can approve or remove submitted workouts' using errcode='42501';
  end if;
  if (new.user_id,new.title,new.format,new.minutes,new.steps,new.created_at,new.id)
    is distinct from (old.user_id,old.title,old.format,old.minutes,old.steps,old.created_at,old.id) then
   raise exception 'Review cannot change submitted workout text' using errcode='42501';
  end if;
  new.reviewed_at:=now();
 end if;
 foreach step in array new.steps loop
  if char_length(btrim(step)) not between 1 and 200 then raise exception 'Invalid workout instruction' using errcode='22023'; end if;
 end loop;
 if new.status in ('pending','approved') then
  perform workset_moderation_private.assert_shareable_text(new.title||' '||array_to_string(new.steps,' '));
 end if;
 return new;
end $$;
revoke all on function workset_moderation_private.guard_wod_template() from public,anon,authenticated,service_role;
create trigger workset_guard_wod_template before insert or update on public.workset_wod_templates
 for each row execute function workset_moderation_private.guard_wod_template();

create policy workset_wod_active_gate on public.workset_wod_templates as restrictive for all to authenticated
 using ((select workset_deletion_gate.current_account_active()))
 with check ((select workset_deletion_gate.current_account_active()));
create policy workset_wod_select on public.workset_wod_templates for select to authenticated
 using (user_id=(select auth.uid()) or (status in ('pending','approved','rejected') and (select workset_deletion_gate.current_email_verified()) and (select public.is_workout_admin())) or (status='approved' and workset_moderation_private.wod_visible(id)));
create policy workset_wod_insert on public.workset_wod_templates for insert to authenticated
 with check (user_id=(select auth.uid()) and (status='private' or (status='pending' and (select workset_deletion_gate.current_email_verified()))));
create policy workset_wod_review on public.workset_wod_templates for update to authenticated
 using (status in ('pending','approved') and (select workset_deletion_gate.current_email_verified()) and (select public.is_workout_admin()))
 with check (status in ('approved','rejected') and (select workset_deletion_gate.current_email_verified()) and (select public.is_workout_admin()));
create policy workset_wod_owner_remove on public.workset_wod_templates for delete to authenticated
 using (user_id=(select auth.uid()));

create table public.workset_wod_reports (
 id uuid primary key default gen_random_uuid(),
 template_id uuid not null references public.workset_wod_templates(id) on delete cascade,
 reporter_user_id uuid not null references auth.users(id) on delete cascade,
 reason text not null check (reason in ('inappropriate','spam','unsafe','other')),
 created_at timestamptz not null default now(),
 unique(template_id,reporter_user_id)
);
create index workset_wod_reports_owner_idx on public.workset_wod_reports(reporter_user_id);
alter table public.workset_wod_reports enable row level security;
revoke all on public.workset_wod_reports from public,anon,authenticated,service_role;
grant select on public.workset_wod_reports to authenticated;
grant insert(template_id,reporter_user_id,reason) on public.workset_wod_reports to authenticated;
create policy workset_wod_reports_gate on public.workset_wod_reports as restrictive for all to authenticated
 using ((select workset_deletion_gate.current_account_active()) and (select workset_deletion_gate.current_email_verified()))
 with check ((select workset_deletion_gate.current_account_active()) and (select workset_deletion_gate.current_email_verified()));
create policy workset_wod_report_select on public.workset_wod_reports for select to authenticated
 using (reporter_user_id=(select auth.uid()) or (select public.is_workout_admin()));
create policy workset_wod_report_insert on public.workset_wod_reports for insert to authenticated
 with check (reporter_user_id=(select auth.uid()) and workset_moderation_private.wod_visible(template_id)
 and exists(select 1 from public.workset_wod_templates w where w.id=template_id and w.user_id<>(select auth.uid())));
notify pgrst, 'reload schema';

commit;
