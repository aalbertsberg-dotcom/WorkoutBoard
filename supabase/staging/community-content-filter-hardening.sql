-- Content filtering: keep a narrow high-risk phrase list; match word boundaries
-- and normalize case, punctuation and whitespace. Do not inspect private workout data.
begin;
create function workset_moderation_private.assert_shareable_text(p_text text)
returns void language plpgsql security definer set search_path='' as $$
declare normalized text;
begin
 normalized:=' '||btrim(regexp_replace(lower(normalize(coalesce(p_text,''),NFKC)),'[^[:alnum:]]+',' ','g'))||' ';
 if exists(select 1 from workset_moderation_private.text_rules r where strpos(normalized,' '||r.phrase||' ')>0) then
  raise exception 'This content cannot be shared. Please revise it.' using errcode='22023';
 end if;
end $$;
revoke all on function workset_moderation_private.assert_shareable_text(text) from public,anon,authenticated;
create or replace function workset_moderation_private.guard_social_content()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid; field text; value jsonb; incoming jsonb:=to_jsonb(new); previous jsonb;
begin
 if tg_op='UPDATE' then previous:=to_jsonb(old); end if;
 if tg_table_name='workset_chat_messages' then
  actor:=new.sender_user_id;
  if tg_op='UPDATE' and new.body is not distinct from old.body then return new;end if;
  perform workset_moderation_private.assert_shareable_text(new.body);
 elsif tg_table_name='community_activity' then
  actor:=new.user_id;
  if tg_op='UPDATE' and (incoming->'title',incoming->'display_name',incoming->'summary') is not distinct from (previous->'title',previous->'display_name',previous->'summary') then return new;end if;
  foreach field in array array['title','display_name'] loop
   if tg_op='INSERT' or incoming->field is distinct from previous->field then
    perform workset_moderation_private.assert_shareable_text(incoming->>field);
   end if;
  end loop;
  if tg_op='INSERT' or incoming->'summary' is distinct from previous->'summary' then
   -- Scan string values individually, never JSON keys or numbers.
   for value in select jsonb_path_query(incoming->'summary','$.** ? (@.type() == "string")') loop
    perform workset_moderation_private.assert_shareable_text(value #>> '{}');
   end loop;
  end if;
 else
  raise exception 'Unexpected social filter surface' using errcode='22023';
 end if;
 if exists(select 1 from workset_moderation_private.social_restrictions where user_id=actor and expires_at>now()) then
  raise exception 'Social posting is temporarily restricted. Contact WorkSet support.' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function workset_moderation_private.guard_social_content() from public,anon,authenticated;
drop trigger workset_moderation_post_guard on public.community_activity;
create trigger workset_moderation_post_guard before insert or update of title,display_name,summary on public.community_activity
 for each row execute function workset_moderation_private.guard_social_content();
-- Public-facing names/titles are checked only when created or changed. Ownership
-- transfers and other non-content updates remain unaffected.
create function workset_moderation_private.guard_social_labels()
returns trigger language plpgsql security definer set search_path='' as $$
declare field text; incoming jsonb:=to_jsonb(new); previous jsonb;
begin
 if tg_op='UPDATE' then previous:=to_jsonb(old);end if;
 foreach field in array tg_argv loop
  if tg_op='INSERT' or incoming->field is distinct from previous->field then
   perform workset_moderation_private.assert_shareable_text(incoming->>field);
  end if;
 end loop;
 return new;
end $$;
revoke all on function workset_moderation_private.guard_social_labels() from public,anon,authenticated;
create trigger workset_moderation_group_labels before insert or update of name,program_name on public.program_groups
 for each row execute function workset_moderation_private.guard_social_labels('name','program_name');
create trigger workset_moderation_group_post_labels before insert or update of title on public.program_group_posts
 for each row execute function workset_moderation_private.guard_social_labels('title');
create trigger workset_moderation_chat_labels before insert or update of title on public.workset_chats
 for each row execute function workset_moderation_private.guard_social_labels('title');
create trigger workset_moderation_community_name before insert or update of community_display_name on public.profiles
 for each row execute function workset_moderation_private.guard_social_labels('community_display_name');
commit;
