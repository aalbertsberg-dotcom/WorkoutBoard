-- Idle WorkSet-Staging only; synthetic fixtures, always rollback. No production cleanup.
begin;
do $$begin if exists(select 1 from auth.users) or exists(select 1 from workset_deletion_private.requests where status in ('scheduled','purging')) then raise exception 'Run only against idle WorkSet-Staging';end if;end$$;
insert into workset_deletion_private.requests(account_id,status,requested_at,purge_at,completed_at)
values ('f6000000-0000-4000-8000-000000000001','deleted',now()-interval '92 days',now()-interval '92 days',now()-interval '91 days'),
('f6000000-0000-4000-8000-000000000002','deleted',now()-interval '90 days',now()-interval '90 days',now()-interval '89 days'),
('f6000000-0000-4000-8000-000000000003','active',null,null,null);
insert into workset_deletion_private.device_erasure_receipts(account_id,digest)
values ('f6000000-0000-4000-8000-000000000001',sha256(decode(repeat('a1',32),'hex'))),
('f6000000-0000-4000-8000-000000000002',sha256(decode(repeat('b2',32),'hex'))),
('f6000000-0000-4000-8000-000000000003',sha256(decode(repeat('c3',32),'hex')));
set local role anon;
do $$begin
 if public.workset_check_device_erasure_receipt(repeat('a1',32)) or not public.workset_check_device_erasure_receipt(repeat('b2',32)) or public.workset_check_device_erasure_receipt(repeat('c3',32)) then raise exception 'Receipt expiry boundary failed';end if;
 if has_function_privilege('anon','public.workset_prune_device_erasure_receipts()','EXECUTE') or has_function_privilege('authenticated','public.workset_prune_device_erasure_receipts()','EXECUTE') then raise exception 'Privileged maintenance exposed';end if;
end$$;
set local role service_role;
select public.workset_prune_device_erasure_receipts();
reset role;
do $$begin
 if exists(select 1 from workset_deletion_private.device_erasure_receipts where account_id='f6000000-0000-4000-8000-000000000001') then raise exception 'Expired digest retained';end if;
 if (select count(*) from workset_deletion_private.device_erasure_receipts where account_id in ('f6000000-0000-4000-8000-000000000002','f6000000-0000-4000-8000-000000000003'))<>2 then raise exception 'Current receipt lost';end if;
 if (select count(*) from workset_deletion_private.requests where account_id in ('f6000000-0000-4000-8000-000000000001','f6000000-0000-4000-8000-000000000002','f6000000-0000-4000-8000-000000000003'))<>3 then raise exception 'Lifecycle history lost';end if;
end$$;
rollback;
select 'PASS: expired receipt denied and pruned, current/active receipts preserved, maintenance service-only; all changes rolled back' as result;
