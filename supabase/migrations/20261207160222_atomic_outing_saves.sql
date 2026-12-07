-- A memory keeps its subject even when neither person reviews it.
alter table public.events
  add column subject_id text references public.subjects(id) on delete set null,
  add column subject_name text;

create index events_subject_id_idx on public.events(subject_id) where subject_id is not null;

-- Save one outing and its reviews together. IDs are generated once per submission
-- so a retry after a lost response can recognize writes that already committed.
create or replace function public.save_outing(
  outing_id text,
  outing_fields jsonb,
  outing_tags text[],
  outing_reviews jsonb,
  outing_subject jsonb default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  member_id text := private.current_member_id();
  saved_outing public.events%rowtype;
  saved_review public.reviews%rowtype;
  subject_creator text;
  new_subject_id text;
  created_outing boolean;
  review_input record;
  review_ids text[] := '{}';
  review_authors text[] := '{}';
begin
  if member_id is null then
    raise insufficient_privilege using message = 'Only members can save an outing.';
  end if;

  if nullif(btrim(outing_id), '') is null
     or jsonb_typeof(outing_reviews) is distinct from 'array' then
    raise invalid_parameter_value using message = 'Invalid outing or reviews.';
  end if;
  if jsonb_array_length(outing_reviews) > 2 then
    raise invalid_parameter_value using message = 'An outing save can include up to two reviews.';
  end if;
  if outing_fields is not null and (
    jsonb_typeof(outing_fields) <> 'object'
    or outing_fields->>'status' is distinct from 'done'
    or outing_fields - array['title', 'status', 'date', 'starts_at', 'place_id', 'subject_id', 'subject_name', 'notes'] <> '{}'::jsonb
  ) then
    raise invalid_parameter_value using message = 'Invalid completed outing fields.';
  end if;

  -- The transaction lock also serializes identical submissions before an event row exists.
  perform pg_advisory_xact_lock(hashtextextended('kari-emi:outing:' || outing_id, 0));
  select * into saved_outing from public.events where id = outing_id for no key update;
  created_outing := not found;

  if outing_fields is null then
    if created_outing or saved_outing.status <> 'done' then
      raise no_data_found using message = 'This completed outing is no longer available.';
    end if;
  elsif not created_outing and (saved_outing.created_by <> member_id or saved_outing.status <> 'done') then
    raise unique_violation using message = 'This outing ID is already in use.';
  end if;

  if outing_subject is not null then
    new_subject_id := outing_subject->>'id';
    if jsonb_typeof(outing_subject) <> 'object'
       or nullif(btrim(new_subject_id), '') is null
       or outing_subject - array['id', 'name', 'kind', 'parent_place_id', 'tmdb_id', 'tmdb_media_type', 'release_year', 'poster_path'] <> '{}'::jsonb then
      raise invalid_parameter_value using message = 'Invalid new outing subject.';
    end if;
    select created_by into subject_creator from public.subjects where id = new_subject_id;
    if not found then
      perform public.save_card('subject', new_subject_id, outing_subject - 'id', null, true);
    elsif subject_creator <> member_id then
      raise unique_violation using message = 'This subject ID is already in use.';
    end if;
  end if;

  if created_outing then
    perform public.save_card('event', outing_id, outing_fields, outing_tags, true);
  end if;

  for review_input in
    select * from jsonb_to_recordset(outing_reviews) as review(
      id text, author_id text, subject_id text, subject_name text,
      rating numeric, text text, date date, tag_ids text[]
    )
  loop
    if nullif(btrim(review_input.id), '') is null or review_input.author_id is null
       or review_input.id = any(review_ids) or review_input.author_id = any(review_authors) then
      raise invalid_parameter_value using message = 'Reviews must have distinct IDs and authors.';
    end if;
    review_ids := array_append(review_ids, review_input.id);
    review_authors := array_append(review_authors, review_input.author_id);

    select * into saved_review from public.reviews where id = review_input.id;
    if found then
      if saved_review.event_id is distinct from outing_id
         or saved_review.author_id <> review_input.author_id
         or saved_review.created_by <> member_id then
        raise unique_violation using message = 'This review ID is already in use.';
      end if;
    else
      perform public.save_card(
        'review', review_input.id,
        jsonb_build_object(
          'event_id', outing_id,
          'author_id', review_input.author_id,
          'subject_id', review_input.subject_id,
          'subject_name', review_input.subject_name,
          'rating', review_input.rating,
          'text', review_input.text,
          'date', review_input.date
        ),
        review_input.tag_ids, true
      );
    end if;
  end loop;

  if created_outing then
    update public.subjects
      set try_status = 'tried', updated_by = member_id
      where id = outing_fields->>'subject_id' and try_status = 'want_to_try';
  end if;
end;
$$;

revoke all on function public.save_outing(text, jsonb, text[], jsonb, jsonb) from public, anon;
grant execute on function public.save_outing(text, jsonb, text[], jsonb, jsonb) to authenticated;
