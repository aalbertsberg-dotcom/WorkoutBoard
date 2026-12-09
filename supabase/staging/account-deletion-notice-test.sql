-- Run only on the isolated receipt fixture database.
begin;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';
 d uuid:='00000000-0000-4000-8000-000000000004';
 job jsonb; notice jsonb; again jsonb; tok uuid; nid uuid; denied boolean;
begin
 if has_function_privilege('authenticated','public.workset_capture_deletion_receipt(uuid,uuid)','EXECUTE')
 or has_function_privilege('anon','public.workset_claim_deletion_notice()','EXECUTE')
 or has_function_privilege('authenticated','public.workset_complete_deletion_and_notice(uuid,uuid)','EXECUTE')
 or has_table_privilege('service_role','workset_deletion_private.completion_notices','SELECT')
 then raise exception 'private notice data exposed'; end if;
 perform public.workset_deletion_request(a,'delete_now');
 job:=public.workset_deletion_claim(); tok:=(job->>'leaseToken')::uuid;
 if job->>'accountId'<>a::text then raise exception 'wrong account claimed'; end if;
 denied:=false;
 begin perform public.workset_capture_deletion_receipt(a,gen_random_uuid()); exception when others then denied:=true; end;
 if not denied then raise exception 'invalid token captured receipt'; end if;
 perform public.workset_capture_deletion_receipt(a,tok);
 if public.workset_claim_deletion_notice() is not null then raise exception 'notice before erasure'; end if;
 denied:=false;
 begin perform public.workset_complete_deletion_and_notice(a,tok); exception when others then denied:=true; end;
 if not denied then raise exception 'completion accepted while Auth exists'; end if;
 denied:=false;
 begin perform public.workset_deletion_worker(a,tok,'confirm_erased'); exception when others then denied:=true; end;
 if not denied then raise exception 'legacy completion bypass'; end if;
 delete from auth.users where id=a;
 -- Receipt survives an interrupted Auth deletion.
 perform public.workset_capture_deletion_receipt(a,tok);
 perform public.workset_complete_deletion_and_notice(a,tok);
 if (select status from workset_deletion_private.requests where account_id=a)<>'deleted' then raise exception 'not marked deleted'; end if;
 notice:=public.workset_claim_deletion_notice(); nid:=(notice->>'noticeId')::uuid; tok:=(notice->>'leaseToken')::uuid;
 if notice->>'recipientEmail'<>'a@example.invalid' or nid is null then raise exception 'wrong receipt'; end if;
 if public.workset_claim_deletion_notice() is not null then raise exception 'duplicate notice claim'; end if;
 perform public.workset_finish_deletion_notice(nid,tok,'retry');
 if public.workset_claim_deletion_notice() is not null then raise exception 'retry not delayed'; end if;
 update workset_deletion_private.completion_notices set next_attempt_at=now()-interval '1 minute' where notice_id=nid;
 again:=public.workset_claim_deletion_notice();
 if again->>'noticeId' is distinct from nid::text or again->>'leaseToken' is not distinct from tok::text then raise exception 'retry idempotency or lease broken'; end if;
 denied:=false;
 begin perform public.workset_finish_deletion_notice(nid,tok,'sent'); exception when others then denied:=true; end;
 if not denied then raise exception 'old token accepted'; end if;
 perform public.workset_finish_deletion_notice(nid,(again->>'leaseToken')::uuid,'sent');
 if exists(select 1 from workset_deletion_private.completion_notices where notice_id=nid and (state<>'sent' or recipient_email is not null)) then raise exception 'sent recipient retained'; end if;
 perform public.workset_deletion_request(b,'delete_now');
 job:=public.workset_deletion_claim(); tok:=(job->>'leaseToken')::uuid;
 perform public.workset_capture_deletion_receipt(b,tok);
 delete from auth.users where id=b;
 perform public.workset_complete_deletion_and_notice(b,tok);
 if (select state from workset_deletion_private.completion_notices where account_id=b)<>'not_applicable' or public.workset_claim_deletion_notice() is not null then raise exception 'unconfirmed address notified'; end if;
 perform public.workset_deletion_request(c,'delete_now');
 job:=public.workset_deletion_claim(); tok:=(job->>'leaseToken')::uuid;
 perform public.workset_capture_deletion_receipt(c,tok);
 delete from auth.users where id=c;
 perform public.workset_complete_deletion_and_notice(c,tok);
 notice:=public.workset_claim_deletion_notice(); nid:=(notice->>'noticeId')::uuid;
 update workset_deletion_private.completion_notices set first_attempt_at=now()-interval '24 hours',lease_until=now()-interval '1 second' where notice_id=nid;
 if public.workset_claim_deletion_notice() is not null then raise exception 'expired notice retried'; end if;
 if exists(select 1 from workset_deletion_private.completion_notices where notice_id=nid and (state<>'undelivered' or recipient_email is not null)) then raise exception 'expired address retained'; end if;
 -- No receipt must prevent completion even if Auth already disappeared.
 perform public.workset_deletion_request(d,'delete_now');
 job:=public.workset_deletion_claim(); tok:=(job->>'leaseToken')::uuid;
 delete from auth.users where id=d;
 denied:=false;
 begin perform public.workset_complete_deletion_and_notice(d,tok); exception when others then denied:=true; end;
 if not denied or (select status from workset_deletion_private.requests where account_id=d)<>'purging' then raise exception 'receipt/completion atomicity failed'; end if;
end $$;
set local role service_role;
do $$
begin
 if public.workset_claim_deletion_notice() is not null then raise exception 'unexpected notice'; end if;
end $$;
rollback;
