\set ON_ERROR_STOP on
-- Existing synthetic login helper; actor 5 is an active verified account.
set role authenticated;
select public.reconciliation_fixture_login(5);
do $$declare p jsonb;s jsonb;receipt jsonb;begin
 p:=jsonb_build_object('id','81000000-0000-4000-8000-000000000001','user_id',auth.uid(),'scheduled_date','2026-12-21','title','Fixture completion','workout','{}'::jsonb,'status','completed','created_at','2026-12-21T12:00:00Z','updated_at','2026-12-21T12:30:00Z');
 s:=jsonb_build_object('id','82000000-0000-4000-8000-000000000001','user_id',auth.uid(),'planned_workout_id',p->'id','title','Fixture completion','session_date',p->'scheduled_date','workout',p->'workout','total_volume',100,'created_at',p->'created_at','updated_at',p->'updated_at','completed_at',p->'updated_at');
 receipt:=public.workset_complete_workout(p,'{"kind":"insert"}',s,null);
 if receipt->>'committed'<>'true' or receipt->>'session_id'<>s->>'id' then raise exception 'Completion not confirmed';end if;
 if public.workset_complete_workout(p,'{"kind":"insert"}',s,null) is distinct from receipt then raise exception 'Completion retry changed';end if;
 if (select count(*) from public.training_sessions where id=(s->>'id')::uuid and completed_at is not null)<>1 then raise exception 'History unavailable or duplicate';end if;
end$$;
select public.reconciliation_fixture_login(2);
do $$begin
 if exists(select 1 from public.training_sessions where id='82000000-0000-4000-8000-000000000001') then raise exception 'Foreign History visible';end if;
end$$;
reset role;
\echo 'PASS actual atomic completion RPC, idempotent retry, own History and cross-owner denial after least-privilege candidate'
