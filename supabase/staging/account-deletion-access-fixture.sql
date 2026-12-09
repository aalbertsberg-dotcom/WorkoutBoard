-- Standalone fixture for vanilla CI PostgreSQL. Never run on production.
create schema auth;
create schema storage;
grant usage on schema auth,storage to authenticated;
create function auth.uid() returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.training_sessions(id integer primary key,user_id uuid not null);
create table storage.objects(id integer primary key,owner_id uuid not null);
alter table public.training_sessions enable row level security;
alter table storage.objects enable row level security;
grant select,insert,update,delete on public.training_sessions,storage.objects to authenticated;
create policy original_owner on public.training_sessions for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy original_owner on storage.objects for all to authenticated
  using(owner_id=auth.uid()) with check(owner_id=auth.uid());
insert into public.training_sessions values
 (1,'00000000-0000-4000-8000-000000000001'),
 (2,'00000000-0000-4000-8000-000000000002');
insert into storage.objects values
 (1,'00000000-0000-4000-8000-000000000001'),
 (2,'00000000-0000-4000-8000-000000000002');
