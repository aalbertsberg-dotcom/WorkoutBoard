begin;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 sa uuid:='10000000-0000-4000-8000-000000000001';
 sb uuid:='10000000-0000-4000-8000-000000000002';
 expired uuid:='10000000-0000-4000-8000-000000000003';
 denied boolean;
begin
 if has_function_privilege('authenticated','public.workset_deletion_session_valid(uuid,uuid)','EXECUTE')
 or has_function_privilege('anon','public.workset_deletion_allow_attempt(uuid,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.workset_deletion_request_for_session(uuid,uuid,text)','EXECUTE')
 or has_table_privilege('service_role','workset_deletion_private.reauth_attempts','SELECT') then raise exception 'authorization helper exposed'; end if;
 insert into auth.users values(a),(b);
 insert into auth.sessions values(sa,a,null),(sb,b,null),(expired,a,now()-interval '1 minute');
 if not public.workset_deletion_session_valid(a,sa) or public.workset_deletion_session_valid(a,sb)
 or public.workset_deletion_session_valid(a,expired) then raise exception 'incorrect session validation'; end if;
 if public.workset_deletion_allow_attempt(a,sb) then raise exception 'cross-account throttle accepted'; end if;
 for i in 1..5 loop
  if not public.workset_deletion_allow_attempt(a,sa) then raise exception 'early rate limit'; end if;
 end loop;
 if public.workset_deletion_allow_attempt(a,sa) then raise exception 'rate limit bypass'; end if;
 if not public.workset_deletion_allow_attempt(b,sb) then raise exception 'other user throttled'; end if;
 update workset_deletion_private.reauth_attempts set window_started_at=now()-interval '16 minutes' where account_id=a;
 if not public.workset_deletion_allow_attempt(a,sa) then raise exception 'window did not reset'; end if;
 denied:=false;
 begin perform public.workset_deletion_request_for_session(a,sb,'delete_now'); exception when others then denied:=true; end;
 if not denied then raise exception 'session substitution accepted'; end if;
 if public.workset_deletion_request_for_session(a,sa,'schedule')->>'status'<>'scheduled' then raise exception 'valid request rejected'; end if;
 delete from auth.sessions where id=sa;
 denied:=false;
 begin perform public.workset_deletion_request_for_session(a,sa,'restore'); exception when others then denied:=true; end;
 if not denied then raise exception 'revoked session restored account'; end if;
 if public.workset_deletion_request_for_session(b,sb,'status')->>'status'<>'active' then raise exception 'other account affected'; end if;
 delete from auth.users where id=a;
 if exists(select 1 from workset_deletion_private.reauth_attempts where account_id=a) then raise exception 'throttle record survived deletion'; end if;
end $$;
set local role service_role;
do $$
begin
 if not public.workset_deletion_session_valid('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002') then raise exception 'service session gate failed'; end if;
end $$;
rollback;
