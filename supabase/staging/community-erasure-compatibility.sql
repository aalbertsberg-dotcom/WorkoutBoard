-- Preserve the canonical leased account-erasure path while enforcing blocks.
-- Retired direct chats retain surviving history, but cannot accept new contact.
begin;
create or replace function workset_block_private.guard_direct_chat()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid;b uuid; departing boolean:=false;
begin
 if new.kind<>'direct' then return new; end if;
 if tg_op='UPDATE' and old.kind='direct' and old.id=new.id then
  if old.direct_pair='deleted:'||old.id::text then
   raise exception 'Conversation retired' using errcode='42501';
  end if;
  if current_setting('role',true)='service_role'
    and old.direct_pair ~ '^[0-9a-fA-F-]{36}:[0-9a-fA-F-]{36}$'
    and (to_jsonb(new)-array['created_by','direct_pair','updated_at'])=(to_jsonb(old)-array['created_by','direct_pair','updated_at']) then
   a:=split_part(old.direct_pair,':',1)::uuid;b:=split_part(old.direct_pair,':',2)::uuid;
   -- The canonical worker already checks its account and lease. The trigger
   -- additionally requires a live purging participant and exact preservation.
   select exists(select 1 from workset_deletion_private.requests r
    where r.account_id in (a,b) and r.status='purging' and r.lease_token is not null
    and r.lease_until>clock_timestamp()) into departing;
   if departing and new.direct_pair='deleted:'||old.id::text and new.created_by=old.created_by then
    return new;
   end if;
   if new.direct_pair=old.direct_pair and new.created_by<>old.created_by
     and exists(select 1 from workset_deletion_private.requests r where r.account_id=old.created_by
       and r.status='purging' and r.lease_token is not null and r.lease_until>clock_timestamp())
     and exists(select 1 from public.workset_chat_members m where m.chat_id=old.id and m.user_id=new.created_by)
     and new.created_by in (a,b) then
    return new;
   end if;
  end if;
 end if;
 if new.direct_pair is null or new.direct_pair !~ '^[0-9a-fA-F-]{36}:[0-9a-fA-F-]{36}$' then
  raise exception 'Invalid direct conversation' using errcode='42501';
 end if;
 a:=split_part(new.direct_pair,':',1)::uuid;b:=split_part(new.direct_pair,':',2)::uuid;
 perform workset_block_private.lock_pair(a,b);
 if workset_block_private.pair_blocked(a,b) then raise exception 'Member unavailable' using errcode='42501';end if;
 return new;
end $$;
revoke all on function workset_block_private.guard_direct_chat() from public,anon,authenticated;
create function workset_block_private.guard_retired_chat_contact()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.workset_chats c where c.id=new.chat_id
  and c.kind='direct' and c.direct_pair='deleted:'||c.id::text) then
  raise exception 'Conversation retired' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function workset_block_private.guard_retired_chat_contact() from public,anon,authenticated;
create trigger workset_retired_message_guard before insert on public.workset_chat_messages
 for each row execute function workset_block_private.guard_retired_chat_contact();
create trigger workset_retired_member_guard before insert on public.workset_chat_members
 for each row execute function workset_block_private.guard_retired_chat_contact();
commit;
