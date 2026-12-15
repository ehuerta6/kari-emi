-- A nullable, generated key makes PostgreSQL enforce the place subtype
-- even across concurrent writes and changes to the referenced subject's kind.
alter table public.subjects
  add column place_key text generated always as (case when kind = 'place' then id end) stored unique,
  add constraint subjects_parent_kind_check check (parent_place_id is null or kind = 'menu_item');

alter table public.subjects
  drop constraint subjects_parent_place_id_fkey,
  add constraint subjects_parent_place_id_fkey foreign key (parent_place_id)
    references public.subjects(place_key) on delete set null;
alter table public.events
  drop constraint events_place_id_fkey,
  add constraint events_place_id_fkey foreign key (place_id)
    references public.subjects(place_key) on delete set null;
alter table public.place_locations
  drop constraint place_locations_subject_id_fkey,
  add constraint place_locations_subject_id_fkey foreign key (subject_id)
    references public.subjects(place_key) on delete cascade;

create index if not exists subjects_parent_place_id_idx
  on public.subjects (parent_place_id) where parent_place_id is not null;

-- Only direct links are facts. Never infer an item's vendor from an outing.
create view public.outing_subjects with (security_invoker = true) as
  select id as event_id, subject_id from public.events where subject_id is not null
  union
  select id, place_id from public.events where place_id is not null
  union
  select event_id, subject_id from public.reviews where event_id is not null and subject_id is not null
  union
  select event_id, subject_id from public.event_items;

revoke all on public.outing_subjects from public, anon, authenticated;
grant select on public.outing_subjects to authenticated;

-- Production still has the original path constraint; a fresh install has
-- the later one. Check the owner prefix at reservation, not after a merge.
alter table public.entity_photos
  drop constraint if exists entity_photos_check,
  drop constraint if exists entity_photos_storage_path_check,
  add constraint entity_photos_storage_path_check check (
    length(trim(storage_path)) > 0 and position('..' in storage_path) = 0
    and starts_with(storage_path, entity_type || '/')
  );

create or replace function public.protect_entity_photo_immutable_cols()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not starts_with(new.storage_path, new.entity_type || '/' || new.entity_id || '/') then
      raise check_violation using message = 'Photo path must match its original owner.';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.entity_type is distinct from old.entity_type
     or new.storage_path is distinct from old.storage_path
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Only the linked entity, caption and sort order may be updated on entity_photos';
  end if;

  if new.entity_id is distinct from old.entity_id then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(new.entity_type || ':' || new.entity_id));
    if (select count(*) from public.entity_photos
         where entity_type = new.entity_type and entity_id = new.entity_id) >= 3 then
      raise exception 'Maximum of 3 photos allowed per card';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists entity_photos_immutable_cols on public.entity_photos;
create trigger entity_photos_immutable_cols
  before insert or update on public.entity_photos
  for each row execute function public.protect_entity_photo_immutable_cols();

-- Retain the coordinate-aware merge and include event_items before deletion.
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
  v_keep_photo_count integer;
  v_drop_photo_count integer;
  v_next_photo_sort integer;
begin
  if v_member_id is null then
    raise insufficient_privilege using message = 'Only members can merge catalog items.';
  end if;

  if nullif(pg_catalog.btrim(p_keep_id), '') is null
     or nullif(pg_catalog.btrim(p_drop_id), '') is null
     or p_keep_id = p_drop_id then
    raise invalid_parameter_value using message = 'Two distinct catalog items are required to merge.';
  end if;

  -- Match the attachment insert trigger's locks before taking subject row locks.
  -- Sorting the keys keeps concurrent reverse-direction merges from deadlocking.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('subject:' || least(p_keep_id, p_drop_id))
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('subject:' || greatest(p_keep_id, p_drop_id))
  );

  select * into v_keep from public.subjects where id = p_keep_id for update;
  if not found then
    raise no_data_found using message = 'Target catalog item was not found.';
  end if;

  select * into v_drop from public.subjects where id = p_drop_id for update;
  if not found then
    raise no_data_found using message = 'Duplicate catalog item was not found.';
  end if;

  if v_keep.kind <> v_drop.kind then
    raise invalid_parameter_value using message = 'Subjects of different types cannot be merged.';
  end if;

  if pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(v_keep.name), '[[:space:]]+', ' ', 'g'))
     <> pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(v_drop.name), '[[:space:]]+', ' ', 'g')) then
    raise invalid_parameter_value using message = 'Only subjects with the same name can be merged.';
  end if;

  if v_keep.kind = 'menu_item'
     and v_keep.parent_place_id is not null
     and v_drop.parent_place_id is not null
     and v_keep.parent_place_id <> v_drop.parent_place_id then
    raise invalid_parameter_value using message = 'Menu items from different places cannot be merged.';
  end if;

  select count(*) filter (where entity_id = p_keep_id),
         count(*) filter (where entity_id = p_drop_id),
         coalesce(max(sort_order) filter (where entity_id = p_keep_id), -1) + 1
    into v_keep_photo_count, v_drop_photo_count, v_next_photo_sort
    from public.entity_photos
   where entity_type = 'subject'
     and entity_id in (p_keep_id, p_drop_id);

  if v_keep_photo_count + v_drop_photo_count > 3 then
    raise exception using
      errcode = 'P0001',
      message = 'Cannot merge more than 3 photos onto one subject; remove a photo first.';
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

  -- A former extra becomes redundant when it replaces the primary item.
  with reassigned as (
    update public.events
       set subject_id = p_keep_id,
           subject_name = v_keep.name,
           updated_by = v_member_id
     where subject_id = p_drop_id
     returning id
  )
  delete from public.event_items i using reassigned r
   where i.event_id = r.id and i.subject_id = p_keep_id;

  update public.subjects
     set parent_place_id = p_keep_id,
         updated_by = v_member_id
   where parent_place_id = p_drop_id
     and id <> p_keep_id;

  -- Reassign attachment rows while retaining their immutable Storage object paths.
  update public.entity_photos
     set entity_id = p_keep_id,
         sort_order = sort_order + v_next_photo_sort
   where entity_type = 'subject'
     and entity_id = p_drop_id;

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

  insert into public.place_locations (
    id, subject_id, label, address, sort_order,
    lat, lng, geocode_source, geocoded_address, geocoded_at
  )
  select
    'loc-m-' || pg_catalog.md5(p_keep_id || '-' || pl.id || '-' || pg_catalog.clock_timestamp()::text),
    p_keep_id,
    pl.label,
    pl.address,
    v_next_sort + (row_number() over (order by pl.sort_order asc) - 1)::integer,
    pl.lat,
    pl.lng,
    pl.geocode_source,
    pl.geocoded_address,
    pl.geocoded_at
  from public.place_locations as pl
  where pl.subject_id = p_drop_id
    and not exists (
      select 1
        from public.place_locations as existing
       where existing.subject_id = p_keep_id
         and lower(pg_catalog.btrim(existing.address)) = lower(pg_catalog.btrim(pl.address))
    );

  -- Preserve unreviewed items, including outings that already link both copies.
  insert into public.event_items (event_id, subject_id)
    select i.event_id, p_keep_id
    from public.event_items i join public.events e on e.id = i.event_id
    where i.subject_id = p_drop_id and e.subject_id is distinct from p_keep_id
    on conflict (event_id, subject_id) do nothing;

  -- The source event_items rows cascade with their subject.
  delete from public.subjects where id = p_drop_id;
end;
$$;

revoke all on function public.merge_duplicate_subjects(text, text) from public, anon;
grant execute on function public.merge_duplicate_subjects(text, text) to authenticated;
