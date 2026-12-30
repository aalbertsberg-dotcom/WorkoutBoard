-- REVIEW CANDIDATE ONLY. No production apply or runtime grants.
-- Deliberate private trust boundary: the canonical invoker functions
-- require private table access. Do not grant those tables to service_role.
-- Only the fixed operations below can cross this boundary; each scoped
-- operation delegates to the canonical live lease and owner checks.
begin;
create function workset_deletion_private.worker_dispatch(p_action text,p_account uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $worker$
begin
 if current_setting('role',true) is distinct from 'service_role'
 or (auth.jwt()->>'role') is distinct from 'service_role'
 then raise exception 'Trusted worker required' using errcode='42501';end if;
 if p_action='claim' then
  if p_account is not null or p_token is not null then raise exception 'Claim cannot select an account' using errcode='22023';end if;
  return public.workset_deletion_claim();
 end if;
 if p_account is null or p_token is null then raise exception 'Live account and lease required' using errcode='22023';end if;
 case p_action
  when 'renew' then return public.workset_deletion_worker(p_account,p_token,'renew');
  when 'retry' then return public.workset_deletion_worker(p_account,p_token,'retry');
  when 'receipt' then return to_jsonb(public.workset_capture_deletion_receipt(p_account,p_token));
  when 'prepare' then return public.workset_prepare_shared_erasure(p_account,p_token);
  when 'scrub' then return to_jsonb(public.workset_scrub_erasure_actor_refs(p_account,p_token));
  when 'inventory' then return public.workset_erasure_inventory(p_account,p_token);
  when 'authorize' then return to_jsonb(public.workset_authorize_final_erasure(p_account,p_token));
  when 'verify' then return public.workset_verify_erasure_references(p_account,p_token);
  when 'complete' then return to_jsonb(public.workset_complete_deletion_and_notice(p_account,p_token));
  else raise exception 'Unknown worker operation' using errcode='22023';
 end case;
end
$worker$;
revoke all on function workset_deletion_private.worker_dispatch(text,uuid,uuid) from public,anon,authenticated,service_role;
-- API facade runs with the caller's privileges, not as owner. The private
-- function remains outside exposed schemas; both execute grants stay off.
create function public.workset_erasure_worker_dispatch(p_action text,p_account uuid default null,p_token uuid default null)
returns jsonb language sql security invoker set search_path='' as $worker$
 select workset_deletion_private.worker_dispatch(p_action,p_account,p_token)
$worker$;
revoke all on function public.workset_erasure_worker_dispatch(text,uuid,uuid) from public,anon,authenticated,service_role;
commit;
