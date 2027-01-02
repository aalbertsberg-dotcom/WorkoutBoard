-- Run only in the disposable CI fixture after the candidate SQL.
set role authenticated;
select set_config('fixture.uid','00000000-0000-4000-8000-000000000001',false);
select set_config('fixture.active','yes',false);
select set_config('fixture.verified','yes',false);
select set_config('fixture.admin','no',false);
do $test$
declare n integer;
begin
 update public.workset_wod_templates set title='Corrected',minutes=9,steps=array['12 squats'],format='EMOM' where id='00000000-0000-4000-8000-000000000011';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Owner edit failed'; end if;
 if not exists(select 1 from public.workset_wod_templates where id='00000000-0000-4000-8000-000000000011' and status='private' and reviewed_at is null and title='Corrected' and format='EMOM' and minutes=9 and steps=array['12 squats']) then raise exception 'Incorrect saved record'; end if;
 update public.workset_wod_templates set title='Unauthorized' where id='00000000-0000-4000-8000-000000000021';
 get diagnostics n=row_count; if n<>0 then raise exception 'Cross-owner edit permitted'; end if;
 update public.workset_wod_templates set title='Unauthorized' where id='00000000-0000-4000-8000-000000000012';
 get diagnostics n=row_count; if n<>0 then raise exception 'Pending edit permitted'; end if;
 begin
  update public.workset_wod_templates set status='approved' where id='00000000-0000-4000-8000-000000000011';
  raise exception 'Owner published a private workout';
 exception when insufficient_privilege then null; end;
 begin
  update public.workset_wod_templates set user_id='00000000-0000-4000-8000-000000000002' where id='00000000-0000-4000-8000-000000000011';
  raise exception 'Owner changed identity';
 exception when insufficient_privilege then null; end;
 begin
  update public.workset_wod_templates set reviewed_at=now() where id='00000000-0000-4000-8000-000000000011';
  raise exception 'Owner changed moderation timestamp';
 exception when insufficient_privilege then null; end;
 begin
  update public.workset_wod_templates set steps=array[repeat('x',201)] where id='00000000-0000-4000-8000-000000000011';
  raise exception 'Invalid instruction accepted';
 exception when invalid_parameter_value then null; end;
end $test$;
-- The application RPC performs the exact comparison under invoker RLS.
do $test$
declare n integer;
begin
 select count(*) into n from public.workset_update_private_workout(
 '00000000-0000-4000-8000-000000000011','Corrected','EMOM',9,array['12 squats'],
 'RPC corrected','Other',null,array['Rows, then "go"']);
 if n<>1 then raise exception 'Owner RPC failed'; end if;
 select count(*) into n from public.workset_update_private_workout(
 '00000000-0000-4000-8000-000000000011','Corrected','EMOM',9,array['12 squats'],
 'Stale overwrite','Other',null,array['Stale']);
 if n<>0 then raise exception 'Stale RPC permitted'; end if;
 select count(*) into n from public.workset_update_private_workout(
 '00000000-0000-4000-8000-000000000021','Other private','Other',null,array['10 rows'],
 'Other edit','Other',null,array['Changed']);
 if n<>0 then raise exception 'Cross-owner RPC permitted'; end if;
 select count(*) into n from public.workset_update_private_workout(
 '00000000-0000-4000-8000-000000000012','Submitted','AMRAP',8,array['10 squats'],
 'Pending edit','AMRAP',8,array['Changed']);
 if n<>0 then raise exception 'Pending RPC edit permitted'; end if;
 select count(*) into n from public.workset_update_private_workout(
 '00000000-0000-4000-8000-000000000011','RPC corrected','Other',null,array['Rows, then "go"'],
 'Null duration checked','Other',null,array['10 rows']);
 if n<>1 then raise exception 'Null duration comparison failed'; end if;
end $test$;
-- Guest can edit their own private workout; deletion-pending account cannot.
select set_config('fixture.verified','no',false);
do $test$
declare n integer;
begin
 update public.workset_wod_templates set title='Guest private edit' where id='00000000-0000-4000-8000-000000000011';
 get diagnostics n=row_count; if n<>1 then raise exception 'Private guest edit failed'; end if;
end $test$;
select set_config('fixture.active','no',false);
do $test$
declare n integer;
begin
 update public.workset_wod_templates set title='Inactive edit' where id='00000000-0000-4000-8000-000000000011';
 get diagnostics n=row_count; if n<>0 then raise exception 'Inactive account edit permitted'; end if;
end $test$;
-- Verified administrator must still moderate unchanged submitted text only.
select set_config('fixture.active','yes',false);
select set_config('fixture.verified','yes',false);
select set_config('fixture.admin','yes',false);
select set_config('fixture.uid','00000000-0000-4000-8000-000000000003',false);
do $test$
declare n integer;
begin
 update public.workset_wod_templates set title='Admin changed private' where id='00000000-0000-4000-8000-000000000011';
 get diagnostics n=row_count; if n<>0 then raise exception 'Admin edited another private workout'; end if;
 begin
  update public.workset_wod_templates set title='Changed while approving',status='approved' where id='00000000-0000-4000-8000-000000000012';
  raise exception 'Admin altered submitted text';
 exception when insufficient_privilege then null; end;
 update public.workset_wod_templates set status='approved' where id='00000000-0000-4000-8000-000000000012';
 get diagnostics n=row_count; if n<>1 then raise exception 'Original approval path failed'; end if;
 begin
  update public.workset_wod_templates set title='Changed published text' where id='00000000-0000-4000-8000-000000000012';
  raise exception 'Admin altered published text';
 exception when insufficient_privilege then null; end;
 update public.workset_wod_templates set status='rejected' where id='00000000-0000-4000-8000-000000000012';
 get diagnostics n=row_count; if n<>1 then raise exception 'Original rejection path failed'; end if;
end $test$;
reset role;
set role anon;
do $test$
begin
 begin
  perform public.workset_update_private_workout(
 '00000000-0000-4000-8000-000000000011','Guest private edit','Other',null,array['10 rows'],
 'Anonymous edit','Other',null,array['Changed']);
  raise exception 'Anonymous RPC permitted';
 exception when insufficient_privilege then null; end;
 begin
  update public.workset_wod_templates set title='Anonymous edit';
  raise exception 'Anonymous update permitted';
 exception when insufficient_privilege then null; end;
end $test$;
reset role;
do $test$
begin
 if (select count(*) from public.workset_wod_templates)<>3 or not exists(select 1 from public.workset_wod_templates where id='00000000-0000-4000-8000-000000000021' and title='Other private') or not exists(select 1 from public.workset_wod_templates where id='00000000-0000-4000-8000-000000000012' and title='Submitted' and status='rejected' and reviewed_at is not null) then raise exception 'Unexpected row or moderation changes'; end if;
end $test$;
select 'Private owner edit and unchanged moderation checks passed' as result;
