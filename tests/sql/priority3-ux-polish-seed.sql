-- Synthetic only, within the workflow transaction before applying the candidate.
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid$$;
create function pg_temp.sign_in(n integer) returns text language sql as $$select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.uid(n),'session_id',pg_temp.uid(n+1000),'is_anonymous',n=5,'role','authenticated')::text,true)$$;
create function pg_temp.check_case(label text,actual boolean) returns void language plpgsql security invoker as $$begin if actual is distinct from true then raise exception 'Case failed: %',label;end if;raise notice 'PASS polish: %',label;end$$;
insert into auth.users(id,email,is_anonymous,email_confirmed_at)
select pg_temp.uid(n),case when n=5 then null else 'synthetic-'||n||'@example.invalid' end,n=5,case when n in (4,5) then null else now() end from generate_series(1,7) n;
insert into auth.sessions(id,user_id,not_after) select pg_temp.uid(n+1000),pg_temp.uid(n),now()+interval '1 day' from generate_series(1,7) n where n<>6;
insert into workset_deletion_private.requests(account_id,status) values(pg_temp.uid(7),'scheduled');
insert into public.admin_users(user_id,username) values(pg_temp.uid(3),'andy');
insert into public.workset_user_blocks(blocker_user_id,blocked_user_id) values(pg_temp.uid(1),pg_temp.uid(2)),(pg_temp.uid(2),pg_temp.uid(1)),(pg_temp.uid(1),pg_temp.uid(4));
insert into public.workset_content_reports(id,reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence) values(pg_temp.uid(100),pg_temp.uid(1),pg_temp.uid(2),'user',pg_temp.uid(2),'other','');
