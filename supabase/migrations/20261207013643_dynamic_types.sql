-- Dynamic, user-editable Types & Categories for Kari + Emi
-- Allows creating, renaming (cascading), and deleting custom Subject Types and Preference Categories from the Manage dashboard without code changes.

-- 1. Drop hardcoded CHECK constraints on subjects.kind and preferences.category
alter table public.subjects drop constraint if exists subjects_kind_check;
alter table public.preferences drop constraint if exists preferences_category_check;

-- 2. Create app_taxonomies table
create table if not exists public.app_taxonomies (
  id text primary key,
  group_key text not null check (group_key in ('subject_kind', 'preference_category')),
  slug text not null,
  label text not null,
  review_bucket text check (review_bucket in ('food', 'movies', 'places', 'other')),
  is_system boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_key, slug)
);

-- Seed default built-in taxonomies (idempotent)
insert into public.app_taxonomies (id, group_key, slug, label, review_bucket, is_system, sort_order) values
  ('tax-sub-place', 'subject_kind', 'place', 'Place', 'places', true, 10),
  ('tax-sub-menu-item', 'subject_kind', 'menu_item', 'Menu item', 'food', true, 20),
  ('tax-sub-movie', 'subject_kind', 'movie', 'Movie / Show', 'movies', false, 30),
  ('tax-sub-activity', 'subject_kind', 'activity', 'Activity', 'other', false, 40),
  ('tax-sub-other', 'subject_kind', 'other', 'Other', 'other', true, 999),
  ('tax-pref-food', 'preference_category', 'food', 'Food', null, false, 10),
  ('tax-pref-coffee', 'preference_category', 'coffee', 'Coffee & Drinks', null, false, 20),
  ('tax-pref-gifts', 'preference_category', 'gifts', 'Gifts', null, false, 30),
  ('tax-pref-sizes', 'preference_category', 'sizes', 'Sizes', null, false, 40),
  ('tax-pref-avoid', 'preference_category', 'avoid', 'Avoid / Allergies', null, false, 50),
  ('tax-pref-other', 'preference_category', 'other', 'Other', null, true, 999)
on conflict (group_key, slug) do nothing;

-- 3. Enable RLS with Kari + Emi membership check
alter table public.app_taxonomies enable row level security;

revoke all on public.app_taxonomies from public, anon, authenticated;
grant select, insert, delete on public.app_taxonomies to authenticated;
grant update (label, review_bucket) on public.app_taxonomies to authenticated;

drop policy if exists "taxonomies_select_kari_emi" on public.app_taxonomies;
create policy "taxonomies_select_kari_emi"
  on public.app_taxonomies
  for select to authenticated
  using ((select private.is_kari_or_emi()));

drop policy if exists "taxonomies_insert_kari_emi" on public.app_taxonomies;
create policy "taxonomies_insert_kari_emi"
  on public.app_taxonomies
  for insert to authenticated
  with check ((select private.is_kari_or_emi()) and not is_system);

drop policy if exists "taxonomies_update_kari_emi" on public.app_taxonomies;
create policy "taxonomies_update_kari_emi"
  on public.app_taxonomies
  for update to authenticated
  using ((select private.is_kari_or_emi()))
  with check ((select private.is_kari_or_emi()));

drop policy if exists "taxonomies_delete_kari_emi" on public.app_taxonomies;
create policy "taxonomies_delete_kari_emi"
  on public.app_taxonomies
  for delete to authenticated
  using ((select private.is_kari_or_emi()) and not is_system);

-- 4. Safe delete RPC that reassigns any referencing cards to 'other' before deleting a custom type/category
create or replace function public.delete_taxonomy_with_fallback(taxonomy_id text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_member_id text := private.current_member_id();
  v_group text;
  v_slug text;
  v_system boolean;
begin
  if v_member_id is null then
    raise exception 'Unauthorized';
  end if;

  select group_key, slug, is_system
    into v_group, v_slug, v_system
    from public.app_taxonomies
   where id = taxonomy_id;

  if not found then
    return;
  end if;

  if v_system then
    raise exception 'System types cannot be deleted';
  end if;

  if v_group = 'subject_kind' then
    update public.subjects
       set kind = 'other', updated_by = v_member_id
     where kind = v_slug;
  elsif v_group = 'preference_category' then
    update public.preferences
       set category = 'other', updated_by = v_member_id
     where category = v_slug;
  end if;

  delete from public.app_taxonomies where id = taxonomy_id;
end;
$$;

revoke all on function public.delete_taxonomy_with_fallback(text) from public, anon;
grant execute on function public.delete_taxonomy_with_fallback(text) to authenticated;
