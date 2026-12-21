-- Review candidate only. Apply to isolated databases before production approval.
-- SELECT RLS also checks proposed rows during INSERT ... ON CONFLICT.
-- The old STABLE helper looks up the post by ID before it exists in its snapshot.
-- Owners already have own-post visibility. Evaluate that branch on the row
-- itself; preserve the old helper for other authors and all other restrictive
-- active-session, verified-email and blocking policies, INSERT consent policy,
-- moderation trigger, and existing grants.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
alter policy workset_community_opt_in_visibility on public.community_activity
using (user_id=auth.uid() or workset_moderation_private.community_post_visible(id));
commit;
