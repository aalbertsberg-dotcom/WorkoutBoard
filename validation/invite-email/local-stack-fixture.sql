-- Only on a newly created, unlinked synthetic local stack. Do not use on hosted DB.
DO $$ BEGIN IF NOT pg_has_role(current_user,'supabase_auth_admin','USAGE') OR EXISTS(SELECT 1 FROM auth.users) THEN RAISE EXCEPTION 'Expected empty local auth fixture with disposable owner membership';END IF;END $$;
CREATE SCHEMA workset_username_private; CREATE SCHEMA workset_block_private; CREATE SCHEMA workset_deletion_private; CREATE SCHEMA workset_moderation_private; CREATE SCHEMA workset_deletion_gate; CREATE SCHEMA app_private;
CREATE TABLE workset_deletion_private.requests(account_id uuid PRIMARY KEY,status text);
CREATE TABLE workset_moderation_private.social_restrictions(user_id uuid,expires_at timestamptz);
CREATE TABLE public.workset_user_blocks(blocker_user_id uuid,blocked_user_id uuid);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,workset_email_invites boolean NOT NULL DEFAULT true);
CREATE TABLE public.workset_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),recipient_user_id uuid NOT NULL,actor_user_id uuid,kind text NOT NULL,title text NOT NULL,body text NOT NULL DEFAULT '',related_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),resolved_at timestamptz,email_claimed_at timestamptz,email_sent_at timestamptz,read_at timestamptz,UNIQUE(recipient_user_id,kind,related_id));
CREATE TABLE public.workset_friendships(id uuid PRIMARY KEY,requester_user_id uuid,addressee_user_id uuid,status text,requester_display_name text NOT NULL DEFAULT 'Synthetic sender',addressee_display_name text NOT NULL DEFAULT 'Synthetic recipient',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.together_invites(id uuid PRIMARY KEY,sender_user_id uuid,recipient_user_id uuid,status text,sender_display_name text NOT NULL DEFAULT 'Synthetic sender',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.program_group_invites(id uuid PRIMARY KEY,inviter_user_id uuid,recipient_user_id uuid,status text,group_id uuid,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY; ALTER TABLE public.workset_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles,public.workset_notifications FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION workset_block_private.lock_pair(a uuid, b uuid)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workset-block:'||least(a,b)::text||':'||greatest(a,b)::text,0))
$function$;
CREATE OR REPLACE FUNCTION workset_block_private.pair_blocked(a uuid, b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from public.workset_user_blocks x where (x.blocker_user_id=a and x.blocked_user_id=b) or (x.blocker_user_id=b and x.blocked_user_id=a))
$function$;
CREATE OR REPLACE FUNCTION workset_block_private.suppress_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.actor_user_id is not null then
  perform workset_block_private.lock_pair(new.actor_user_id,new.recipient_user_id);
  if workset_block_private.pair_blocked(new.actor_user_id,new.recipient_user_id) then return null; end if;
 end if;
 return new;
end
$function$;
CREATE OR REPLACE FUNCTION workset_username_private.eligible(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from auth.users u where u.id=p_user and u.is_anonymous is false
   and u.email is not null and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=statement_timestamp()))
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=p_user and d.status<>'active')
 and not exists(select 1 from workset_moderation_private.social_restrictions r where r.user_id=p_user and r.expires_at>statement_timestamp())
$function$;
CREATE TRIGGER workset_block_notification_guard BEFORE INSERT OR UPDATE ON public.workset_notifications FOR EACH ROW EXECUTE FUNCTION workset_block_private.suppress_notification();

CREATE TABLE public.program_groups(id uuid PRIMARY KEY,name text);
CREATE OR REPLACE FUNCTION app_private.workset_friend_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.status='pending' and (tg_op='INSERT' or old.status is distinct from 'pending'
   or old.created_at is distinct from new.created_at) then
   perform app_private.workset_notify(new.addressee_user_id,new.requester_user_id,
    'friend_request','New friend request',
    new.requester_display_name||' wants to connect on WorkSet.',new.id);
 elsif new.status='accepted' and tg_op='UPDATE' and old.status is distinct from 'accepted' then
   perform app_private.workset_notify(new.requester_user_id,new.addressee_user_id,
    'friend_accepted','Friend request accepted',
    new.addressee_display_name||' accepted your friend request.',new.id);
 end if;
 return new;
end;
$function$;
CREATE OR REPLACE FUNCTION app_private.workset_group_invite_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare group_name text;
begin
 if new.status='pending' and (tg_op='INSERT' or old.status is distinct from 'pending'
   or old.created_at is distinct from new.created_at) then
  select g.name into group_name from public.program_groups g where g.id=new.group_id;
  perform app_private.workset_notify(new.recipient_user_id,new.inviter_user_id,
   'program_invite','Program group invitation',
   'Join '||coalesce(group_name,'a WorkSet group')||
   '. Accepting will share your future completed workouts for this program with group members. You can turn sharing off.',
   new.id);
 end if;
 return new;
end;
$function$;
CREATE OR REPLACE FUNCTION app_private.workset_live_invite_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.status='pending' and (tg_op='INSERT' or old.status is distinct from 'pending'
   or old.created_at is distinct from new.created_at) then
  perform app_private.workset_notify(new.recipient_user_id,new.sender_user_id,
   'live_invite','Workout invitation',
   new.sender_display_name||' invited you to train together.',new.id);
 end if;
 return new;
end;
$function$;
CREATE OR REPLACE FUNCTION app_private.workset_notify(p_recipient uuid, p_actor uuid, p_kind text, p_title text, p_body text, p_related uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if p_recipient is null or p_related is null or p_recipient=p_actor then return; end if;
 insert into public.workset_notifications(
  recipient_user_id,actor_user_id,kind,title,body,related_id)
 values(p_recipient,p_actor,p_kind,left(p_title,140),left(p_body,280),p_related)
 on conflict(recipient_user_id,kind,related_id) do update
 set actor_user_id=excluded.actor_user_id,title=excluded.title,body=excluded.body,
     created_at=now(),read_at=null,resolved_at=null,
     email_sent_at=case when public.workset_notifications.email_sent_at>now()-interval '24 hours'
       then public.workset_notifications.email_sent_at else null end,
     email_claimed_at=null;
end;
$function$;
CREATE OR REPLACE FUNCTION app_private.workset_resolve_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k text;receiver uuid;
begin
 if new.status='pending' or old.status=new.status then return new; end if;
 if tg_table_name='workset_friendships' then
   k:='friend_request';receiver:=new.addressee_user_id;
 elsif tg_table_name='together_invites' then
   k:='live_invite';receiver:=new.recipient_user_id;
 elsif tg_table_name='program_group_invites' then
   k:='program_invite';receiver:=new.recipient_user_id;
 else return new;
 end if;
 update public.workset_notifications
 set resolved_at=now(),read_at=coalesce(read_at,now())
 where recipient_user_id=receiver and kind=k and related_id=new.id;
 return new;
end;
$function$;
CREATE OR REPLACE FUNCTION public.workset_edge_account_active()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select auth.uid() is not null and workset_deletion_gate.current_account_active();
$function$;
CREATE OR REPLACE FUNCTION public.workset_edge_email_verified()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select workset_deletion_gate.current_account_active() and workset_deletion_gate.current_email_verified()
$function$;
CREATE OR REPLACE FUNCTION public.workset_require_active_data_request()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare path text:=ltrim(coalesce(current_setting('request.path',true),''),'/');
begin
 if current_user='authenticated' then
  if not workset_deletion_gate.current_account_active() then
   raise exception using errcode='42501',message='Account access suspended';
  end if;
  if not workset_deletion_gate.current_email_verified() then
   if path like 'rpc/%' then
    if path not in ('rpc/is_workout_admin','rpc/start_program_tracking','rpc/pause_program_tracking','rpc/resume_program_tracking','rpc/resume_program_tracking_with_option','rpc/complete_program_tracking','rpc/cancel_program_tracking','rpc/update_my_training_session','rpc/workset_cancel_classic_workout','rpc/workset_complete_workout','rpc/workset_correct_training_session','rpc/workset_save_classic_workout','rpc/workset_save_strength_maxes','rpc/workset_sync_device_nutrition','rpc/workset_edge_account_active','rpc/workset_edge_email_verified') then
     raise exception using errcode='42501',message='Verify your email to use this feature';
    end if;
   elsif path='' or path like '%/%' then
    raise exception using errcode='42501',message='Unverified account request unavailable';
   end if;
  end if;
 end if;
end $function$;
CREATE OR REPLACE FUNCTION workset_deletion_gate.current_account_active()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); session_claim text:=auth.jwt()->>'session_id';
begin
 if actor is null or session_claim is null or session_claim !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 return exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.id=session_claim::uuid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp()))
 and not exists(select 1 from workset_deletion_private.requests d where d.account_id=actor and d.status<>'active');
