-- Audit upgrades: relational indexes, Watchlist / Want-to-try status, and private photo storage.

-- 1. Relational query indexes
create index if not exists events_date_idx
  on public.events (date desc nulls last);

create index if not exists events_place_id_idx
  on public.events (place_id)
  where place_id is not null;

create index if not exists reviews_subject_id_idx
  on public.reviews (subject_id)
  where subject_id is not null;

create index if not exists reviews_event_id_idx
  on public.reviews (event_id)
  where event_id is not null;

create index if not exists preferences_subject_id_idx
  on public.preferences (subject_id)
  where subject_id is not null;

-- 2. Watchlist / "Want to try" status on subjects
alter table public.subjects
  add column if not exists try_status text not null default 'tried';

alter table public.subjects drop constraint if exists subjects_try_status_check;
alter table public.subjects add constraint subjects_try_status_check
  check (try_status in ('tried', 'want_to_try'));

-- 3. Entity photos table (up to 3 photos per event or subject)
create table if not exists public.entity_photos (
  id text primary key,
  entity_type text not null check (entity_type in ('event', 'subject')),
  entity_id text not null check (length(trim(entity_id)) > 0),
  storage_path text not null unique check (
    length(trim(storage_path)) > 0
    and pg_catalog.starts_with(storage_path, entity_type || '/' || entity_id || '/')
    and position('..' in storage_path) = 0
  ),
  caption text,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_by text not null references public.members(id),
  created_at timestamptz not null default now(),
  event_id text generated always as (case when entity_type = 'event' then entity_id end) stored
    references public.events(id) on delete cascade,
  subject_id text generated always as (case when entity_type = 'subject' then entity_id end) stored
    references public.subjects(id) on delete cascade
);

create index if not exists entity_photos_entity_order_idx
  on public.entity_photos (entity_type, entity_id, sort_order);

create index if not exists entity_photos_event_id_idx
  on public.entity_photos (event_id, sort_order)
  where event_id is not null;

create index if not exists entity_photos_subject_id_idx
  on public.entity_photos (subject_id, sort_order)
  where subject_id is not null;

-- Enforce max 3 photos per entity with a transaction-scoped advisory lock
create or replace function public.enforce_max_entity_photos()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  photo_count integer;
  max_sort_order integer;
begin
  perform pg_advisory_xact_lock(hashtext(new.entity_type || ':' || new.entity_id));

  select count(*), coalesce(max(sort_order), -1)
    into photo_count, max_sort_order
    from public.entity_photos
   where entity_type = new.entity_type
     and entity_id = new.entity_id;

  if photo_count >= 3 then
    raise exception 'Maximum of 3 photos allowed per card';
  end if;

  new.sort_order := max_sort_order + 1;
  return new;
end;
$$;

drop trigger if exists entity_photos_max_limit on public.entity_photos;
create trigger entity_photos_max_limit
  before insert on public.entity_photos
  for each row execute function public.enforce_max_entity_photos();

-- Block mutation of immutable identity/ownership columns on entity_photos
create or replace function public.protect_entity_photo_immutable_cols()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.entity_type is distinct from old.entity_type
     or new.entity_id is distinct from old.entity_id
     or new.storage_path is distinct from old.storage_path
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Only caption and sort_order may be updated on entity_photos';
  end if;
  return new;
end;
$$;

drop trigger if exists entity_photos_immutable_cols on public.entity_photos;
create trigger entity_photos_immutable_cols
  before update on public.entity_photos
  for each row execute function public.protect_entity_photo_immutable_cols();

alter table public.entity_photos enable row level security;

revoke all on public.entity_photos from public, anon, authenticated;
grant select, insert, update, delete on public.entity_photos to authenticated;

drop policy if exists "entity_photos_select" on public.entity_photos;
create policy "entity_photos_select"
  on public.entity_photos
  for select to authenticated
  using ((select private.is_kari_or_emi()));

drop policy if exists "entity_photos_insert" on public.entity_photos;
create policy "entity_photos_insert"
  on public.entity_photos
  for insert to authenticated
  with check (
    (select private.is_kari_or_emi())
    and created_by = (select private.current_member_id())
  );

drop policy if exists "entity_photos_update" on public.entity_photos;
create policy "entity_photos_update"
  on public.entity_photos
  for update to authenticated
  using ((select private.is_kari_or_emi()))
  with check ((select private.is_kari_or_emi()));

drop policy if exists "entity_photos_delete" on public.entity_photos;
create policy "entity_photos_delete"
  on public.entity_photos
  for delete to authenticated
  using ((select private.is_kari_or_emi()));

-- 4. Private Storage bucket for Kari + Emi photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kari-emi-photos',
  'kari-emi-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

drop policy if exists "kari_emi_photos_select" on storage.objects;
create policy "kari_emi_photos_select"
  on storage.objects
  for select to authenticated
  using (bucket_id = 'kari-emi-photos' and (select private.is_kari_or_emi()));

drop policy if exists "kari_emi_photos_insert" on storage.objects;
create policy "kari_emi_photos_insert"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'kari-emi-photos'
    and (select private.is_kari_or_emi())
    and (storage.foldername(name))[1] in ('event', 'subject')
    and array_length(storage.foldername(name), 1) = 2
    and exists (
      select 1 from public.entity_photos as photo
      where photo.storage_path = objects.name
        and photo.created_by = (select private.current_member_id())
      for key share
    )
  );

drop policy if exists "kari_emi_photos_update" on storage.objects;

drop policy if exists "kari_emi_photos_delete" on storage.objects;
create policy "kari_emi_photos_delete"
  on storage.objects
  for delete to authenticated
  using (bucket_id = 'kari-emi-photos' and (select private.is_kari_or_emi()));

-- Persist cleanup work before a photo row or its parent disappears. Use the
-- Storage API to delete the physical object, including on a later retry.
create table public.pending_photo_deletions (
  storage_path text primary key,
  queued_at timestamptz not null default now()
);
alter table public.pending_photo_deletions enable row level security;
revoke all on public.pending_photo_deletions from public, anon, authenticated;
grant select, delete on public.pending_photo_deletions to authenticated;

create policy pending_photo_deletions_select on public.pending_photo_deletions
  for select to authenticated using ((select private.is_kari_or_emi()));
create policy pending_photo_deletions_delete on public.pending_photo_deletions
  for delete to authenticated using ((select private.is_kari_or_emi()));

create function private.queue_photo_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.pending_photo_deletions (storage_path)
  values (old.storage_path)
  on conflict do nothing;
  return old;
end;
$$;
revoke all on function private.queue_photo_deletion() from public, anon, authenticated;

create trigger entity_photos_queue_deletion
  after delete on public.entity_photos
  for each row execute function private.queue_photo_deletion();
