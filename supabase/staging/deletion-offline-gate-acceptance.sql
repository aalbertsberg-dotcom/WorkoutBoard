-- WorkSet-Staging only. Synthetic users and session claims, transaction rolled back.
begin;
do $$begin if exists(select 1 from auth.users) then raise exception 'Staging fixture requires empty auth users';end if;end$$;
insert into auth.users(id,email,aud,role,raw_user_meta_data) values
('f2000000-0000-4000-8000-000000000001','ws-stage-deletion-a@example.invalid','authenticated','authenticated','{}'),
('f2000000-0000-4000-8000-000000000002','ws-stage-deletion-b@example.invalid','authenticated','authenticated','{}');
insert into auth.sessions(id,user_id,created_at,updated_at) values
('f2000000-0000-4000-8000-000000000011','f2000000-0000-4000-8000-000000000001',now(),now()),
('f2000000-0000-4000-8000-000000000012','f2000000-0000-4000-8000-000000000002',now(),now());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f2000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"f2000000-0000-4000-8000-000000000011"}',true);
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000001',true);
do $$begin
 if not workset_deletion_gate.current_account_active() then raise exception 'Fixture not active';end if;
 insert into public.planned_workouts(id,user_id,title,scheduled_date,workout,status,created_at,updated_at)
 values('f2000000-0000-4000-8000-000000000021',auth.uid(),'A test','2026-12-16','{}','started',now(),'2026-12-16T10:00Z');
end$$;
set local role service_role;
select public.workset_deletion_request_for_session('f2000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000011','schedule');
set local role authenticated;
do $$declare a jsonb;b jsonb;p jsonb;s jsonb;begin
 if workset_deletion_gate.current_account_active() or exists(select 1 from public.planned_workouts) then raise exception 'Suspended actor can read';end if;
 a:=jsonb_build_object('user_id',auth.uid(),'squat',200,'updated_at','2026-12-16T12:00Z');b:=a||'{"squat":170}';
 begin perform public.workset_save_strength_maxes(a,'{"kind":"insert"}',b,'{"kind":"insert"}');raise exception 'Suspended actor wrote maxima';exception when insufficient_privilege or unique_violation then null;end;
 p:=jsonb_build_object('id','f2000000-0000-4000-8000-000000000031','user_id',auth.uid(),'scheduled_date','2026-12-16','title','Blocked','workout','{}'::jsonb,'status','completed','created_at','2026-12-16T10:00Z','updated_at','2026-12-16T11:00Z');
 s:=jsonb_build_object('id','f2000000-0000-4000-8000-000000000032','user_id',auth.uid(),'planned_workout_id',p->'id','title',p->'title','session_date',p->'scheduled_date','workout',p->'workout','total_volume',100,'created_at',p->'created_at','updated_at',p->'updated_at','completed_at',p->'updated_at');
 begin perform public.workset_complete_workout(p,'{"kind":"insert"}',s,null);raise exception 'Suspended actor completed workout';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"f2000000-0000-4000-8000-000000000002","role":"authenticated","session_id":"f2000000-0000-4000-8000-000000000012"}',true);
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000002',true);
do $$begin
 if not workset_deletion_gate.current_account_active() then raise exception 'Independent account suspended';end if;
 insert into public.planned_workouts(id,user_id,title,scheduled_date,workout,status) values('f2000000-0000-4000-8000-000000000022',auth.uid(),'B test','2026-12-16','{}','started');
 if exists(select 1 from public.planned_workouts where id='f2000000-0000-4000-8000-000000000021') then raise exception 'Foreign row exposed';end if;
end$$;
set local role service_role;
select public.workset_deletion_request_for_session('f2000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000011','restore');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f2000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"f2000000-0000-4000-8000-000000000011"}',true);
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000001',true);
do $$begin if not workset_deletion_gate.current_account_active() or not exists(select 1 from public.planned_workouts where id='f2000000-0000-4000-8000-000000000021') then raise exception 'Explicit restore failed';end if;end$$;
rollback;
select 'PASS: suspension blocks new completion and strength RPCs, unrelated account remains active, explicit restore succeeds; rollback' result;
