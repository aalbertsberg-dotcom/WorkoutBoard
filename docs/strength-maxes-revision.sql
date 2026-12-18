-- Staging candidate: paired strength maxima save with observed revisions.
begin;
create function public.workset_save_strength_maxes(p_one jsonb,p_one_base jsonb,p_training jsonb,p_training_base jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid:=auth.uid(); a public.one_rep_maxes; b public.training_maxes;
 old_a public.one_rep_maxes; old_b public.training_maxes; has_a boolean; has_b boolean;
begin
 a:=jsonb_populate_record(null::public.one_rep_maxes,p_one);
 b:=jsonb_populate_record(null::public.training_maxes,p_training);
 if actor is null or a.user_id is distinct from actor or b.user_id is distinct from actor
 or a.updated_at is null or a.updated_at is distinct from b.updated_at
 or b.squat is distinct from round(a.squat*0.85,2) or b.bench is distinct from round(a.bench*0.85,2)
 or b.deadlift is distinct from round(a.deadlift*0.85,2) or b.press is distinct from round(a.press*0.85,2)
 or least(a.squat,a.bench,a.deadlift,a.press)<0 then
  raise exception 'Invalid strength maxima' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('strength-maxes:'||actor::text,0));
 select * into old_a from public.one_rep_maxes where user_id=actor for update;has_a:=found;
 select * into old_b from public.training_maxes where user_id=actor for update;has_b:=found;
 if has_a and has_b and old_a is not distinct from a and old_b is not distinct from b then
  return jsonb_build_object('committed',true,'user_id',actor);
 end if;
 if (has_a and (p_one_base->>'kind' is distinct from 'update' or old_a.updated_at is distinct from (p_one_base->>'updatedAt')::timestamptz))
 or (not has_a and p_one_base->>'kind' is distinct from 'insert')
 or (has_b and (p_training_base->>'kind' is distinct from 'update' or old_b.updated_at is distinct from (p_training_base->>'updatedAt')::timestamptz))
 or (not has_b and p_training_base->>'kind' is distinct from 'insert') then
  raise exception 'Strength maxima changed; review saved edits' using errcode='40001';
 end if;
 if has_a then
  update public.one_rep_maxes set squat=a.squat,bench=a.bench,deadlift=a.deadlift,press=a.press,updated_at=a.updated_at
  where user_id=actor and updated_at=old_a.updated_at;
  if not found then raise exception '1RM update not confirmed' using errcode='40001';end if;
 else insert into public.one_rep_maxes select (a).*;end if;
 if has_b then
  update public.training_maxes set squat=b.squat,bench=b.bench,deadlift=b.deadlift,press=b.press,updated_at=b.updated_at
  where user_id=actor and updated_at=old_b.updated_at;
  if not found then raise exception 'Training max update not confirmed' using errcode='40001';end if;
 else insert into public.training_maxes select (b).*;end if;
 return jsonb_build_object('committed',true,'user_id',actor);
end
$$;
revoke all on function public.workset_save_strength_maxes(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.workset_save_strength_maxes(jsonb,jsonb,jsonb,jsonb) to authenticated;
commit;
