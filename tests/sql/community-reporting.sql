\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function public.is_workout_admin() returns boolean language sql stable as $$select auth.uid()='00000000-0000-4000-8000-000000000003'::uuid$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid(),public.is_workout_admin() to authenticated;
create table public.profiles(id uuid primary key,community_opt_in boolean);
create table public.community_activity(id uuid primary key,user_id uuid,title text);
create table public.workset_notifications(kind text,related_id uuid,actor_user_id uuid,body text);
create table public.workset_chat_members(chat_id uuid,user_id uuid);
create table public.workset_chat_messages(id uuid primary key,chat_id uuid,sender_user_id uuid,body text);
alter table public.workset_chat_messages enable row level security;
alter table public.workset_chat_members enable row level security;
alter table public.profiles enable row level security;
alter table public.community_activity enable row level security;
\ir ../../docs/community-reporting-schema.sql
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into public.profiles values('00000000-0000-4000-8000-000000000001',true),('00000000-0000-4000-8000-000000000002',true);
insert into public.workset_chat_members values ('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000002');
insert into public.workset_chat_messages values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000002','Reported text'),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001','Own text'),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000002','Private other conversation');
insert into public.community_activity values('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000002','Public post');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$declare r uuid;begin
 r:=public.workset_report_content('message','00000000-0000-4000-8000-000000000011','harassment',auth.uid());
 if r is null or r is distinct from public.workset_report_content('message','00000000-0000-4000-8000-000000000011','harassment',auth.uid()) then raise exception 'Duplicate report';end if;
 perform public.workset_report_content('community_post','00000000-0000-4000-8000-000000000021','spam',auth.uid());
 if exists(select 1 from public.workset_content_reports) then raise exception 'Report evidence exposed to regular user';end if;
 begin perform public.workset_resolve_content_report(r,'removed',auth.uid());raise exception 'Nonadmin removed content';exception when insufficient_privilege then null;end;
 begin perform public.workset_report_content('message','00000000-0000-4000-8000-000000000013','spam',auth.uid());raise exception 'Private chat membership bypass';exception when insufficient_privilege then null;end;
 begin perform public.workset_report_content('message','00000000-0000-4000-8000-000000000012','spam',auth.uid());raise exception 'Self report accepted';exception when insufficient_privilege then null;end;
 begin perform public.workset_report_content('message','00000000-0000-4000-8000-000000000011','spam','00000000-0000-4000-8000-000000000002');raise exception 'Account switch bypass';exception when insufficient_privilege then null;end;
 begin delete from public.workset_content_reports;raise exception 'Client altered evidence';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$begin
 if exists(select 1 from public.workset_content_reports) then raise exception 'Reported user accessed evidence';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$begin
 if (select count(*) from public.workset_content_reports)<>2 then raise exception 'Admin queue mismatch';end if;
 if not exists(select 1 from public.workset_content_reports where evidence='Reported text') then raise exception 'Missing evidence';end if;
 if exists(select 1 from public.workset_content_reports where evidence='Private other conversation') then raise exception 'Unauthorized evidence stored';end if;
end$$;
do $$declare r uuid;begin
 select id into r from public.workset_content_reports where content_kind='message';
 if public.workset_resolve_content_report(r,'removed',auth.uid())<>'removed' then raise exception 'Resolution failed';end if;
 if public.workset_resolve_content_report(r,'removed',auth.uid())<>'removed' then raise exception 'Resolution retry failed';end if;
 begin perform public.workset_resolve_content_report(r,'dismissed',auth.uid());raise exception 'Resolution overwritten';exception when invalid_parameter_value then null;end;
 select id into r from public.workset_content_reports where content_kind='community_post';
 perform public.workset_resolve_content_report(r,'dismissed',auth.uid());
end$$;
reset role;
do $$begin
 if (select count(*) from public.workset_chat_messages)<>2 then raise exception 'Unrelated message removed';end if;
 if (select count(*) from public.community_activity)<>1 then raise exception 'Dismissed post removed';end if;
 if (select count(*) from public.workset_content_reports where resolved_at is not null and resolved_by='00000000-0000-4000-8000-000000000003')<>2 then raise exception 'Missing resolution audit';end if;
end$$;
update public.profiles set community_opt_in=false where id='00000000-0000-4000-8000-000000000002';
insert into public.community_activity values('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000002','Hidden post');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 begin perform public.workset_report_content('community_post','00000000-0000-4000-8000-000000000022','other',auth.uid());raise exception 'Hidden post reported';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.workset_report_content(text,uuid,text,uuid)','execute') or has_table_privilege('anon','public.workset_content_reports','select') then raise exception 'Anonymous access';end if;
end$$;

