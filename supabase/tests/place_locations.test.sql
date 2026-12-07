begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

insert into auth.users (id) values
  ('01111111-1111-4111-8111-111111111111'),
  ('02222222-2222-4222-8222-222222222222');
insert into public.members (id, auth_user_id, name, email) values
  ('kari', '01111111-1111-4111-8111-111111111111', 'Test Kari', 'test-kari@example.test')
on conflict (id) do update set auth_user_id = excluded.auth_user_id;

set local role authenticated;
set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';
insert into public.tags (id, name) values ('test-place-tag', 'test place');

select lives_ok($$
  select public.save_subject_with_locations(
    'test-place', '{"name":"Test place","kind":"place"}', array['test-place-tag'],
    '[{"id":"test-branch-a","address":"First address"},{"id":"test-branch-b","address":"Second address"}]', true
  )
$$, 'Creating a place saves its card, tags, and branches');
select is((select location from public.subjects where id = 'test-place'),
  'First address', 'The first branch supplies the primary address');
select is((select count(*) from public.place_locations where subject_id = 'test-place'),
  2::bigint, 'Both branches are saved');

select throws_ok($$
  select public.save_subject_with_locations(
    'test-place', '{"name":"Failed rename"}', array[]::text[],
    '[{"id":"test-duplicate","address":"One"},{"id":"test-duplicate","address":"Two"}]', false
  )
$$, '23505', null, 'Invalid branch write aborts the edit');
select is((select name from public.subjects where id = 'test-place'),
  'Test place', 'The subject edit is rolled back');
select is((select count(*) from public.entity_tags where entity_type = 'subject' and entity_id = 'test-place'),
  1::bigint, 'The tag edit is rolled back');
select is((select count(*) from public.place_locations where subject_id = 'test-place'),
  2::bigint, 'The previous branches survive a failed replacement');

select throws_ok($$
  select public.save_subject_with_locations(
    'test-failed-place', '{"name":"Failed create","kind":"place"}', array['test-place-tag'],
    '[{"id":"test-branch-a","address":"Duplicate location id"}]', true
  )
$$, '23505', null, 'Invalid branch write aborts creation');
select is((select count(*) from public.subjects where id = 'test-failed-place'),
  0::bigint, 'A failed place creation leaves no parent card');

select lives_ok($$
  select public.save_card('subject', 'test-place', '{"notes":"Notes only"}')
$$, 'An edit may leave branch fields out');
select is((select count(*) from public.place_locations where subject_id = 'test-place'),
  2::bigint, 'Leaving branches out preserves existing locations');

set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select throws_ok($$
  select public.save_subject_with_locations(
    'test-place', '{"name":"Denied"}', null, '[]', false
  )
$$, 'P0001', 'Cannot save this card.', 'Only members can use the atomic place save');

select * from finish();
rollback;
