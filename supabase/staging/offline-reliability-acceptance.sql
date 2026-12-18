-- Only WorkSet-Staging; all synthetic data rolled back. Never run on production.
begin;
do $$begin if exists(select 1 from auth.users) then raise exception 'Staging fixture requires empty auth users';end if;end$$;
insert into auth.users(id,email,aud,role,raw_user_meta_data) values
('f1000000-0000-4000-8000-000000000001','ws-stage-offline-a@example.invalid','authenticated','authenticated','{}'),
('f1000000-0000-4000-8000-000000000002','ws-stage-offline-b@example.invalid','authenticated','authenticated','{}');
insert into auth.sessions(id,user_id,created_at,updated_at) values
('f1000000-0000-4000-8000-000000000011','f1000000-0000-4000-8000-000000000001',now(),now()),
('f1000000-0000-4000-8000-000000000012','f1000000-0000-4000-8000-000000000002',now(),now());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f1000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"f1000000-0000-4000-8000-000000000011"}',true);
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
do $test$
declare p jsonb;s jsonb; receipt jsonb;a jsonb;b jsonb;ab jsonb;bb jsonb; w jsonb;h jsonb;rev text;wid uuid;
begin
 if not workset_deletion_gate.current_account_active() then raise exception 'Synthetic actor not active';end if;
 p:=jsonb_build_object('id','f1000000-0000-4000-8000-000000000021','user_id',auth.uid(),'scheduled_date','2026-12-16','title','Synthetic workout','workout','{"exercises":[]}'::jsonb,'status','completed','created_at','2026-12-16T10:00Z','updated_at','2026-12-16T11:00Z');
 s:=jsonb_build_object('id','f1000000-0000-4000-8000-000000000022','user_id',auth.uid(),'planned_workout_id',p->'id','title',p->'title','session_date',p->'scheduled_date','workout',p->'workout','total_volume',100,'created_at',p->'created_at','updated_at',p->'updated_at','completed_at',p->'updated_at');
 receipt:=public.workset_complete_workout(p,'{"kind":"insert"}',s,null);
 if receipt->>'committed'<>'true' then raise exception 'Completion failed';end if;
 if public.workset_complete_workout(p,'{"kind":"insert"}',s,null) is distinct from receipt then raise exception 'Completion retry failed';end if;
 begin perform public.workset_complete_workout(p,'{"kind":"insert"}',s||'{"total_volume":200}',null);raise exception 'Divergent completion accepted';exception when serialization_failure then null;end;
 perform public.workset_correct_training_session((s->>'id')::uuid,(s->>'updated_at')::timestamptz,'Corrected synthetic','{"exercises":[],"note":"checked"}',110,50,null);
 begin perform public.workset_correct_training_session((s->>'id')::uuid,(s->>'updated_at')::timestamptz,'Stale','{}',120,50,null);raise exception 'Stale correction accepted';exception when serialization_failure then null;end;
 select case when x.user_id is null then '{"kind":"insert"}'::jsonb else jsonb_build_object('kind','update','updatedAt',x.updated_at) end into ab from (select 1) z left join public.one_rep_maxes x on x.user_id=auth.uid();
 select case when x.user_id is null then '{"kind":"insert"}'::jsonb else jsonb_build_object('kind','update','updatedAt',x.updated_at) end into bb from (select 1) z left join public.training_maxes x on x.user_id=auth.uid();
 a:=jsonb_build_object('user_id',auth.uid(),'squat',200,'bench',100,'updated_at','2026-12-16T12:00Z');b:=a||'{"squat":170,"bench":85}';
 receipt:=public.workset_save_strength_maxes(a,ab,b,bb);
 if receipt->>'committed'<>'true' or public.workset_save_strength_maxes(a,ab,b,bb) is distinct from receipt then raise exception 'Max pair or retry failed';end if;
 begin perform public.workset_save_strength_maxes(a||'{"squat":220}',ab,b||'{"squat":187}',bb);raise exception 'Stale maxima accepted';exception when serialization_failure then null;end;
 w:=jsonb_build_object('user_id',auth.uid(),'program','Classic synthetic','week',1,'lift','Bench','workout_date','2026-12-16','workout','{"note":"draft"}'::jsonb,'updated_at','2026-12-16T13:00Z');
 h:=jsonb_build_object('user_id',auth.uid(),'program','Classic synthetic','week',1,'primary_lift','Bench','title','Bench Day','session_date',w->'workout_date','workout',w->'workout','total_volume',0,'updated_at',w->'updated_at');
 receipt:=public.workset_save_classic_workout(w,'{"kind":"insert"}',h,null,null);
 wid:=(receipt->'log'->>'id')::uuid;rev:=receipt->'log'->>'updated_at';
 begin perform public.workset_cancel_classic_workout(wid,'2026-12-16T13:00:00.000001Z');raise exception 'Stale cancellation accepted';exception when serialization_failure then null;end;
 if not public.workset_cancel_classic_workout(wid,rev::timestamptz) then raise exception 'Cancellation failed';end if;
 if exists(select 1 from public.workout_logs where id=wid) then raise exception 'Cancelled log still present';end if;
end $test$;
select set_config('request.jwt.claims','{"sub":"f1000000-0000-4000-8000-000000000002","role":"authenticated","session_id":"f1000000-0000-4000-8000-000000000012"}',true);
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
do $$begin
 if exists(select 1 from public.training_sessions where id='f1000000-0000-4000-8000-000000000022') then raise exception 'Cross-account history exposed';end if;
 begin perform public.workset_correct_training_session('f1000000-0000-4000-8000-000000000022','2026-12-16T11:00Z','Foreign','{}',1,1,null);raise exception 'Foreign correction accepted';exception when insufficient_privilege then null;end;
end$$;
rollback;
select 'PASS: actual staging schema completion, retry, stale conflicts, correction, max pair, classic cancellation, cross-account isolation; rollback' as result;
