\set ON_ERROR_STOP on
-- Disposable fixture only. Candidate must remain completely dormant on hosted systems.
\ir ../../docs/release-review/guest-deletion-request-candidate.sql
begin;
insert into auth.users(id,email,is_anonymous,email_confirmed_at) values
 ('30000000-0000-4000-8000-000000000001',null,true,null),
 ('30000000-0000-4000-8000-000000000002',null,true,null),
 ('30000000-0000-4000-8000-000000000003',null,true,null),
 ('30000000-0000-4000-8000-000000000004',null,true,null);
insert into auth.sessions(id,user_id) select ('40000000-0000-4000-8000-00000000000'||right(id::text,1))::uuid,id from auth.users where id::text like '30000000-0000-4000-8000-00000000000%';
do $$declare
 a uuid:='30000000-0000-4000-8000-000000000001'; sa uuid:='40000000-0000-4000-8000-000000000001';
 b uuid:='30000000-0000-4000-8000-000000000002'; sb uuid:='40000000-0000-4000-8000-000000000002';
 c uuid:='30000000-0000-4000-8000-000000000003'; sc uuid:='40000000-0000-4000-8000-000000000003';
 d uuid:='30000000-0000-4000-8000-000000000004'; sd uuid:='40000000-0000-4000-8000-000000000004';
 proof text:=repeat('a',64); second text:=repeat('b',64); r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
  if has_function_privilege(r,'workset_deletion_private.guest_request(uuid,uuid,text,text)','execute') or has_table_privilege(r,'workset_deletion_private.guest_confirmation','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'Runtime grant exposed: %',r;end if;
 end loop;
 if not (select relrowsecurity from pg_class where oid='workset_deletion_private.guest_confirmation'::regclass) then raise exception 'Guest RLS missing';end if;
 if workset_deletion_private.guest_request(a,sb,'challenge',proof)->>'status'<>'denied' then raise exception 'Foreign session';end if;
 if workset_deletion_private.guest_request(a,sa,'challenge',proof)->>'status'<>'challenge_ready' then raise exception 'Issue failed';end if;
 if workset_deletion_private.guest_request(b,sb,'confirm',proof)->>'status'<>'denied' then raise exception 'Cross-owner proof';end if;
 if workset_deletion_private.guest_request(a,sa,'challenge',second)->>'status'<>'challenge_ready' then raise exception 'Replacement failed';end if;
 if workset_deletion_private.guest_request(a,sa,'confirm',proof)->>'status'<>'denied' then raise exception 'Old proof reused';end if;
 if workset_deletion_private.guest_request(a,sa,'confirm',second)->>'status'<>'purging' then raise exception 'Valid request failed';end if;
 if workset_deletion_private.guest_request(a,sa,'confirm',second)->>'status'<>'denied' then raise exception 'Replay accepted';end if;
 if workset_deletion_private.guest_request(b,sb,'challenge',proof)->>'status'<>'challenge_ready' then raise exception 'Issue B failed';end if;
 update workset_deletion_private.guest_confirmation set expires_at=clock_timestamp()-interval '1 second' where account_id=b;
 if workset_deletion_private.guest_request(b,sb,'confirm',proof)->>'status'<>'denied' then raise exception 'Expired proof';end if;
 if workset_deletion_private.guest_request(c,sc,'challenge',proof)->>'status'<>'challenge_ready' then raise exception 'Issue C failed';end if;
 update auth.users set is_anonymous=false,email='upgraded@example.invalid' where id=c;
 if workset_deletion_private.guest_request(c,sc,'confirm',proof)->>'status'<>'denied' then raise exception 'Upgraded identity accepted';end if;
 if workset_deletion_private.guest_request(d,sd,'challenge',proof)->>'status'<>'challenge_ready' then raise exception 'Issue D failed';end if;
 update auth.sessions set not_after=now()-interval '1 second' where id=sd;
 if workset_deletion_private.guest_request(d,sd,'confirm',proof)->>'status'<>'denied' then raise exception 'Expired session accepted';end if;
 if (select count(*) from workset_deletion_private.requests where status='purging')<>1 or not exists(select 1 from workset_deletion_private.requests where account_id=a and status='purging') then raise exception 'Unexpected request';end if;
 if (select count(*) from auth.users where id in (a,b,c,d))<>4 then raise exception 'Auth erasure occurred';end if;
 if exists(select 1 from workset_deletion_private.final_erasure_authorizations) then raise exception 'Final erasure authorized';end if;
end$$;
rollback;
\echo 'PASS owner-only guest confirmation, cross-account, replacement, expiry, stale upgrade, replay, no Auth erasure'
