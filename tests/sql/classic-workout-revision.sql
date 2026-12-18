\set ON_ERROR_STOP on
\ir workout-atomic-completion.sql
create table public.workout_logs(id uuid primary key,user_id uuid not null,program text not null,week integer not null,lift text not null,workout_date date not null,workout jsonb not null,completed_at timestamptz,created_at timestamptz not null,updated_at timestamptz not null,unique(user_id,program,week,lift));
create unique index legacy_log_unique on public.training_sessions(legacy_log_id);
alter table public.workout_logs enable row level security;
grant select,insert,update,delete on public.workout_logs to authenticated;
grant delete on public.training_sessions to authenticated;
create policy own on public.workout_logs for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
\ir ../../docs/classic-workout-revision.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$declare w jsonb; h jsonb; r jsonb; b jsonb; receipt jsonb; wid uuid; hid uuid;begin
 w:=jsonb_build_object('user_id',auth.uid(),'program','Classic','week',1,'lift','Bench','workout_date','2026-12-16','workout','{"note":"first"}'::jsonb,'updated_at','2026-12-16T10:00:00.000001Z');
 h:=jsonb_build_object('user_id',auth.uid(),'program','Classic','week',1,'primary_lift','Bench','title','Bench Day','session_date',w->'workout_date','workout',w->'workout','total_volume',100,'updated_at',w->'updated_at','shared_session_id','00000000-0000-4000-8000-000000000098');
 r:=jsonb_build_object('user_id',auth.uid(),'session_id',h->'shared_session_id','workout',w->'workout','total_volume',-1,'updated_at',w->'updated_at');
 begin perform public.workset_save_classic_workout(w,'{"kind":"insert"}',h,r);raise exception 'Invalid shared write accepted';exception when check_violation then null;end;
 if exists(select 1 from public.workout_logs) or exists(select 1 from public.training_sessions where program='Classic') then raise exception 'Partial classic save';end if;
 r:=r||'{"total_volume":100}';
 receipt:=public.workset_save_classic_workout(w,'{"kind":"insert"}',h,r);
 wid:=(receipt->'log'->>'id')::uuid;hid:=(receipt->'session'->>'id')::uuid;
 b:=jsonb_build_object('kind','update','id',wid,'updatedAt',w->'updated_at');
 begin perform public.workset_cancel_classic_workout(wid,'2026-12-16T10:00:00.000002Z');raise exception 'Stale cancellation accepted';exception when serialization_failure then null;end;
 begin perform public.workset_save_classic_workout(w||'{"user_id":"00000000-0000-4000-8000-000000000002"}',b,h,r);raise exception 'Foreign write accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_save_classic_workout(w,'{"kind":"unknown"}',h,r);raise exception 'Unknown revision accepted';exception when serialization_failure then null;end;
 w:=w||'{"updated_at":"2026-12-16T11:00Z","completed_at":"2026-12-16T11:00Z"}';
 h:=h||jsonb_build_object('updated_at',w->'updated_at','completed_at',w->'completed_at');r:=r||jsonb_build_object('updated_at',w->'updated_at','completed_at',w->'completed_at');
 receipt:=public.workset_save_classic_workout(w,b,h,r);
 if (receipt->'session'->>'id')::uuid<>hid then raise exception 'Duplicate classic history';end if;
 begin perform public.workset_cancel_classic_workout(wid,'2026-12-16T11:00Z');raise exception 'Completed cancellation accepted';exception when serialization_failure then null;end;
 b:=jsonb_build_object('kind','update','id',wid,'updatedAt',w->'updated_at');
 begin perform public.workset_save_classic_workout(w,b,h,r);raise exception 'Completed history overwrite accepted';exception when serialization_failure then null;end;
 if (select count(*) from public.training_sessions where program='Classic')<>1 then raise exception 'Classic duplicate';end if;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.workset_save_classic_workout(jsonb,jsonb,jsonb,jsonb,timestamptz)','execute') or has_function_privilege('anon','public.workset_cancel_classic_workout(uuid,timestamptz)','execute') then raise exception 'Anonymous classic write allowed';end if;
end$$;