\ir ../../docs/community-moderation-enforcement.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$declare r uuid;begin
 select id into r from public.workset_content_reports where status='removed';
 if public.workset_restrict_reported_member(r,7,auth.uid())<=now() then raise exception 'Restriction not applied';end if;
 begin perform public.workset_restrict_reported_member(r,7,'00000000-0000-4000-8000-000000000001');raise exception 'Wrong operator accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$begin
 begin perform public.workset_restrict_reported_member(gen_random_uuid(),7,auth.uid());raise exception 'Nonadmin restriction accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 begin insert into public.workset_chat_messages values(gen_random_uuid(),gen_random_uuid(),'00000000-0000-4000-8000-000000000002','Normal message');raise exception 'Restricted sender bypassed guard';exception when insufficient_privilege then null;end;
 begin insert into public.community_activity values(gen_random_uuid(),'00000000-0000-4000-8000-000000000001','I WILL   KILL YOU');raise exception 'Filter bypassed';exception when invalid_parameter_value then null;end;
 insert into public.community_activity values(gen_random_uuid(),'00000000-0000-4000-8000-000000000001','Completed a workout');
end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$declare r uuid;begin
 select id into r from public.workset_content_reports where status='removed';
 perform public.workset_restrict_reported_member(r,0,auth.uid());
end$$;
reset role;
insert into public.workset_chat_messages values(gen_random_uuid(),gen_random_uuid(),'00000000-0000-4000-8000-000000000002','Normal message after review');

-- Expanded social text surface coverage, with ordinary workout text retained.
alter table public.community_activity add column display_name text, add column summary jsonb;
alter table public.profiles add column community_display_name text;
create table public.program_groups(id uuid primary key,name text,program_name text,owner_user_id uuid);
create table public.program_group_posts(id uuid primary key,title text);
create table public.workset_chats(id uuid primary key,title text,created_by uuid);
\ir ../../supabase/staging/community-content-filter-hardening.sql
do $test$
declare a uuid:='00000000-0000-4000-8000-000000000001'; p uuid:=gen_random_uuid(); g uuid:=gen_random_uuid();
begin
 insert into public.community_activity(id,user_id,title,display_name,summary) values(p,a,'Killed that workout','Skill Yourself Training','{"program":"Skill yourself through practice","sets":5}');
 insert into public.program_groups values(g,'Powerlifting crew','Strength training',a);
 insert into public.workset_chat_messages values(gen_random_uuid(),gen_random_uuid(),a,'You killed those squats!');
 begin insert into public.workset_chat_messages values(gen_random_uuid(),gen_random_uuid(),a,'I WILL,   KILL YOU!');raise exception 'Punctuation filter failed';exception when invalid_parameter_value then null;end;
 begin update public.community_activity set title='I WILL—KILL YOU' where id=p;raise exception 'Title filter failed';exception when invalid_parameter_value then null;end;
 begin update public.community_activity set display_name='I WILL KILL YOU' where id=p;raise exception 'Display name filter failed';exception when invalid_parameter_value then null;end;
 begin update public.community_activity set summary='{"nested":{"text":"I will kill you"}}' where id=p;raise exception 'Nested summary filter failed';exception when invalid_parameter_value then null;end;
 begin update public.program_groups set name='I will kill you' where id=g;raise exception 'Group label filter failed';exception when invalid_parameter_value then null;end;
 begin insert into public.program_group_posts values(gen_random_uuid(),'I will kill you');raise exception 'Group post filter failed';exception when invalid_parameter_value then null;end;
 begin insert into public.workset_chats values(gen_random_uuid(),'I will kill you',a);raise exception 'Chat title filter failed';exception when invalid_parameter_value then null;end;
 begin update public.profiles set community_display_name='I will kill you' where id=a;raise exception 'Community profile label filter failed';exception when invalid_parameter_value then null;end;
 update public.program_groups set owner_user_id='00000000-0000-4000-8000-000000000002' where id=g;
 if not exists(select 1 from public.community_activity where id=p and title='Killed that workout' and summary->>'program'='Skill yourself through practice') then raise exception 'Normal fitness content altered';end if;
 if has_function_privilege('authenticated','workset_moderation_private.assert_shareable_text(text)','execute') then raise exception 'Private filter executable';end if;
end $test$;
