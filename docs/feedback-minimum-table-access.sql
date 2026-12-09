-- Applied after staging RLS acceptance; existing policies preserved.
grant select,insert,update on public.feedback_submissions to authenticated;
grant select on public.feedback_submissions to service_role;
