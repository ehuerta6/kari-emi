-- Kari + Emi MVP Schema (Local & Production-ready Supabase PostgreSQL)
-- Strictly two members (kari, emi), non-cascading deletes, half-star ratings (1.0 - 5.0).

create table if not exists public.members (
  id text primary key check (id in ('kari', 'emi')),
  auth_user_id uuid unique,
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
  kind text not null check (kind in ('place', 'menu_item', 'movie', 'book', 'activity', 'other')),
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
  date date not null default current_date,
  time text,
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
  rating numeric(2,1) check (rating is null or (rating >= 1.0 and rating <= 5.0 and mod((rating * 10)::int, 5) = 0)),
  text text,
  date date not null default current_date,
  created_by text not null references public.members(id),
  updated_by text not null references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint review_has_rating_or_text check (rating is not null or (text is not null and length(trim(text)) > 0))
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
  primary key (entity_type, entity_id, tag_id)
);

-- Enable Row Level Security (only registered members can read/write)
alter table public.members enable row level security;
alter table public.tags enable row level security;
alter table public.subjects enable row level security;
alter table public.events enable row level security;
alter table public.reviews enable row level security;
alter table public.preferences enable row level security;
alter table public.wishlist enable row level security;
alter table public.entity_tags enable row level security;

create or replace function public.is_kari_or_emi()
returns boolean
language sql
stable
as $$
  select exists (
    select 1 from public.members where auth_user_id = auth.uid()
  );
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['members', 'tags', 'subjects', 'events', 'reviews', 'preferences', 'wishlist', 'entity_tags']
  loop
    execute format('drop policy if exists "members_full_access" on public.%I;', tbl);
    execute format(
      'create policy "members_full_access" on public.%I for all using (public.is_kari_or_emi()) with check (public.is_kari_or_emi());',
      tbl
    );
  end loop;
end $$;
