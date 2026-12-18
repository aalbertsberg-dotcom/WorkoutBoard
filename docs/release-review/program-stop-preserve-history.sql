-- Preserve stopped program history; no record removal or account deletion.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
alter table public.user_program_tracking drop constraint user_program_tracking_status_check;
alter table public.user_program_tracking add constraint user_program_tracking_status_check check(status in ('tracking','paused','cancelled','completed'));
-- Explicit owner predicate even for admin accounts; invoker preserves both
-- owner RLS and the restrictive active-session policy.
create or replace function public.cancel_program_tracking(target_tracking_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 update public.user_program_tracking set status='cancelled',completed_at=null,updated_at=now()
 where id=target_tracking_id and user_id=auth.uid() and status='paused';
 if not found then raise exception 'Paused program not found' using errcode='P0002';end if;
end
$$;
revoke all on function public.cancel_program_tracking(uuid) from public,anon,authenticated,service_role;
grant execute on function public.cancel_program_tracking(uuid) to authenticated;
commit;
