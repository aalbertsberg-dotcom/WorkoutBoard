-- Execute only on an empty disposable staging DB, after lifecycle SQL.
-- This suite never creates/deletes actual Auth accounts or training data.
begin;
do $$
begin
  if has_function_privilege('anon','public.workset_deletion_request(uuid,text)','EXECUTE')
     or has_function_privilege('authenticated','public.workset_deletion_request(uuid,text)','EXECUTE')
     or has_function_privilege('authenticated','public.workset_deletion_claim()','EXECUTE')
     or has_function_privilege('anon','public.workset_deletion_worker(uuid,uuid,text)','EXECUTE')
     or has_schema_privilege('authenticated','workset_deletion_private','USAGE')
     or has_table_privilege('authenticated','workset_deletion_private.requests','SELECT')
     or has_table_privilege('anon','workset_deletion_private.requests','UPDATE') then
    raise exception 'private lifecycle exposed';
  end if;
end $$;
set local role service_role;
do $$
declare
  a constant uuid:='00000000-0000-4000-8000-000000000001';
  b constant uuid:='00000000-0000-4000-8000-000000000002';
  c constant uuid:='00000000-0000-4000-8000-000000000003';
  first jsonb; second jsonb; job jsonb; next_job jsonb; token uuid; failed boolean;
begin
  if public.workset_deletion_request(a,'status')->>'status'<>'active' then raise exception 'default status'; end if;
  first:=public.workset_deletion_request(a,'schedule');
  if first->>'status'<>'scheduled' or (first->>'purgeAt')::timestamptz-(first->>'requestedAt')::timestamptz<>interval '720 hours' then raise exception 'wrong grace period'; end if;
  second:=public.workset_deletion_request(a,'schedule');
  if first<>second then raise exception 'duplicate extended deadline'; end if;
  if public.workset_deletion_claim() is not null then raise exception 'claimed before deadline'; end if;
  if public.workset_deletion_request(a,'restore')->>'status'<>'active' then raise exception 'restore failed'; end if;
  perform public.workset_deletion_request(a,'schedule');
  perform public.workset_deletion_request(b,'schedule');
  -- Synthetic test fixture: force deadline past without changing wall clock.
  update workset_deletion_private.requests set purge_at=clock_timestamp()-interval '1 second' where account_id=a;
  failed:=false;
  begin perform public.workset_deletion_request(a,'restore'); exception when others then failed:=true; end;
  if not failed then raise exception 'expired restore allowed'; end if;
  job:=public.workset_deletion_claim(); token:=(job->>'leaseToken')::uuid;
  if job->>'accountId' is distinct from a::text or token is null then raise exception 'due claim failed'; end if;
  if public.workset_deletion_claim() is not null then raise exception 'duplicate active lease'; end if;
  failed:=false;
  begin perform public.workset_deletion_worker(a,gen_random_uuid(),'confirm_erased'); exception when others then failed:=true; end;
  if not failed then raise exception 'wrong worker token allowed'; end if;
  perform public.workset_deletion_worker(a,token,'renew');
  perform public.workset_deletion_worker(a,token,'retry');
  next_job:=public.workset_deletion_claim();
  if next_job->>'accountId' is distinct from a::text or next_job->>'leaseToken'=job->>'leaseToken' then raise exception 'retry lease failed'; end if;
  token:=(next_job->>'leaseToken')::uuid;
  update workset_deletion_private.requests set lease_until=clock_timestamp()-interval '1 second' where account_id=a;
  failed:=false;
  begin perform public.workset_deletion_worker(a,token,'confirm_erased'); exception when others then failed:=true; end;
  if not failed then raise exception 'expired worker allowed'; end if;
  next_job:=public.workset_deletion_claim();
  if next_job->>'accountId' is distinct from a::text or next_job->>'leaseToken'=token::text then raise exception 'expired lease recovery failed'; end if;
  token:=(next_job->>'leaseToken')::uuid;
  if public.workset_deletion_worker(a,token,'confirm_erased')->>'status'<>'deleted' then raise exception 'completion transition failed'; end if;
  if public.workset_deletion_request(b,'status')->>'status'<>'scheduled' then raise exception 'second account modified'; end if;
  if public.workset_deletion_request(c,'delete_now')->>'status'<>'purging' then raise exception 'immediate deletion failed'; end if;
  if public.workset_deletion_claim()->>'accountId' is distinct from c::text then raise exception 'immediate deletion not claimable'; end if;
  if public.workset_deletion_request(a,'delete_now')->>'status'<>'deleted' then raise exception 'terminal state reopened'; end if;
end $$;
rollback;
