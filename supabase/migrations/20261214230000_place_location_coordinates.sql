-- Coordinates for place locations (Places map view).
-- Coordinates are optional: a location without them simply has no map pin.

alter table public.place_locations
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists geocode_source text,
  add column if not exists geocoded_address text,
  add column if not exists geocoded_at timestamptz;

alter table public.place_locations drop constraint if exists place_locations_lat_range;
alter table public.place_locations add constraint place_locations_lat_range
  check (lat is null or (lat between -90 and 90));

alter table public.place_locations drop constraint if exists place_locations_lng_range;
alter table public.place_locations add constraint place_locations_lng_range
  check (lng is null or (lng between -180 and 180));

alter table public.place_locations drop constraint if exists place_locations_coordinates_pair;
alter table public.place_locations add constraint place_locations_coordinates_pair
  check ((lat is null) = (lng is null));

alter table public.place_locations drop constraint if exists place_locations_geocode_source_check;
alter table public.place_locations add constraint place_locations_geocode_source_check
  check (geocode_source is null or geocode_source in ('nominatim', 'google', 'link', 'manual'));

-- Replace the branch-sync RPC so that saving a place no longer wipes coordinates.
-- Rules per incoming row:
--   * lat/lng in the payload -> use them (with source/geocoded_address from the payload).
--   * no lat/lng, same id and same address as before -> keep the previous coordinates.
--   * otherwise (new row or changed address) -> no coordinates.
create or replace function public.sync_place_locations(
  p_subject_id text,
  p_locations jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_member_id text := private.current_member_id();
  v_first_address text;
  v_previous jsonb;
begin
  if v_member_id is null then
    raise exception 'Not authorized.';
  end if;

  if p_locations is null or pg_catalog.jsonb_typeof(p_locations) <> 'array' then
    raise exception 'Locations payload must be a JSON array.';
  end if;

  select coalesce(
           pg_catalog.jsonb_object_agg(
             pl.id,
             pg_catalog.jsonb_build_object(
               'address', pl.address,
               'lat', pl.lat,
               'lng', pl.lng,
               'geocode_source', pl.geocode_source,
               'geocoded_address', pl.geocoded_address,
               'geocoded_at', pl.geocoded_at
             )
           ),
           '{}'::jsonb
         )
    into v_previous
    from public.place_locations as pl
   where pl.subject_id = p_subject_id;

  delete from public.place_locations
  where subject_id = p_subject_id;

  insert into public.place_locations (
    id, subject_id, label, address, sort_order,
    lat, lng, geocode_source, geocoded_address, geocoded_at
  )
  select
    rows.id,
    p_subject_id,
    rows.label,
    rows.address,
    rows.sort_order,
    case when rows.has_new then rows.new_lat when rows.keep_old then (rows.old->>'lat')::double precision end,
    case when rows.has_new then rows.new_lng when rows.keep_old then (rows.old->>'lng')::double precision end,
    case when rows.has_new then rows.new_source when rows.keep_old then rows.old->>'geocode_source' end,
    case when rows.has_new then coalesce(rows.new_geocoded_address, rows.address)
         when rows.keep_old then rows.old->>'geocoded_address' end,
    case when rows.has_new then pg_catalog.now()
         when rows.keep_old then (rows.old->>'geocoded_at')::timestamptz end
  from (
    select
      parsed.*,
      (parsed.new_lat is not null and parsed.new_lng is not null) as has_new,
      (
        parsed.old is not null
        and parsed.old->>'lat' is not null
        and parsed.old->>'address' = parsed.address
      ) as keep_old
    from (
      select
        coalesce(
          nullif(pg_catalog.btrim(item->>'id'), ''),
          'loc-' || pg_catalog.md5(p_subject_id || '-' || ord::text || '-' || pg_catalog.clock_timestamp()::text)
        ) as id,
        nullif(pg_catalog.btrim(item->>'label'), '') as label,
        pg_catalog.btrim(item->>'address') as address,
        (ord - 1)::integer as sort_order,
        case when pg_catalog.jsonb_typeof(item->'lat') = 'number' then (item->>'lat')::double precision end as new_lat,
        case when pg_catalog.jsonb_typeof(item->'lng') = 'number' then (item->>'lng')::double precision end as new_lng,
        nullif(pg_catalog.btrim(item->>'geocode_source'), '') as new_source,
        nullif(pg_catalog.btrim(item->>'geocoded_address'), '') as new_geocoded_address,
        v_previous -> pg_catalog.btrim(item->>'id') as old
      from pg_catalog.jsonb_array_elements(p_locations) with ordinality as elem(item, ord)
      where nullif(pg_catalog.btrim(item->>'address'), '') is not null
    ) as parsed
  ) as rows;

  select address
    into v_first_address
    from public.place_locations
   where subject_id = p_subject_id
   order by sort_order asc
   limit 1;

  update public.subjects
     set location = v_first_address,
         updated_by = v_member_id
   where id = p_subject_id;
end;
$$;

revoke all on function public.sync_place_locations(text, jsonb) from public, anon;
grant execute on function public.sync_place_locations(text, jsonb) to authenticated;

-- Set coordinates for one existing location without touching anything else
-- (used after saving, by "Find them on the map", and later by "Adjust pin").
-- A pin is only stored if the location still has the address it was looked up for,
-- so a lookup that finishes after someone edited the address can't pin the old spot.
-- Returns true when the pin was written.
create or replace function public.set_place_location_coordinates(
  p_location_id text,
  p_lat double precision,
  p_lng double precision,
  p_source text,
  p_geocoded_address text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_member_id text := private.current_member_id();
begin
  if v_member_id is null then
    raise exception 'Not authorized.';
  end if;

  update public.place_locations
     set lat = p_lat,
         lng = p_lng,
         geocode_source = p_source,
         geocoded_address = p_geocoded_address,
         geocoded_at = case when p_lat is null then null else pg_catalog.now() end
   where id = p_location_id
     and (p_lat is null or address = p_geocoded_address);

  if found then
    return true;
  end if;

  if not exists (select 1 from public.place_locations where id = p_location_id) then
    raise exception 'Location not found.';
  end if;

  -- The address changed while the lookup was running: keep the location as it is.
  return false;
end;
$$;

revoke all on function public.set_place_location_coordinates(text, double precision, double precision, text, text) from public, anon;
grant execute on function public.set_place_location_coordinates(text, double precision, double precision, text, text) to authenticated;

-- Keep coordinates when duplicate places are merged (same function as
-- 20261209191503_harden_duplicate_subject_merge.sql, with coordinate columns copied).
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

  delete from public.subjects where id = p_drop_id;
end;
$$;

revoke all on function public.merge_duplicate_subjects(text, text) from public, anon;
grant execute on function public.merge_duplicate_subjects(text, text) to authenticated;
