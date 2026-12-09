-- Atomic server-side merge of duplicate catalog subjects.
-- Repoints reviews, preferences, events, child menu items, tags, and locations
-- from p_drop_id into p_keep_id, then deletes p_drop_id.

create or replace function public.merge_duplicate_subjects(
  p_keep_id text,
  p_drop_id text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_member_id text := private.current_member_id();
  v_keep public.subjects%rowtype;
  v_drop public.subjects%rowtype;
  v_next_sort integer;
begin
  if v_member_id is null then
    raise insufficient_privilege using message = 'Only members can merge catalog items.';
  end if;

  if nullif(pg_catalog.btrim(p_keep_id), '') is null
     or nullif(pg_catalog.btrim(p_drop_id), '') is null
     or p_keep_id = p_drop_id then
    raise invalid_parameter_value using message = 'Two distinct catalog items are required to merge.';
  end if;

  select * into v_keep from public.subjects where id = p_keep_id for update;
  if not found then
    raise no_data_found using message = 'Target catalog item was not found.';
  end if;

  select * into v_drop from public.subjects where id = p_drop_id for update;
  if not found then
    raise no_data_found using message = 'Duplicate catalog item was not found.';
  end if;

  -- Fill missing metadata on the kept subject from the dropped subject.
  update public.subjects
     set parent_place_id = coalesce(
           v_keep.parent_place_id,
           case when v_drop.parent_place_id <> p_keep_id then v_drop.parent_place_id else null end
         ),
         location = coalesce(nullif(pg_catalog.btrim(v_keep.location), ''), v_drop.location),
         notes = coalesce(nullif(pg_catalog.btrim(v_keep.notes), ''), v_drop.notes),
         tmdb_id = coalesce(v_keep.tmdb_id, v_drop.tmdb_id),
         tmdb_media_type = coalesce(v_keep.tmdb_media_type, v_drop.tmdb_media_type),
         release_year = coalesce(v_keep.release_year, v_drop.release_year),
         poster_path = coalesce(v_keep.poster_path, v_drop.poster_path),
         updated_by = v_member_id
   where id = p_keep_id;

  -- Repoint linked records to p_keep_id.
  update public.reviews
     set subject_id = p_keep_id,
         subject_name = v_keep.name,
         updated_by = v_member_id
   where subject_id = p_drop_id;

  update public.preferences
     set subject_id = p_keep_id,
         subject_name = v_keep.name,
         updated_by = v_member_id
   where subject_id = p_drop_id;

  update public.events
     set place_id = p_keep_id,
         updated_by = v_member_id
   where place_id = p_drop_id;

  update public.events
     set subject_id = p_keep_id,
         subject_name = v_keep.name,
         updated_by = v_member_id
   where subject_id = p_drop_id;

  update public.subjects
     set parent_place_id = p_keep_id,
         updated_by = v_member_id
   where parent_place_id = p_drop_id
     and id <> p_keep_id;

  -- Copy missing tags from p_drop_id to p_keep_id.
  insert into public.entity_tags (entity_type, entity_id, tag_id)
  select 'subject', p_keep_id, et.tag_id
    from public.entity_tags as et
   where et.entity_type = 'subject'
     and et.entity_id = p_drop_id
  on conflict (entity_type, entity_id, tag_id) do nothing;

  -- Copy non-duplicate place locations from p_drop_id to p_keep_id.
  select coalesce(max(sort_order), -1) + 1
    into v_next_sort
    from public.place_locations
   where subject_id = p_keep_id;

  insert into public.place_locations (id, subject_id, label, address, sort_order)
  select
    'loc-m-' || pg_catalog.md5(p_keep_id || '-' || pl.id || '-' || pg_catalog.clock_timestamp()::text),
    p_keep_id,
    pl.label,
    pl.address,
    v_next_sort + (row_number() over (order by pl.sort_order asc) - 1)::integer
  from public.place_locations as pl
  where pl.subject_id = p_drop_id
    and not exists (
      select 1
        from public.place_locations as existing
       where existing.subject_id = p_keep_id
         and lower(pg_catalog.btrim(existing.address)) = lower(pg_catalog.btrim(pl.address))
    );

  delete from public.subjects where id = p_drop_id;
end;
$$;

revoke all on function public.merge_duplicate_subjects(text, text) from public, anon;
grant execute on function public.merge_duplicate_subjects(text, text) to authenticated;
