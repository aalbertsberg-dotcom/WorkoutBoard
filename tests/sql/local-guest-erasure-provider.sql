\set ON_ERROR_STOP on
-- ONLY in disposable local CI, after the full request/ACL suites.
-- Fixture shapes are deliberately partial; install selected production-like
-- cascade relationships, not a production schema migration.
begin;
alter table public.profiles add constraint fixture_erasure_profile_fk foreign key(id) references auth.users(id) on delete cascade not valid;
alter table public.planned_workouts add constraint fixture_erasure_plan_fk foreign key(user_id) references auth.users(id) on delete cascade not valid;
alter table public.training_sessions add constraint fixture_erasure_history_fk foreign key(user_id) references auth.users(id) on delete cascade not valid;
alter table public.workset_chat_members add column if not exists joined_at timestamptz default now();
-- Upload via real Storage API as guest. Exact local test bucket, owner folder
-- and active account gate. Never use SQL to delete Storage metadata.
insert into storage.buckets(id,name,public) values('workoutboard-progress','workoutboard-progress',false);
grant insert on storage.objects to authenticated;
create policy local_erasure_fixture_upload on storage.objects for insert to authenticated
 with check(bucket_id='workoutboard-progress' and split_part(name,'/',1)=auth.uid()::text and (select workset_deletion_gate.current_account_active()));
create trigger workset_guard_canonical_hard_delete before delete on auth.users
 for each row execute function workset_deletion_private.guard_canonical_hard_delete();
commit;