end $function$;
CREATE OR REPLACE FUNCTION workset_deletion_gate.current_email_verified()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false' and exists (
  select 1 from auth.users u where u.id=auth.uid()
   and u.is_anonymous is false and u.email is not null and u.email_confirmed_at is not null
 )
$function$;
CREATE TRIGGER invite_friend_notify AFTER INSERT OR UPDATE ON public.workset_friendships FOR EACH ROW EXECUTE FUNCTION app_private.workset_friend_notification();
CREATE TRIGGER invite_live_notify AFTER INSERT OR UPDATE ON public.together_invites FOR EACH ROW EXECUTE FUNCTION app_private.workset_live_invite_notification();
CREATE TRIGGER invite_program_notify AFTER INSERT OR UPDATE ON public.program_group_invites FOR EACH ROW EXECUTE FUNCTION app_private.workset_group_invite_notification();
CREATE TRIGGER invite_friend_resolve AFTER UPDATE ON public.workset_friendships FOR EACH ROW EXECUTE FUNCTION app_private.workset_resolve_notification();
CREATE TRIGGER invite_live_resolve AFTER UPDATE ON public.together_invites FOR EACH ROW EXECUTE FUNCTION app_private.workset_resolve_notification();
CREATE TRIGGER invite_program_resolve AFTER UPDATE ON public.program_group_invites FOR EACH ROW EXECUTE FUNCTION app_private.workset_resolve_notification();
-- Preserve the exact caller gates; no forged Auth sessions/JWTs.
GRANT USAGE ON SCHEMA workset_deletion_gate TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA workset_deletion_gate FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION workset_deletion_gate.current_account_active(),workset_deletion_gate.current_email_verified() TO authenticated;
REVOKE ALL ON FUNCTION public.workset_edge_account_active(),public.workset_edge_email_verified(),public.workset_require_active_data_request() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.workset_edge_account_active(),public.workset_edge_email_verified() TO authenticated;
GRANT EXECUTE ON FUNCTION public.workset_require_active_data_request() TO anon,authenticated,service_role,authenticator;
ALTER ROLE authenticator SET pgrst.db_pre_request='public.workset_require_active_data_request';
-- New local tables default to Supabase broad ACLs; remove these on all test-only
-- surfaces and ensure RLS. Only the candidate exact RPC grants are installed.
DO $$ DECLARE name text;BEGIN
 FOREACH name IN ARRAY ARRAY['profiles','workset_notifications','workset_user_blocks','workset_friendships','together_invites','program_group_invites','program_groups'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',name);
 EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC,anon,authenticated,service_role',name);
 END LOOP;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app_private,workset_username_private,workset_block_private FROM PUBLIC,anon,authenticated,service_role;
