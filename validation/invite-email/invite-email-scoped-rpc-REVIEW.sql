-- REVIEW ONLY: independent Priority 2 invite-email boundary.
-- NOT a migration; no deployment authorization. Execute only in isolated
-- transaction with explicit ROLLBACK. Does not grant table or column DML.
CREATE SCHEMA workset_invite_email_private;
REVOKE ALL ON SCHEMA workset_invite_email_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA workset_invite_email_private TO service_role;

CREATE FUNCTION workset_invite_email_private.claim(p_actor uuid,p_kind text,p_related uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $claim$
DECLARE n public.workset_notifications%rowtype; target uuid; notification uuid;
  opted boolean; destination text; stamp timestamptz; matched integer;
BEGIN
  IF current_setting('role',true) IS DISTINCT FROM 'service_role'
    OR auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Restricted invitation transport' USING ERRCODE='42501';
  END IF;
  IF p_actor IS NULL OR p_related IS NULL OR p_kind IS NULL
    OR p_kind NOT IN ('friend_request','live_invite','program_invite') THEN
    RAISE EXCEPTION 'Invalid invitation scope' USING ERRCODE='22023';
  END IF;
  IF NOT workset_username_private.eligible(p_actor) THEN RETURN jsonb_build_object('status','not_found'); END IF;
  -- Only the actor of a notification generated for this exact invitation.
  SELECT count(*) INTO matched FROM public.workset_notifications
    WHERE actor_user_id=p_actor AND kind=p_kind AND related_id=p_related;
  IF matched<>1 THEN RETURN jsonb_build_object('status','not_found'); END IF;
  SELECT id,recipient_user_id INTO notification,target FROM public.workset_notifications
    WHERE actor_user_id=p_actor AND kind=p_kind AND related_id=p_related;
  -- Same pair-lock ordering as notification/block triggers. Never hold a
  -- database lock across an external email call.
  PERFORM workset_block_private.lock_pair(p_actor,target);
  SELECT * INTO n FROM public.workset_notifications
    WHERE id=notification AND actor_user_id=p_actor AND recipient_user_id=target
      AND kind=p_kind AND related_id=p_related FOR UPDATE;
  IF NOT FOUND OR target IS NULL OR target=p_actor
    OR NOT workset_username_private.eligible(p_actor)
    OR NOT workset_username_private.eligible(target)
    OR workset_block_private.pair_blocked(p_actor,target)
    OR n.resolved_at IS NOT NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
  IF NOT (CASE p_kind
    WHEN 'friend_request' THEN EXISTS(SELECT 1 FROM public.workset_friendships f
      WHERE f.id=p_related AND f.requester_user_id=p_actor AND f.addressee_user_id=target AND f.status='pending')
    WHEN 'live_invite' THEN EXISTS(SELECT 1 FROM public.together_invites i
      WHERE i.id=p_related AND i.sender_user_id=p_actor AND i.recipient_user_id=target AND i.status='pending')
    WHEN 'program_invite' THEN EXISTS(SELECT 1 FROM public.program_group_invites i
      WHERE i.id=p_related AND i.inviter_user_id=p_actor AND i.recipient_user_id=target AND i.status='pending')
    ELSE false END) THEN RETURN jsonb_build_object('status','not_found'); END IF;
  IF n.email_sent_at IS NOT NULL THEN RETURN jsonb_build_object('status','already_sent'); END IF;
  stamp:=clock_timestamp();
  IF n.created_at>stamp OR n.created_at<stamp-interval '15 minutes' THEN RETURN jsonb_build_object('status','expired'); END IF;
  SELECT p.workset_email_invites INTO opted FROM public.profiles p WHERE p.id=target;
  -- Missing profile or null preference is a denial, never an opt-in.
  -- A database lookup error propagates as an RPC error, not a false success.
  IF NOT FOUND OR opted IS DISTINCT FROM true THEN RETURN jsonb_build_object('status','opted_out'); END IF;
  IF n.email_claimed_at IS NOT NULL AND n.email_claimed_at>stamp-interval '10 minutes'
    THEN RETURN jsonb_build_object('status','already_processing'); END IF;
  SELECT u.email INTO destination FROM auth.users u
    WHERE u.id=target AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS false;
  IF NOT FOUND OR destination IS NULL OR length(destination) NOT BETWEEN 3 AND 320
    THEN RETURN jsonb_build_object('status','not_found'); END IF;
  UPDATE public.workset_notifications SET email_claimed_at=stamp
    WHERE id=n.id AND email_sent_at IS NULL AND email_claimed_at IS NOT DISTINCT FROM n.email_claimed_at
    RETURNING * INTO n;
  IF NOT FOUND THEN RETURN jsonb_build_object('status','unavailable'); END IF;
  -- Only the exact claimed notification is returned; never an arbitrary
  -- profile or recipient lookup. Timestamp token stays an exact SQL string.
  RETURN jsonb_build_object('status','claimed','id',n.id,'claimToken',n.email_claimed_at,
    'email',destination,'title',n.title,'body',n.body);
END $claim$;

CREATE FUNCTION workset_invite_email_private.finish(p_actor uuid,p_id uuid,p_claim timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $finish$
DECLARE target uuid; changed uuid;
BEGIN
  IF current_setting('role',true) IS DISTINCT FROM 'service_role'
    OR auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Restricted invitation transport' USING ERRCODE='42501';
  END IF;
  IF p_actor IS NULL OR p_id IS NULL OR p_claim IS NULL THEN RETURN false; END IF;
  SELECT recipient_user_id INTO target FROM public.workset_notifications
    WHERE id=p_id AND actor_user_id=p_actor AND kind IN ('friend_request','live_invite','program_invite');
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM workset_block_private.lock_pair(p_actor,target);
  UPDATE public.workset_notifications SET email_sent_at=clock_timestamp(),email_claimed_at=NULL
    WHERE id=p_id AND actor_user_id=p_actor AND recipient_user_id=target
      AND kind IN ('friend_request','live_invite','program_invite')
      AND email_claimed_at=p_claim AND email_sent_at IS NULL RETURNING id INTO changed;
  RETURN changed IS NOT NULL;
END $finish$;

CREATE FUNCTION public.workset_invite_email_claim(p_actor uuid,p_kind text,p_related uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $$ SELECT workset_invite_email_private.claim(p_actor,p_kind,p_related) $$;
CREATE FUNCTION public.workset_invite_email_finish(p_actor uuid,p_id uuid,p_claim timestamptz)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $$ SELECT workset_invite_email_private.finish(p_actor,p_id,p_claim) $$;
REVOKE ALL ON FUNCTION workset_invite_email_private.claim(uuid,text,uuid),workset_invite_email_private.finish(uuid,uuid,timestamptz),
  public.workset_invite_email_claim(uuid,text,uuid),public.workset_invite_email_finish(uuid,uuid,timestamptz)
  FROM PUBLIC,anon,authenticated,service_role;
-- Proposed exact activation grants, exercised in disposable CI ONLY.
GRANT EXECUTE ON FUNCTION workset_invite_email_private.claim(uuid,text,uuid),workset_invite_email_private.finish(uuid,uuid,timestamptz),
  public.workset_invite_email_claim(uuid,text,uuid),public.workset_invite_email_finish(uuid,uuid,timestamptz) TO service_role;
