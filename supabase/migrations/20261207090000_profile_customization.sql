-- Profile customization fields for Kari + Emi members (avatar photo + custom hex accent & banner colors).

alter table public.members
  add column if not exists avatar_url text,
  add column if not exists accent_color text,
  add column if not exists banner_style text;

alter table public.members drop constraint if exists members_accent_color_check;
alter table public.members add constraint members_accent_color_check
  check (accent_color is null or accent_color ~ '^#[0-9a-fA-F]{6}$');

alter table public.members drop constraint if exists members_banner_style_check;
alter table public.members add constraint members_banner_style_check
  check (banner_style is null or banner_style ~ '^#[0-9a-fA-F]{6}$');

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

drop policy if exists "kari_emi_avatar_update" on storage.objects;
create policy "kari_emi_avatar_update"
  on storage.objects
  for update to authenticated
  using (
    bucket_id = 'kari-emi-photos'
    and (select private.is_kari_or_emi())
    and (storage.foldername(name))[1] = 'avatar'
    and (storage.foldername(name))[2] = (select private.current_member_id())
  )
  with check (
    bucket_id = 'kari-emi-photos'
    and (select private.is_kari_or_emi())
    and (storage.foldername(name))[1] = 'avatar'
    and (storage.foldername(name))[2] = (select private.current_member_id())
  );
