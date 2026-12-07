-- Optional details and customization for the two private member profiles.

alter table public.members
  add column if not exists birthday date,
  add column if not exists phone_number text,
  add column if not exists avatar_url text,
  add column if not exists accent_color text,
  add column if not exists banner_style text;

alter table public.members drop constraint if exists members_accent_color_check;
alter table public.members add constraint members_accent_color_check
  check (accent_color is null or accent_color ~ '^#[0-9a-fA-F]{6}$');

alter table public.members drop constraint if exists members_banner_style_check;
alter table public.members add constraint members_banner_style_check
  check (banner_style is null or banner_style ~ '^#[0-9a-fA-F]{6}$');

alter table public.members drop constraint if exists members_avatar_path_check;
alter table public.members add constraint members_avatar_path_check
  check (avatar_url is null or avatar_url ~ ('^avatar/' || id || '/[^/]+$'));

-- Allow each authenticated member to upload their own avatar image under avatar/<member_id>/...
drop policy if exists "kari_emi_avatar_insert" on storage.objects;
create policy "kari_emi_avatar_insert"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'kari-emi-photos'
    and (select private.is_kari_or_emi())
    and (storage.foldername(name))[1] = 'avatar'
    and (storage.foldername(name))[2] = (select private.current_member_id())
    and array_length(storage.foldername(name), 1) = 2
  );

alter policy "kari_emi_photos_delete" on storage.objects
  using (
    bucket_id = 'kari-emi-photos'
    and (select private.is_kari_or_emi())
    and (storage.foldername(name))[1] is distinct from 'avatar'
  );

drop policy if exists "kari_emi_avatar_update" on storage.objects;
drop policy if exists "kari_emi_avatar_delete" on storage.objects;
create policy "kari_emi_avatar_delete"
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'kari-emi-photos'
    and (select private.is_kari_or_emi())
    and (storage.foldername(name))[1] = 'avatar'
    and (storage.foldername(name))[2] = (select private.current_member_id())
    and not exists (
      select 1 from public.members where avatar_url = objects.name
    )
  );

create or replace function private.queue_avatar_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.pending_photo_deletions (storage_path)
  values (old.avatar_url)
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.queue_avatar_deletion() from public, anon, authenticated;

drop trigger if exists members_queue_avatar_deletion on public.members;
create trigger members_queue_avatar_deletion
  after update of avatar_url on public.members
  for each row
  when (old.avatar_url is not null and old.avatar_url is distinct from new.avatar_url)
  execute function private.queue_avatar_deletion();

alter policy pending_photo_deletions_select on public.pending_photo_deletions
  using (
    (select private.is_kari_or_emi())
    and (
      (storage.foldername(storage_path))[1] is distinct from 'avatar'
      or (storage.foldername(storage_path))[2] = (select private.current_member_id())
    )
  );

alter policy pending_photo_deletions_delete on public.pending_photo_deletions
  using (
    (select private.is_kari_or_emi())
    and (
      (storage.foldername(storage_path))[1] is distinct from 'avatar'
      or (storage.foldername(storage_path))[2] = (select private.current_member_id())
    )
  );
