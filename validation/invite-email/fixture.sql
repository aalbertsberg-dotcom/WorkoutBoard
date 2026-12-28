-- Synthetic only, based on audited catalog shapes. No production rows.
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA workset_username_private; CREATE SCHEMA workset_block_private;
CREATE SCHEMA workset_deletion_private; CREATE SCHEMA workset_moderation_private;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE workset_deletion_private.requests(account_id uuid PRIMARY KEY,status text);
CREATE TABLE workset_moderation_private.social_restrictions(user_id uuid,expires_at timestamptz);
CREATE TABLE public.workset_user_blocks(blocker_user_id uuid,blocked_user_id uuid);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,workset_email_invites boolean NOT NULL DEFAULT true);
CREATE TABLE public.workset_notifications(id uuid PRIMARY KEY,recipient_user_id uuid NOT NULL,actor_user_id uuid,kind text NOT NULL,title text NOT NULL,body text NOT NULL,related_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),resolved_at timestamptz,email_claimed_at timestamptz,email_sent_at timestamptz,read_at timestamptz,UNIQUE(recipient_user_id,kind,related_id));
CREATE TABLE public.workset_friendships(id uuid PRIMARY KEY,requester_user_id uuid,addressee_user_id uuid,status text);
CREATE TABLE public.together_invites(id uuid PRIMARY KEY,sender_user_id uuid,recipient_user_id uuid,status text);
CREATE TABLE public.program_group_invites(id uuid PRIMARY KEY,inviter_user_id uuid,recipient_user_id uuid,status text);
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
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('e2000000-0000-4000-8000-000000000001','sender@example.invalid',now()),
 ('e2000000-0000-4000-8000-000000000002','receiver@example.invalid',now()),
 ('e2000000-0000-4000-8000-000000000003','peer@example.invalid',now());
INSERT INTO public.profiles(id) SELECT id FROM auth.users;
INSERT INTO public.workset_friendships VALUES ('e2000000-0000-4000-8000-000000000011','e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002','pending');
INSERT INTO public.together_invites VALUES ('e2000000-0000-4000-8000-000000000012','e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002','pending');
INSERT INTO public.program_group_invites VALUES ('e2000000-0000-4000-8000-000000000013','e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002','pending');
INSERT INTO public.workset_notifications(id,recipient_user_id,actor_user_id,kind,title,body,related_id)
 SELECT ('e2000000-0000-4000-8000-00000000002'||i)::uuid,'e2000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001',k,'Synthetic invitation','Synthetic body',('e2000000-0000-4000-8000-00000000001'||i)::uuid
 FROM (VALUES(1,'friend_request'),(2,'live_invite'),(3,'program_invite')) v(i,k);
