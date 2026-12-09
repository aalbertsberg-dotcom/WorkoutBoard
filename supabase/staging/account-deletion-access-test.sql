-- Disposable fixture assertions; every change rolls back.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
begin
  if (select count(*) from public.training_sessions)<>1 or (select count(*) from storage.objects)<>1 then
    raise exception 'active account isolation changed';
  end if;
  if exists(select 1 from public.training_sessions where id=2) then raise exception 'other account exposed'; end if;
  -- Resolve the relation OID via catalog; a name lookup by authenticated is
  -- correctly denied before has_table_privilege can run.
  if has_table_privilege('authenticated',(select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='workset_deletion_private' and c.relname='requests'),'SELECT') then raise exception 'request table exposed'; end if;
  begin
    perform 1 from workset_deletion_private.requests;
    raise exception 'private request table readable';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role service_role;
select public.workset_deletion_request('00000000-0000-4000-8000-000000000001','schedule');
set local role authenticated;
-- Same claim as before, modeling a JWT issued before the deletion request.
do $$
declare denied boolean:=false; affected integer;
begin
  if exists(select 1 from public.training_sessions) or exists(select 1 from storage.objects) then
    raise exception 'scheduled account can read';
  end if;
  begin insert into public.training_sessions values(3,auth.uid()); exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'scheduled account can insert'; end if;
  denied:=false;
  begin insert into storage.objects values(3,auth.uid()); exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'scheduled account can upload'; end if;
  update public.training_sessions set user_id=auth.uid() where id=1;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'scheduled account can update'; end if;
  delete from storage.objects where id=1;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'scheduled account can delete'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$
begin
  if (select count(*) from public.training_sessions)<>1 or (select count(*) from storage.objects)<>1
     or not exists(select 1 from public.training_sessions where id=2) then
    raise exception 'another active account affected';
  end if;
end $$;
set local role service_role;
select public.workset_deletion_request('00000000-0000-4000-8000-000000000001','restore');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
begin
  if (select count(*) from public.training_sessions)<>1 or (select count(*) from storage.objects)<>1 then
    raise exception 'explicit restore did not recover original access';
  end if;
  insert into public.training_sessions values(3,auth.uid());
end $$;
set local role service_role;
select public.workset_deletion_request('00000000-0000-4000-8000-000000000001','delete_now');
set local role authenticated;
do $$
begin
  if exists(select 1 from public.training_sessions) or exists(select 1 from storage.objects) then
    raise exception 'purging account can still read';
  end if;
end $$;
select set_config('request.jwt.claim.sub','',true);
do $$
begin
  if workset_deletion_gate.current_account_active() then raise exception 'missing identity allowed'; end if;
end $$;
rollback;
