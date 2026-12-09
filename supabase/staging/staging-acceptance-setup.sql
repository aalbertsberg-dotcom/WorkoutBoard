-- ONLY WorkSet-Staging; never apply to production.
create extension if not exists pg_net;
create schema workset_stage_acceptance;
revoke all on schema workset_stage_acceptance from public,anon,authenticated,service_role;
create table workset_stage_acceptance.tickets (
 digest bytea primary key, expires_at timestamptz not null, used_at timestamptz
);
alter table workset_stage_acceptance.tickets enable row level security;
revoke all on workset_stage_acceptance.tickets from public,anon,authenticated,service_role;
create function public.workset_stage_consume_ticket(p_ticket text)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if length(p_ticket)<>72 then return false; end if;
 update workset_stage_acceptance.tickets set used_at=clock_timestamp()
 where digest=sha256(convert_to(p_ticket,'UTF8')) and used_at is null and expires_at>clock_timestamp();
 if not found then return false; end if;
 if exists(select 1 from auth.users) or exists(select 1 from workset_deletion_private.requests where status in ('scheduled','purging')) then return false; end if;
 return true;
end $$;
revoke all on function public.workset_stage_consume_ticket(text) from public,anon,authenticated;
grant execute on function public.workset_stage_consume_ticket(text) to service_role;
create function public.workset_stage_erasure_state(p_account uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare r workset_deletion_private.requests%rowtype;
begin
 select * into r from workset_deletion_private.requests where account_id=p_account;
 if not found or r.status<>'purging' or r.lease_token is distinct from p_token or r.lease_until<=clock_timestamp() then raise exception 'invalid lease'; end if;
 return jsonb_build_object(
  'authPresent',exists(select 1 from auth.users where id=p_account),
  'ownedObjects',(select count(*) from storage.objects where owner_id=p_account::text or owner=p_account or split_part(name,'/',1)=p_account::text),
  'profiles',(select count(*) from public.profiles where id=p_account),
  'trainingSessions',(select count(*) from public.training_sessions where user_id=p_account));
end $$;
revoke all on function public.workset_stage_erasure_state(uuid,uuid) from public,anon,authenticated;
grant execute on function public.workset_stage_erasure_state(uuid,uuid) to service_role;
