-- Explicit additional catalog items. The primary stays on events, and reviews
-- continue to own their links. Neither source needs to be copied or backfilled.
create table public.event_items (
  event_id text not null references public.events(id) on delete cascade,
  subject_id text not null references public.subjects(id) on delete cascade,
  primary key (event_id, subject_id)
);
create index event_items_subject_id_idx on public.event_items(subject_id);
alter table public.event_items enable row level security;
revoke all on public.event_items from public, anon, authenticated;
grant select, insert, delete on public.event_items to authenticated;
create policy event_items_read on public.event_items for select to authenticated
  using ((select private.is_kari_or_emi()));
create policy event_items_add on public.event_items for insert to authenticated
  with check ((select private.is_kari_or_emi()));
create policy event_items_remove on public.event_items for delete to authenticated
  using ((select private.is_kari_or_emi()));

-- A single transaction. save_outing retains the lock, permission checks, per-item
-- review validation, tags and retry behavior used by older clients.
create function public.save_outing_items(
  outing_id text,
  outing_fields jsonb,
  outing_tags text[],
  outing_items jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  member_id text := private.current_member_id();
  item jsonb;
  item_id text;
  item_name text;
  staged jsonb;
  item_reviews jsonb;
  fields jsonb := outing_fields;
  seen_ids text[] := '{}';
begin
  if member_id is null then
    raise insufficient_privilege using message = 'Only members can save an outing.';
  end if;
  if jsonb_typeof(outing_items) is distinct from 'array' or outing_items = '[]'::jsonb then
    raise invalid_parameter_value using message = 'Expected at least one outing item.';
  end if;

  for item in select value from jsonb_array_elements(outing_items)
  loop
    item_id := item->>'subject_id';
    staged := nullif(item->'subject', 'null'::jsonb);
    item_reviews := item->'reviews';
    if jsonb_typeof(item_reviews) is distinct from 'array'
       or (staged is not null and (item_id is null or staged->>'id' is distinct from item_id))
       or item_id = any(seen_ids) then
      raise invalid_parameter_value using message = 'Invalid or duplicate outing item.';
    end if;
    if exists (
      select from jsonb_array_elements(item_reviews) as r
      where r->>'subject_id' is distinct from item_id
    ) then
      raise invalid_parameter_value using message = 'The review must belong to its outing item.';
    end if;

    if item_id is not null then
      seen_ids := array_append(seen_ids, item_id);
      select s.name into item_name from public.subjects s where s.id = item_id;
      if not found then
        if staged is null then
          raise foreign_key_violation using message = 'The selected item is no longer available.';
        end if;
        item_name := staged->>'name';
      elsif staged is not null and item_name is distinct from staged->>'name' then
        raise unique_violation using message = 'This subject ID is already in use.';
      end if;
    else
      item_name := coalesce(fields->>'subject_name', item_reviews->0->>'subject_name');
      if fields is null and item_reviews = '[]'::jsonb then
        raise invalid_parameter_value using message = 'Choose a catalog item or include a review.';
      end if;
    end if;

    -- Only the first call creates the event. A newly staged place is then
    -- available as the parent of any dishes later in this same submission.
    if fields is not null then
      if fields->>'subject_id' is not null and fields->>'subject_id' is distinct from item_id then
        raise invalid_parameter_value using message = 'The first item must be the primary subject.';
      end if;
      fields := fields || jsonb_build_object('subject_id', item_id, 'subject_name', item_name);
    end if;
    perform public.save_outing(outing_id, fields, outing_tags, item_reviews, staged);

    if fields is not null and exists (
      select from public.events e where e.id = outing_id
        and (e.subject_id is distinct from item_id
          or (item_id is null and e.subject_name is distinct from item_name))
    ) then
      raise unique_violation using message = 'This outing already has a different primary subject.';
    end if;

    -- save_outing checks the author and event of a retried review. With several
    -- items on one event the subject must match as well.
    if exists (
      select from jsonb_array_elements(item_reviews) as input
      join public.reviews r on r.id = input->>'id'
      where r.subject_id is distinct from item_id
         or (item_id is null and r.subject_name is distinct from input->>'subject_name')
    ) then
      raise unique_violation using message = 'This review ID is already in use.';
    end if;

    if fields is null and item_id is not null then
      insert into public.event_items(event_id, subject_id)
        select e.id, item_id from public.events e
        where e.id = outing_id and e.subject_id is distinct from item_id
        on conflict do nothing;
      update public.subjects set try_status = 'tried', updated_by = member_id
        where id = item_id and try_status = 'want_to_try';
    end if;
    fields := null;
  end loop;
end;
$$;

revoke all on function public.save_outing_items(text, jsonb, text[], jsonb) from public, anon;
grant execute on function public.save_outing_items(text, jsonb, text[], jsonb) to authenticated;

-- Apply only explicit removals so a stale editor cannot erase items another
-- member added in the meantime. Review links are independent of this list.
create function public.update_outing(
  outing_id text,
  outing_fields jsonb,
  outing_tags text[],
  remove_items text[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if private.current_member_id() is null then
    raise insufficient_privilege using message = 'Only members can edit an outing.';
  end if;
  if jsonb_typeof(outing_fields) is distinct from 'object'
     or outing_fields - array['title', 'status', 'date', 'starts_at', 'place_id', 'subject_id', 'subject_name', 'notes'] <> '{}'::jsonb then
    raise invalid_parameter_value using message = 'Invalid outing fields.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('kari-emi:outing:' || outing_id, 0));
  perform public.save_card('event', outing_id, outing_fields, outing_tags, false);
  delete from public.event_items i using public.events e
    where i.event_id = outing_id and e.id = i.event_id
      and (i.subject_id = any(remove_items) or i.subject_id = e.subject_id);
end;
$$;

revoke all on function public.update_outing(text, jsonb, text[], text[]) from public, anon;
grant execute on function public.update_outing(text, jsonb, text[], text[]) to authenticated;
