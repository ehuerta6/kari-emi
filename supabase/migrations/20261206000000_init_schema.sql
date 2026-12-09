-- Kari + Emi shared app schema (Supabase PostgreSQL)
-- Strictly two pre-provisioned members (kari, emi), non-recursive SECURITY DEFINER RLS,
-- immutable identity/audit guards, non-cascading deletes, half-star ratings (1.0 - 5.0),
-- and timestamptz instants (`starts_at`) for timed events.

create table if not exists public.members (
  id text primary key check (id in ('kari', 'emi')),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  name text not null,
  email text not null unique,
  short_bio text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.tags (
  id text primary key,
  name text not null unique
);

create table if not exists public.subjects (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('place', 'menu_item', 'movie', 'activity', 'other')),
  parent_place_id text references public.subjects(id) on delete set null,
  location text,
  notes text,
  date date not null default current_date,
  created_by text not null references public.members(id),
  updated_by text not null references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id text primary key,
  title text not null,
  status text not null check (status in ('pending', 'done')),
  -- Calendar date for all-day events (no timezone shift) and sorting
  date date not null default current_date,
  -- Optional UTC instant for timed events, converted to each viewer's local device timezone
  starts_at timestamptz,
  place_id text references public.subjects(id) on delete set null,
  notes text,
  created_by text not null references public.members(id),
  updated_by text not null references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id text primary key,
  author_id text not null references public.members(id),
  subject_name text not null,
  subject_id text references public.subjects(id) on delete set null,
  event_id text references public.events(id) on delete set null,
  rating numeric(2,1) check (
    rating is null
    or (rating >= 1.0 and rating <= 5.0 and mod((rating * 10)::int, 5) = 0)
  ),
  text text,
  date date not null default current_date,
  created_by text not null references public.members(id),
  updated_by text not null references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.preferences (
  id text primary key,
  person_id text not null references public.members(id),
  title text not null,
  subject_id text references public.subjects(id) on delete set null,
  subject_name text,
  note text not null default '',
  date date not null default current_date,
  created_by text not null references public.members(id),
  updated_by text not null references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wishlist (
  id text primary key,
  title text not null,
  recipient_id text not null references public.members(id),
  status text not null check (status in ('pending', 'acquired')),
  occasion text,
  url text,
  notes text,
  date date not null default current_date,
  created_by text not null references public.members(id),
  updated_by text not null references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.entity_tags (
  entity_type text not null check (entity_type in ('event', 'subject', 'review', 'preference', 'wishlist')),
  entity_id text not null,
  tag_id text not null references public.tags(id) on delete cascade,
  event_id text generated always as (case when entity_type = 'event' then entity_id end) stored
    references public.events(id) on delete cascade,
  subject_id text generated always as (case when entity_type = 'subject' then entity_id end) stored
    references public.subjects(id) on delete cascade,
  review_id text generated always as (case when entity_type = 'review' then entity_id end) stored
    references public.reviews(id) on delete cascade,
  preference_id text generated always as (case when entity_type = 'preference' then entity_id end) stored
    references public.preferences(id) on delete cascade,
  wishlist_id text generated always as (case when entity_type = 'wishlist' then entity_id end) stored
    references public.wishlist(id) on delete cascade,
  primary key (entity_type, entity_id, tag_id)
);

-- The generated keys let PostgreSQL enforce and clean up only tag associations.
create index entity_tags_event_id_idx on public.entity_tags(event_id) where event_id is not null;
create index entity_tags_subject_id_idx on public.entity_tags(subject_id) where subject_id is not null;
create index entity_tags_review_id_idx on public.entity_tags(review_id) where review_id is not null;
create index entity_tags_preference_id_idx on public.entity_tags(preference_id) where preference_id is not null;
create index entity_tags_wishlist_id_idx on public.entity_tags(wishlist_id) where wishlist_id is not null;
create index entity_tags_tag_id_idx on public.entity_tags(tag_id);

-- ---------- Non-recursive SECURITY DEFINER membership helpers ----------
-- Using SECURITY DEFINER with an empty search_path breaks RLS recursion on public.members
-- per https://supabase.com/docs/guides/database/postgres/row-level-security.

create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.current_member_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
  from public.members as m
  where m.auth_user_id = auth.uid()
  limit 1;
$$;

create or replace function private.is_kari_or_emi()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_member_id() is not null;
$$;

revoke all on function private.current_member_id() from public, anon;
revoke all on function private.is_kari_or_emi() from public, anon;
grant execute on function private.current_member_id() to authenticated;
grant execute on function private.is_kari_or_emi() to authenticated;

-- ---------- Integrity triggers (prevent privilege escalation & audit forgery) ----------

create or replace function public.protect_member_identity()
returns trigger
language plpgsql
as $$
begin
  if current_user = 'authenticated'
     and (new.id is distinct from old.id
          or new.auth_user_id is distinct from old.auth_user_id
          or new.email is distinct from old.email) then
    raise exception 'Member identity fields (id, auth_user_id, email) cannot be modified by clients.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_member_identity on public.members;
create trigger trg_protect_member_identity
before update on public.members
for each row
execute function public.protect_member_identity();

create or replace function public.preserve_audit_columns()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  elsif new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Audit fields (created_by, created_at) are immutable.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['subjects', 'events', 'reviews', 'preferences', 'wishlist']
  loop
    execute format('drop trigger if exists trg_preserve_audit_%I on public.%I;', tbl, tbl);
    execute format(
      'create trigger trg_preserve_audit_%I before insert or update on public.%I for each row execute function public.preserve_audit_columns();',
      tbl,
      tbl
    );
  end loop;
end $$;

-- ---------- Row Level Security ----------

alter table public.members enable row level security;
alter table public.tags enable row level security;
alter table public.subjects enable row level security;
alter table public.events enable row level security;
alter table public.reviews enable row level security;
alter table public.preferences enable row level security;
alter table public.wishlist enable row level security;
alter table public.entity_tags enable row level security;

-- Members: read-only for both members; each member may update only their own profile display fields.
-- No INSERT or DELETE policies (accounts are pre-provisioned out-of-band).
drop policy if exists "members_select" on public.members;
create policy "members_select"
  on public.members
  for select
  to authenticated
  using (private.is_kari_or_emi());

drop policy if exists "members_update_self" on public.members;
create policy "members_update_self"
  on public.members
  for update
  to authenticated
  using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());

-- Content tables: explicit per-operation policies validating audit columns on INSERT/UPDATE.
do $$
declare
  tbl text;
begin
  foreach tbl in array array['subjects', 'events', 'reviews', 'preferences', 'wishlist']
  loop
    execute format('drop policy if exists "members_full_access" on public.%I;', tbl);
    execute format('drop policy if exists "%I_select" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%I_insert" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%I_update" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%I_delete" on public.%I;', tbl, tbl);

    execute format(
      'create policy "%I_select" on public.%I for select to authenticated using (private.is_kari_or_emi());',
      tbl, tbl
    );
    execute format(
      'create policy "%I_insert" on public.%I for insert to authenticated with check (private.is_kari_or_emi() and created_by = private.current_member_id() and updated_by = private.current_member_id());',
      tbl, tbl
    );
    execute format(
      'create policy "%I_update" on public.%I for update to authenticated using (private.is_kari_or_emi()) with check (private.is_kari_or_emi() and updated_by = private.current_member_id());',
      tbl, tbl
    );
    execute format(
      'create policy "%I_delete" on public.%I for delete to authenticated using (private.is_kari_or_emi());',
      tbl, tbl
    );
  end loop;
end $$;

-- Tags & entity_tags: explicit per-operation policies for the two members.
do $$
declare
  tbl text;
begin
  foreach tbl in array array['tags', 'entity_tags']
  loop
    execute format('drop policy if exists "members_full_access" on public.%I;', tbl);
    execute format('drop policy if exists "%I_select" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%I_insert" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%I_update" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%I_delete" on public.%I;', tbl, tbl);

    execute format(
      'create policy "%I_select" on public.%I for select to authenticated using (private.is_kari_or_emi());',
      tbl, tbl
    );
    execute format(
      'create policy "%I_insert" on public.%I for insert to authenticated with check (private.is_kari_or_emi());',
      tbl, tbl
    );
    execute format(
      'create policy "%I_update" on public.%I for update to authenticated using (private.is_kari_or_emi()) with check (private.is_kari_or_emi());',
      tbl, tbl
    );
    execute format(
      'create policy "%I_delete" on public.%I for delete to authenticated using (private.is_kari_or_emi());',
      tbl, tbl
    );
  end loop;
end $$;


grant select, update on public.members to authenticated;
grant select, insert, update, delete on public.events, public.subjects, public.reviews,
  public.preferences, public.wishlist, public.tags, public.entity_tags to authenticated;

-- A card and its tag changes commit together. Run with the caller's privileges
-- so the same table and RLS rules apply as for ordinary Data API requests.
create or replace function public.save_card(
  card_type text,
  card_id text,
  card_fields jsonb,
  card_tags text[] default null,
  create_card boolean default false
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_table text := case card_type
    when 'event' then 'events'
    when 'subject' then 'subjects'
    when 'review' then 'reviews'
    when 'preference' then 'preferences'
    when 'wishlist' then 'wishlist'
  end;
  member_id text := private.current_member_id();
  columns text;
  column_values text;
  changed_rows bigint;
begin
  if target_table is null or member_id is null then
    raise exception 'Cannot save this card.';
  end if;

  if pg_catalog.jsonb_typeof(card_fields) is distinct from 'object'
     or card_fields ?| array['id', 'created_by', 'updated_by', 'created_at', 'updated_at'] then
    raise exception 'Invalid card fields.';
  end if;

  card_fields := card_fields || pg_catalog.jsonb_build_object('updated_by', member_id);
  if create_card then
    card_fields := card_fields || pg_catalog.jsonb_build_object('id', card_id, 'created_by', member_id);
  end if;
  select pg_catalog.string_agg(pg_catalog.quote_ident(field), ', ' order by field),
         pg_catalog.string_agg(pg_catalog.format('input.%I', field), ', ' order by field)
    into columns, column_values
    from pg_catalog.jsonb_object_keys(card_fields) as fields(field);

  if create_card then
    execute pg_catalog.format(
      'insert into public.%1$I (%2$s) select %3$s from pg_catalog.jsonb_populate_record(null::public.%1$I, $1) as input',
      target_table, columns, column_values
    ) using card_fields;
  else
    execute pg_catalog.format(
      'update public.%1$I set (%2$s) = (select %3$s from pg_catalog.jsonb_populate_record(null::public.%1$I, $1) as input) where id = $2',
      target_table, columns, column_values
    ) using card_fields, card_id;
    get diagnostics changed_rows = row_count;
    if changed_rows <> 1 then
      raise exception 'This card is no longer available.';
    end if;
  end if;

  if card_tags is not null then
    delete from public.entity_tags where entity_type = card_type and entity_id = card_id;
    insert into public.entity_tags (entity_type, entity_id, tag_id)
      select distinct card_type, card_id, tag_id from pg_catalog.unnest(card_tags) as tags(tag_id);
  end if;
end;
$$;

revoke all on function public.save_card(text, text, jsonb, text[], boolean) from public, anon;
grant execute on function public.save_card(text, text, jsonb, text[], boolean) to authenticated;
