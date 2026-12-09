begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

insert into auth.users (id) values ('01111111-1111-4111-8111-111111111111');
insert into public.members (id, auth_user_id, name, email) values
  ('kari', '01111111-1111-4111-8111-111111111111', 'Test Kari', 'test-kari@example.test')
on conflict (id) do update set auth_user_id = excluded.auth_user_id;

set local role authenticated;
set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';

select public.save_card('subject', 'keep-place', '{"name":"Corner Cafe","kind":"place"}', null, true);
select public.save_card('subject', 'drop-place', '{"name":"Corner Cafe ","kind":"place"}', null, true);
insert into public.entity_photos (id, entity_type, entity_id, storage_path, created_by) values
  ('merge-photo-1', 'subject', 'drop-place', 'subject/drop-place/one.jpg', 'kari'),
  ('merge-photo-2', 'subject', 'drop-place', 'subject/drop-place/two.jpg', 'kari');

select lives_ok($$ select public.merge_duplicate_subjects('keep-place', 'drop-place') $$,
  'Merging duplicate places preserves their attachment rows');
select is((select count(*) from public.entity_photos where entity_id = 'keep-place'),
  2::bigint, 'All source photos now belong to the kept subject');
select is((select storage_path from public.entity_photos where id = 'merge-photo-1'),
  'subject/drop-place/one.jpg', 'Moving photo metadata keeps its existing Storage object path');
select is((select count(*) from public.pending_photo_deletions where storage_path like 'subject/drop-place/%'),
  0::bigint, 'Reassigned photos are not queued for Storage deletion');
select is((select count(*) from public.subjects where id = 'drop-place'),
  0::bigint, 'The duplicate subject is removed after its photos are moved');

select public.save_card('subject', 'place-a', '{"name":"Restaurant A","kind":"place"}', null, true);
select public.save_card('subject', 'place-b', '{"name":"Restaurant B","kind":"place"}', null, true);
select public.save_card('subject', 'menu-a', '{"name":"Taco","kind":"menu_item","parent_place_id":"place-a"}', null, true);
select public.save_card('subject', 'menu-b', '{"name":"Taco","kind":"menu_item","parent_place_id":"place-b"}', null, true);
select throws_ok($$ select public.merge_duplicate_subjects('menu-a', 'menu-b') $$,
  '22023', 'Menu items from different places cannot be merged.',
  'The RPC rejects same-named menu items from different venues');
select is((select count(*) from public.subjects where id in ('menu-a', 'menu-b')),
  2::bigint, 'A rejected cross-venue merge leaves both menu items intact');

select public.save_card('subject', 'different-name', '{"name":"Another Place","kind":"place"}', null, true);
select throws_ok($$ select public.merge_duplicate_subjects('keep-place', 'different-name') $$,
  '22023', 'Only subjects with the same name can be merged.',
  'The RPC rejects subjects whose normalized names differ');
select is((select count(*) from public.subjects where id in ('keep-place', 'different-name')),
  2::bigint, 'A rejected different-name merge leaves both subjects intact');

select public.save_card('subject', 'wrong-kind', '{"name":"Corner Cafe Item","kind":"menu_item","parent_place_id":"keep-place"}', null, true);
select throws_ok($$ select public.merge_duplicate_subjects('keep-place', 'wrong-kind') $$,
  '22023', 'Subjects of different types cannot be merged.',
  'The RPC rejects subjects of different types');
select is((select count(*) from public.subjects where id in ('keep-place', 'wrong-kind')),
  2::bigint, 'A rejected different-type merge leaves both subjects intact');

select public.save_card('subject', 'keep-overflow', '{"name":"Overflow Place","kind":"place"}', null, true);
select public.save_card('subject', 'drop-overflow', '{"name":"Overflow Place","kind":"place"}', null, true);
insert into public.entity_photos (id, entity_type, entity_id, storage_path, created_by) values
  ('overflow-keep-1', 'subject', 'keep-overflow', 'subject/keep-overflow/one.jpg', 'kari'),
  ('overflow-keep-2', 'subject', 'keep-overflow', 'subject/keep-overflow/two.jpg', 'kari'),
  ('overflow-drop-1', 'subject', 'drop-overflow', 'subject/drop-overflow/one.jpg', 'kari'),
  ('overflow-drop-2', 'subject', 'drop-overflow', 'subject/drop-overflow/two.jpg', 'kari');
select throws_ok($$ select public.merge_duplicate_subjects('keep-overflow', 'drop-overflow') $$,
  'P0001', 'Cannot merge more than 3 photos onto one subject; remove a photo first.',
  'The RPC rejects a merge that exceeds the per-subject photo limit');
select is((select count(*) from public.entity_photos where entity_id in ('keep-overflow', 'drop-overflow')),
  4::bigint, 'A rejected photo-limit merge leaves all attachment rows intact');

select * from finish();
rollback;
