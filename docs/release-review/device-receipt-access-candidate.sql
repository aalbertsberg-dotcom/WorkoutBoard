-- REVIEW ONLY. No production apply or grants.
-- Current production hook (Dec 28) denies guest receipt registration because
-- it is not in the exact private RPC allowlist. Add ONLY that active-owner RPC.
-- Preserve the existing active-account check and every other path.
begin;
do $receipt_gate$
declare definition text; revised text;
 old_tail constant text:=$old$'rpc/workset_edge_email_verified') then$old$;
 new_tail constant text:=$new$'rpc/workset_edge_email_verified','rpc/workset_register_device_erasure_receipt') then$new$;
begin
 select pg_get_functiondef(p.oid) into definition from pg_proc p
 where p.oid=to_regprocedure('public.workset_require_active_data_request()') and not p.prosecdef;
 if definition is null
 or strpos(definition,'if not workset_deletion_gate.current_account_active() then')=0
 or strpos(definition,'if not workset_deletion_gate.current_email_verified() then')=0
 or strpos(definition,old_tail)=0
 or strpos(definition,'rpc/workset_register_device_erasure_receipt')>0
 then raise exception 'Unexpected pre-request gate; review current definition before modification';end if;
 revised:=replace(definition,old_tail,new_tail);
 if length(revised)-length(definition)<>length(new_tail)-length(old_tail)
 then raise exception 'Unexpected duplicate allowlist anchor';end if;
 execute revised;
end $receipt_gate$;
-- Replacing existing invoker function preserves owner and ACL. Registration
-- and anonymous receipt checking remain dormant; no extra grants here.
commit;
