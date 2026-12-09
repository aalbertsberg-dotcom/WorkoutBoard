-- Full Supabase staging schema only; transaction always rolls back.
begin;
do $$
declare a uuid:='f0000000-0000-4000-8000-000000000031'; b uuid:='f0000000-0000-4000-8000-000000000032'; j jsonb; tok uuid; v jsonb;
begin
 insert into auth.users(id,email,aud,role,raw_user_meta_data) values(a,'erasure-a@example.invalid','authenticated','authenticated','{}'),(b,'erasure-b@example.invalid','authenticated','authenticated','{}');
 insert into public.one_rep_max_history(user_id,lift,old_value,new_value,changed_by,change_source) values(b,'Bench',100,110,a,'admin');
 insert into public.workout_templates(user_id,name,workout) values(b,'Synthetic shared template',jsonb_build_object('actor',a::text));
 perform public.workset_deletion_request(a,'delete_now');
 j:=public.workset_deletion_claim(); tok:=(j->>'leaseToken')::uuid;
 if j->>'accountId' is distinct from a::text then raise exception 'incorrect job'; end if;
 perform public.workset_capture_deletion_receipt(a,tok);
 if public.workset_scrub_erasure_actor_refs(a,tok)<>1 then raise exception 'actor scrub failed'; end if;
 delete from auth.users where id=a;
 v:=public.workset_verify_erasure_references(a,tok);
 if v->>'ok'<>'false' or not (v->'references' ? 'workout_templates.workout') then raise exception 'JSON residue not detected: %',v; end if;
 if not exists(select 1 from public.one_rep_max_history where user_id=b and new_value=110 and changed_by is null) then raise exception 'other user history lost'; end if;
 update public.workout_templates set workout='{}'::jsonb where user_id=b and name='Synthetic shared template';
 v:=public.workset_verify_erasure_references(a,tok);
 if v->>'ok'<>'true' then raise exception 'unexpected residual reference: %',v; end if;
 if has_function_privilege('anon','public.workset_verify_erasure_references(uuid,uuid)','execute') or has_function_privilege('authenticated','public.workset_scrub_erasure_actor_refs(uuid,uuid)','execute') then raise exception 'privileged helper exposed'; end if;
end $$;
rollback;
select 'PASS: non-FK actor scrub preserves other-user 1RM history, detects residual JSON, verifies after removal; rollback' result;
