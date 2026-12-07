-- UX refinements migration:
-- 1. Evergreen entities (subjects, preferences, wishlist) no longer require a visible date.
-- 2. Pending events (ideas / "Someday") may omit a date; completed memories still require one.
-- 3. Preferences gain a lightweight category for fast scanning.
-- 4. Wishlist gains discreet "reserved" status + reserved_by so gift surprises stay intact.
-- 5. Atomic rename_or_merge_tag RPC cascades tag renames (and merges collisions) across all cards.

alter table public.subjects alter column date drop not null;
alter table public.subjects alter column date drop default;

alter table public.preferences alter column date drop not null;
alter table public.preferences alter column date drop default;

alter table public.wishlist alter column date drop not null;
alter table public.wishlist alter column date drop default;

alter table public.events alter column date drop not null;
alter table public.events alter column date drop default;
alter table public.events drop constraint if exists events_done_requires_date;
alter table public.events add constraint events_done_requires_date
  check (status = 'pending' or date is not null);

alter table public.preferences
  add column if not exists category text not null default 'other';
alter table public.preferences drop constraint if exists preferences_category_check;
alter table public.preferences add constraint preferences_category_check
  check (category in ('food', 'coffee', 'gifts', 'sizes', 'avoid', 'other'));

alter table public.wishlist drop constraint if exists wishlist_status_check;
alter table public.wishlist add constraint wishlist_status_check
  check (status in ('pending', 'reserved', 'acquired'));

alter table public.wishlist
  add column if not exists reserved_by text references public.members(id) on delete set null;

create or replace function public.rename_or_merge_tag(
  source_tag_id text,
  new_name text
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  clean_name text := pg_catalog.lower(pg_catalog.btrim(new_name));
  existing_id text;
  changed_rows bigint;
begin
  if private.current_member_id() is null then
    raise exception 'Not authorized.';
  end if;

  if clean_name is null or clean_name = '' then
    raise exception 'Tag name cannot be empty.';
  end if;

  select t.id into existing_id
  from public.tags as t
  where pg_catalog.lower(t.name) = clean_name
    and t.id <> source_tag_id
  limit 1;

  if existing_id is not null then
    -- Merge source tag associations into the existing target tag and remove the duplicate.
    insert into public.entity_tags (entity_type, entity_id, tag_id)
      select et.entity_type, et.entity_id, existing_id
      from public.entity_tags as et
      where et.tag_id = source_tag_id
    on conflict (entity_type, entity_id, tag_id) do nothing;

    delete from public.tags where id = source_tag_id;
    return existing_id;
  end if;

  update public.tags
  set name = clean_name
  where id = source_tag_id;

  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then
    raise exception 'Tag not found.';
  end if;

  return source_tag_id;
end;
$$;

revoke all on function public.rename_or_merge_tag(text, text) from public, anon;
grant execute on function public.rename_or_merge_tag(text, text) to authenticated;
