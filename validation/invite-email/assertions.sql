DO $acl$ DECLARE r text; f text; p text; t text; BEGIN
 FOREACH f IN ARRAY ARRAY['public.workset_invite_email_claim(uuid,text,uuid)','public.workset_invite_email_finish(uuid,uuid,timestamptz)','workset_invite_email_private.claim(uuid,text,uuid)','workset_invite_email_private.finish(uuid,uuid,timestamptz)'] LOOP
  IF has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR NOT has_function_privilege('service_role',f,'EXECUTE') THEN RAISE EXCEPTION 'Bad RPC ACL %',f; END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['public.profiles','public.workset_notifications'] LOOP
  FOREACH p IN ARRAY ARRAY['SELECT','UPDATE','INSERT','DELETE'] LOOP
   IF has_table_privilege('service_role',t,p) THEN RAISE EXCEPTION 'Broad grant % %',t,p; END IF;
  END LOOP;
  IF has_any_column_privilege('service_role',t,'SELECT,UPDATE,INSERT') THEN RAISE EXCEPTION 'Column grant %',t;END IF;
 END LOOP;
 RAISE NOTICE 'PASS exact service-only RPC ACL; zero direct table/column grants';
END $acl$;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','friend_request','e2000000-0000-4000-8000-000000000011'); RAISE EXCEPTION 'Authenticated claim allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.workset_invite_email_finish('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000021',now()); RAISE EXCEPTION 'Authenticated finish allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','friend_request','e2000000-0000-4000-8000-000000000011'); RAISE EXCEPTION 'Anon claim allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims','{"role":"authenticated"}',true);
DO $$ BEGIN
 BEGIN PERFORM public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','friend_request','e2000000-0000-4000-8000-000000000011'); RAISE EXCEPTION 'Wrong JWT accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
DO $$ DECLARE a uuid:='e2000000-0000-4000-8000-000000000001'; peer uuid:='e2000000-0000-4000-8000-000000000003'; r uuid:='e2000000-0000-4000-8000-000000000011'; n jsonb; token timestamptz;
BEGIN
 IF public.workset_invite_email_claim(peer,'friend_request',r)->>'status'<>'not_found' THEN RAISE EXCEPTION 'Foreign actor accepted';END IF;
 n:=public.workset_invite_email_claim(a,'friend_request',r);
 IF n->>'status'<>'claimed' OR n->>'email'<>'receiver@example.invalid' THEN RAISE EXCEPTION 'Claim failed';END IF;
 token:=(n->>'claimToken')::timestamptz;
 IF public.workset_invite_email_claim(a,'friend_request',r)->>'status'<>'already_processing' THEN RAISE EXCEPTION 'Duplicate claim';END IF;
 IF public.workset_invite_email_finish(peer,(n->>'id')::uuid,token) OR public.workset_invite_email_finish(a,(n->>'id')::uuid,token-interval '1 second') THEN RAISE EXCEPTION 'Wrong claim finished';END IF;
 IF NOT public.workset_invite_email_finish(a,(n->>'id')::uuid,token) THEN RAISE EXCEPTION 'Finish failed';END IF;
 IF public.workset_invite_email_finish(a,(n->>'id')::uuid,token) THEN RAISE EXCEPTION 'Replay succeeded';END IF;
 IF public.workset_invite_email_claim(a,'friend_request',r)->>'status'<>'already_sent' THEN RAISE EXCEPTION 'Sent replay';END IF;
 RAISE NOTICE 'PASS exact actor, single claim, stale/foreign finish denied, sent replay denied';
END $$;
RESET ROLE;
UPDATE public.profiles SET workset_email_invites=false WHERE id='e2000000-0000-4000-8000-000000000002';
SET LOCAL ROLE service_role;
DO $$ BEGIN
 IF public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','live_invite','e2000000-0000-4000-8000-000000000012')->>'status'<>'opted_out' THEN RAISE EXCEPTION 'Opt-out bypass';END IF;
END $$;
RESET ROLE;
DELETE FROM public.profiles WHERE id='e2000000-0000-4000-8000-000000000002';
SET LOCAL ROLE service_role;
DO $$ BEGIN
 IF public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','live_invite','e2000000-0000-4000-8000-000000000012')->>'status'<>'opted_out' THEN RAISE EXCEPTION 'Missing preference bypass';END IF;
END $$;
RESET ROLE;
INSERT INTO public.profiles(id) VALUES ('e2000000-0000-4000-8000-000000000002');
UPDATE public.workset_notifications SET created_at=now()-interval '16 minutes' WHERE kind='live_invite';
SET LOCAL ROLE service_role;
DO $$ BEGIN
 IF public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','live_invite','e2000000-0000-4000-8000-000000000012')->>'status'<>'expired' THEN RAISE EXCEPTION 'Expired invite accepted';END IF;
END $$;
RESET ROLE;
UPDATE public.workset_notifications SET created_at=now()-interval '11 minutes',email_claimed_at=now()-interval '10 minutes 1 second' WHERE kind='live_invite';
SET LOCAL ROLE service_role;
DO $$ DECLARE n jsonb; BEGIN
 n:=public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','live_invite','e2000000-0000-4000-8000-000000000012');
 IF n->>'status'<>'claimed' THEN RAISE EXCEPTION 'Renewed claim failed';END IF;
 IF NOT public.workset_invite_email_finish('e2000000-0000-4000-8000-000000000001',(n->>'id')::uuid,(n->>'claimToken')::timestamptz) THEN RAISE EXCEPTION 'Live finish failed';END IF;
END $$;
RESET ROLE;
INSERT INTO public.workset_user_blocks VALUES ('e2000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001');
SET LOCAL ROLE service_role;
DO $$ BEGIN
 IF public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','program_invite','e2000000-0000-4000-8000-000000000013')->>'status'<>'not_found' THEN RAISE EXCEPTION 'Block bypass';END IF;
END $$;
RESET ROLE;
DELETE FROM public.workset_user_blocks;
UPDATE public.program_group_invites SET status='declined';
SET LOCAL ROLE service_role;
DO $$ BEGIN
 IF public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','program_invite','e2000000-0000-4000-8000-000000000013')->>'status'<>'not_found' THEN RAISE EXCEPTION 'Resolved invite accepted';END IF;
END $$;
RESET ROLE;
UPDATE public.program_group_invites SET status='pending';
SET LOCAL ROLE service_role;
DO $$ DECLARE n jsonb; BEGIN
 n:=public.workset_invite_email_claim('e2000000-0000-4000-8000-000000000001','program_invite','e2000000-0000-4000-8000-000000000013');
 IF n->>'status'<>'claimed' THEN RAISE EXCEPTION 'Program claim failed';END IF;
 IF NOT public.workset_invite_email_finish('e2000000-0000-4000-8000-000000000001',(n->>'id')::uuid,(n->>'claimToken')::timestamptz) THEN RAISE EXCEPTION 'Program finish failed';END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.workset_notifications WHERE email_sent_at IS NOT NULL AND email_claimed_at IS NULL)<>3 THEN RAISE EXCEPTION 'Unexpected terminal state';END IF;
 RAISE NOTICE 'PASS all three invite kinds; opt-out/missing preference, blocks, expiry, pending-only and retry gates';
END $$;
