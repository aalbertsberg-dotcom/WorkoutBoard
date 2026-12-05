-- Explicit opt-in for sharing current program status with private team members.
-- Existing group members start with no status row; no existing user data is changed.
create table public.program_group_member_status (
  group_id uuid not null,
  user_id uuid not null,
  activity text not null default 'not_tracking' check (activity in ('next','started','complete','not_tracking')),
  week integer check (week between 1 and 520),
  day_number integer check (day_number between 1 and 365),
  workout_title text check (char_length(workout_title)<=160),
  completed_count integer not null default 0 check (completed_count>=0),
  total_count integer not null default 0 check (total_count>=completed_count),
  updated_at timestamptz not null default now(),
  primary key(group_id,user_id),
  foreign key(group_id,user_id) references public.program_group_members(group_id,user_id) on delete cascade
);
create index program_group_member_status_user_idx on public.program_group_member_status(user_id);
alter table public.program_group_member_status enable row level security;
revoke all on public.program_group_member_status from public,anon,authenticated;
grant select,insert,delete on public.program_group_member_status to authenticated;
grant update(activity,week,day_number,workout_title,completed_count,total_count,updated_at)
on public.program_group_member_status to authenticated;
create policy team_status_member_read on public.program_group_member_status for select to authenticated
using (public.is_program_group_member(group_id));
create policy team_status_self_insert on public.program_group_member_status for insert to authenticated
with check ((select auth.uid())=user_id and public.is_program_group_member(group_id));
create policy team_status_self_update on public.program_group_member_status for update to authenticated
using ((select auth.uid())=user_id and public.is_program_group_member(group_id))
with check ((select auth.uid())=user_id and public.is_program_group_member(group_id));
create policy team_status_self_delete on public.program_group_member_status for delete to authenticated
using ((select auth.uid())=user_id and public.is_program_group_member(group_id));
