begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

insert into auth.users (id) values
  ('01111111-1111-4111-8111-111111111111'),
  ('02222222-2222-4222-8222-222222222222'),
  ('03333333-3333-4333-8333-333333333333');
insert into public.members (id, auth_user_id, name, email) values
  ('kari', '01111111-1111-4111-8111-111111111111', 'Test Kari', 'test-kari@example.test'),
  ('emi', '02222222-2222-4222-8222-222222222222', 'Test Emi', 'test-emi@example.test')
on conflict (id) do update set auth_user_id = excluded.auth_user_id;

select is((select public from storage.buckets where id = 'kari-emi-photos'), false,
  'Photo storage bucket is private');
select ok(not exists (
  select 1 from pg_publication_tables where pubname = 'supabase_realtime'
    and schemaname = 'public' and tablename in ('entity_photos', 'pending_photo_deletions')
), 'Photo data and deletion paths are outside the Realtime publication');

set local role authenticated;
set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';
select public.save_card('event', 'test-photo-event', '{"title":"Test event","status":"pending"}', null, true);

select lives_ok($$
  insert into public.entity_photos (id, entity_type, entity_id, storage_path, created_by) values
    ('test-photo-a', 'event', 'test-photo-event', 'event/test-photo-event/a.jpg', 'kari'),
    ('test-photo-b', 'event', 'test-photo-event', 'event/test-photo-event/b.jpg', 'kari'),
    ('test-photo-c', 'event', 'test-photo-event', 'event/test-photo-event/c.jpg', 'kari')
$$, 'Kari can attach three photos');
select results_eq($$
  select sort_order from public.entity_photos where entity_id = 'test-photo-event' order by sort_order
$$, $$ values (0), (1), (2) $$, 'The server assigns each photo its position');
select lives_ok($$
  insert into storage.objects (bucket_id, name)
  values ('kari-emi-photos', 'event/test-photo-event/a.jpg')
$$, 'A member may upload the file reserved for their photo');
select throws_ok($$
  insert into public.entity_photos (id, entity_type, entity_id, storage_path, created_by)
  values ('test-photo-d', 'event', 'test-photo-event', 'event/test-photo-event/d.jpg', 'kari')
$$, 'P0001', 'Maximum of 3 photos allowed per card', 'A fourth photo is rejected');
select throws_ok($$
  update public.entity_photos set storage_path = 'event/test-photo-event/replacement.jpg'
  where id = 'test-photo-a'
$$, 'P0001', 'Only the linked entity, caption and sort order may be updated on entity_photos',
  'Photo storage identity cannot change after insertion');

set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select is((select count(*) from public.entity_photos where entity_id = 'test-photo-event'),
  3::bigint, 'Emi can read photos added by Kari');
delete from public.entity_photos where id = 'test-photo-a';
select is((select count(*) from public.pending_photo_deletions where storage_path = 'event/test-photo-event/a.jpg'),
  1::bigint, 'Deleting one photo keeps its path for cleanup');
delete from public.events where id = 'test-photo-event';
select is((select count(*) from public.entity_photos where entity_id = 'test-photo-event'),
  0::bigint, 'Deleting a card removes its photo rows');
select is((select count(*) from public.pending_photo_deletions where storage_path like 'event/test-photo-event/%'),
  3::bigint, 'Deleting a card also queues its photos for physical cleanup');

set local request.jwt.claim.sub = '03333333-3333-4333-8333-333333333333';
select is((select count(*) from public.entity_photos), 0::bigint, 'Non-members cannot see photo metadata');
select is((select count(*) from public.pending_photo_deletions), 0::bigint, 'Non-members cannot see photo deletion paths');

select * from finish();
rollback;
