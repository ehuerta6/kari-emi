-- TMDB metadata on subjects + relational place_locations table for multiple locations per place

-- 1. Add optional TMDB movie/show metadata columns to public.subjects
alter table public.subjects
  add column if not exists tmdb_id integer,
  add column if not exists tmdb_media_type text,
  add column if not exists release_year integer,
  add column if not exists poster_path text;

alter table public.subjects drop constraint if exists subjects_tmdb_media_type_check;
alter table public.subjects add constraint subjects_tmdb_media_type_check
  check (tmdb_media_type is null or tmdb_media_type in ('movie', 'tv'));

create index if not exists subjects_tmdb_id_idx
  on public.subjects (tmdb_id)
  where tmdb_id is not null;

-- 2. Create relational child table public.place_locations for multi-location places
create table if not exists public.place_locations (
  id text primary key,
  subject_id text not null references public.subjects(id) on delete cascade,
  label text,
  address text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists place_locations_subject_order_idx
  on public.place_locations (subject_id, sort_order);

-- Keep updated_at fresh automatically
create or replace function public.touch_place_location_updated_at()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_touch_place_location_updated_at on public.place_locations;
create trigger trg_touch_place_location_updated_at
before insert or update on public.place_locations
for each row
execute function public.touch_place_location_updated_at();

-- Backfill existing single-location places into public.place_locations (idempotent)
insert into public.place_locations (id, subject_id, label, address, sort_order)
select
  'loc-' || s.id,
  s.id,
  null,
  btrim(s.location),
  0
from public.subjects as s
where s.kind = 'place'
  and s.location is not null
  and btrim(s.location) <> ''
  and not exists (
    select 1 from public.place_locations as pl where pl.subject_id = s.id
  )
on conflict (id) do nothing;

-- 3. Enable RLS on public.place_locations (Kari + Emi only)
alter table public.place_locations enable row level security;

revoke all on public.place_locations from public, anon, authenticated;
grant select, insert, update, delete on public.place_locations to authenticated;

drop policy if exists "place_locations_select" on public.place_locations;
create policy "place_locations_select"
  on public.place_locations
  for select to authenticated
  using ((select private.is_kari_or_emi()));

drop policy if exists "place_locations_insert" on public.place_locations;
create policy "place_locations_insert"
  on public.place_locations
  for insert to authenticated
  with check ((select private.is_kari_or_emi()));

drop policy if exists "place_locations_update" on public.place_locations;
create policy "place_locations_update"
  on public.place_locations
  for update to authenticated
  using ((select private.is_kari_or_emi()))
  with check ((select private.is_kari_or_emi()));

drop policy if exists "place_locations_delete" on public.place_locations;
create policy "place_locations_delete"
  on public.place_locations
  for delete to authenticated
  using ((select private.is_kari_or_emi()));

-- 4. Atomic RPC to sync a place's relational locations list and keep subjects.location in sync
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
begin
  if v_member_id is null then
    raise exception 'Not authorized.';
  end if;

  if p_locations is null or pg_catalog.jsonb_typeof(p_locations) <> 'array' then
    raise exception 'Locations payload must be a JSON array.';
  end if;

  delete from public.place_locations
  where subject_id = p_subject_id;

  insert into public.place_locations (id, subject_id, label, address, sort_order)
  select
    coalesce(nullif(pg_catalog.btrim(item->>'id'), ''), 'loc-' || pg_catalog.md5(p_subject_id || '-' || ord::text || '-' || clock_timestamp()::text)),
    p_subject_id,
    nullif(pg_catalog.btrim(item->>'label'), ''),
    pg_catalog.btrim(item->>'address'),
    (ord - 1)::integer
  from pg_catalog.jsonb_array_elements(p_locations) with ordinality as elem(item, ord)
  where nullif(pg_catalog.btrim(item->>'address'), '') is not null;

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
