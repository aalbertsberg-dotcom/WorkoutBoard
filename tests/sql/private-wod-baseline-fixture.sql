-- Disposable CI database only. Production guard body preserved verbatim;
-- synthetic auth/account helpers stand in for the hosted account gate.
create role authenticated nologin;
create role anon nologin;
create schema auth;
create schema workset_deletion_gate;
create schema workset_moderation_private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
create function workset_deletion_gate.current_account_active() returns boolean language sql stable as $$select coalesce(current_setting('fixture.active',true),'')='yes'$$;
create function workset_deletion_gate.current_email_verified() returns boolean language sql stable as $$select coalesce(current_setting('fixture.verified',true),'')='yes'$$;
create function public.is_workout_admin() returns boolean language sql stable as $$select coalesce(current_setting('fixture.admin',true),'')='yes'$$;
create function workset_moderation_private.wod_visible(uuid) returns boolean language sql stable as $$select true$$;
create function workset_moderation_private.assert_shareable_text(text) returns void language plpgsql as $$begin if $1 like '%FORBIDDEN%' then raise exception 'Not shareable' using errcode='42501'; end if; end$$;
create table workset_moderation_private.social_restrictions(user_id uuid,expires_at timestamptz);
grant usage on schema auth,workset_deletion_gate,workset_moderation_private to authenticated;
create table public.workset_wod_templates(
 id uuid primary key default gen_random_uuid(), user_id uuid not null,
 title text not null check(char_length(btrim(title)) between 1 and 100),
 format text not null check(format in ('AMRAP','EMOM','For time','Strength','Intervals','Other')),
 minutes integer check(minutes between 1 and 240),
 steps text[] not null check(cardinality(steps) between 1 and 40 and array_position(steps,null::text) is null and char_length(array_to_string(steps,E'\n'))<=6000),
 status text not null check(status in ('private','pending','approved','rejected')),
 created_at timestamptz not null default now(),reviewed_at timestamptz
);
alter table public.workset_wod_templates enable row level security;
grant select,delete on public.workset_wod_templates to authenticated;
grant insert(user_id,title,format,minutes,steps,status),update(status) on public.workset_wod_templates to authenticated;
create policy workset_wod_active_gate on public.workset_wod_templates as restrictive for all to authenticated using ((select workset_deletion_gate.current_account_active())) with check ((select workset_deletion_gate.current_account_active()));
create policy workset_wod_insert on public.workset_wod_templates for insert to authenticated with check(user_id=(select auth.uid()) and (status='private' or (status='pending' and (select workset_deletion_gate.current_email_verified()))));
create policy workset_wod_owner_remove on public.workset_wod_templates for delete to authenticated using(user_id=(select auth.uid()));
create policy workset_wod_review on public.workset_wod_templates for update to authenticated using(status in ('pending','approved') and (select workset_deletion_gate.current_email_verified()) and (select public.is_workout_admin())) with check(status in ('approved','rejected') and (select workset_deletion_gate.current_email_verified()) and (select public.is_workout_admin()));
create policy workset_wod_select on public.workset_wod_templates for select to authenticated using(user_id=(select auth.uid()) or (status in ('pending','approved','rejected') and (select workset_deletion_gate.current_email_verified()) and (select public.is_workout_admin())) or (status='approved' and workset_moderation_private.wod_visible(id)));
CREATE OR REPLACE FUNCTION workset_moderation_private.guard_wod_template()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare step text;
begin
 if tg_op='INSERT' then
  if new.user_id is distinct from auth.uid() or new.status not in ('private','pending') then
   raise exception 'Invalid workout submission' using errcode='42501';
  end if;
  new.reviewed_at:=null;
 elsif tg_op='UPDATE' then
  if not public.is_workout_admin() or not workset_deletion_gate.current_account_active() or not workset_deletion_gate.current_email_verified()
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
  if exists(select 1 from workset_moderation_private.social_restrictions where user_id=new.user_id and expires_at>now()) then
   raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
  end if;
  perform workset_moderation_private.assert_shareable_text(new.title||' '||array_to_string(new.steps,' '));
 end if;
 return new;
end $function$;
create trigger workset_guard_wod_template before insert or update on public.workset_wod_templates for each row execute function workset_moderation_private.guard_wod_template();
-- Fixture setup as owner, with real insert guard enabled.
select set_config('fixture.uid','00000000-0000-4000-8000-000000000001',false);
select set_config('fixture.active','yes',false);
select set_config('fixture.verified','yes',false);
insert into public.workset_wod_templates(id,user_id,title,format,minutes,steps,status) values
 ('00000000-0000-4000-8000-000000000011',auth.uid(),'Private','AMRAP',8,array['10 squats'],'private'),
 ('00000000-0000-4000-8000-000000000012',auth.uid(),'Submitted','AMRAP',8,array['10 squats'],'pending');
select set_config('fixture.uid','00000000-0000-4000-8000-000000000002',false);
insert into public.workset_wod_templates(id,user_id,title,format,minutes,steps,status) values
 ('00000000-0000-4000-8000-000000000021',auth.uid(),'Other private','Other',null,array['10 rows'],'private');
