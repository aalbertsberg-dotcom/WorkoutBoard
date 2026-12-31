-- Read-only preflight for the detached-restriction review candidate.
-- Re-run before any production migration. Failure means abort, not repair.
begin read only;
do $preflight$
declare e record;
begin
 for e in select * from (values
 ('public.is_workout_admin()','a4edbef05d8113cdc3467a837ab6179c','search_path=pg_catalog, pg_temp'),
 ('workset_deletion_gate.current_account_active()','858acc478c71c8b30bdb34b9df45820c','search_path=""'),
 ('workset_deletion_gate.current_email_verified()','082551968d1689c5a0eae54866daad82','search_path=""'),
 ('workset_moderation_private.restrict_reported_member(uuid,integer,uuid)','5fef826f615dcbe1c58d934d4c1eb2a5','search_path=""')
 ) v(signature,body_hash,path) loop
 if not exists(select 1 from pg_proc where oid=to_regprocedure(e.signature) and md5(prosrc)=e.body_hash and proconfig=array[e.path] and prosecdef and pg_get_userbyid(proowner)='postgres' and proacl::text='{postgres=X/postgres,authenticated=X/postgres}') then
 raise exception 'Moderation review definition drift: %',e.signature;end if;
 end loop;
 if to_regprocedure('public.workset_admin_review_detached_restriction(uuid,uuid,text,timestamptz)') is not null
 or to_regprocedure('workset_moderation_private.review_detached_restriction(uuid,uuid,text,timestamptz)') is not null then raise exception 'Review candidate already installed';end if;
 if not exists(select 1 from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1] where c.contype='f' and c.conrelid='workset_moderation_private.social_restrictions'::regclass and c.confrelid='public.workset_content_reports'::regclass and a.attname='report_id' and c.confdeltype='n') then raise exception 'Restriction report FK drift';end if;
end $preflight$;
commit;
