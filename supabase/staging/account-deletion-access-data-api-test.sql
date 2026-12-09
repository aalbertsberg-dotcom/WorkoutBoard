-- Synthetic SQL pre-request check; real HTTP routing needs Supabase staging.
begin;
select public.workset_deletion_request('00000000-0000-4000-8000-000000000001','schedule');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$begin
 begin
  perform public.workset_require_active_data_request();
  raise exception 'suspended caller accepted';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.workset_require_active_data_request();
select set_config('request.jwt.claim.sub','',true);
do $$begin
 begin perform public.workset_require_active_data_request(); raise exception 'missing identity accepted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
select public.workset_require_active_data_request();
reset role;
set local role service_role;
select public.workset_require_active_data_request();
reset role;
select public.workset_deletion_request('00000000-0000-4000-8000-000000000001','restore');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.workset_require_active_data_request();
reset role;
rollback;
