begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(15);

insert into auth.users (id) values
  ('01111111-1111-4111-8111-111111111111'),
  ('02222222-2222-4222-8222-222222222222');
insert into public.members (id, auth_user_id, name, email) values
  ('kari', '01111111-1111-4111-8111-111111111111', 'Test Kari', 'test-kari@example.test')
on conflict (id) do update set auth_user_id = excluded.auth_user_id;

set local role authenticated;
set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';

select lives_ok($$
  select public.save_subject_with_locations(
    'test-map-place', '{"name":"Map place","kind":"place"}', null,
    '[{"id":"test-map-a","address":"1 Main St","lat":40.5,"lng":-105.1,"geocode_source":"nominatim","geocoded_address":"1 Main St"},
      {"id":"test-map-b","address":"2 Side St"}]', true
  )
$$, 'A place can be saved with coordinates on some branches');
select is((select lat from public.place_locations where id = 'test-map-a'), 40.5::double precision,
  'Latitude from the payload is stored');
select is((select geocode_source from public.place_locations where id = 'test-map-a'), 'nominatim',
  'Geocode source is stored');
select ok((select lat is null and lng is null from public.place_locations where id = 'test-map-b'),
  'A branch without coordinates has no pin');

select lives_ok($$
  select public.save_subject_with_locations(
    'test-map-place', '{"name":"Map place renamed"}', null,
    '[{"id":"test-map-a","label":"Downtown","address":"1 Main St"},{"id":"test-map-b","address":"2 Side St"}]', false
  )
$$, 'Editing a place without sending coordinates succeeds');
select is((select lng from public.place_locations where id = 'test-map-a'), -105.1::double precision,
  'Coordinates survive a save when the address did not change');
select is((select label from public.place_locations where id = 'test-map-a'), 'Downtown',
  'Other branch fields still update');

select lives_ok($$
  select public.save_subject_with_locations(
    'test-map-place', '{}', null,
    '[{"id":"test-map-a","address":"99 New Ave"},{"id":"test-map-b","address":"2 Side St"}]', false
  )
$$, 'Changing an address without new coordinates succeeds');
select ok((select lat is null and geocoded_at is null from public.place_locations where id = 'test-map-a'),
  'Changing the address clears the stale pin');

select throws_ok($$
  select public.save_subject_with_locations(
    'test-map-place', '{}', null,
    '[{"id":"test-map-a","address":"99 New Ave","lat":123,"lng":0}]', false
  )
$$, '23514', null, 'Out-of-range latitude is rejected');

select is(public.set_place_location_coordinates('test-map-b', 39.7, -104.9, 'manual', '2 Side St'), true,
  'A member can set coordinates for one branch');
select is((select geocode_source from public.place_locations where id = 'test-map-b'), 'manual',
  'Manual pin source is stored');

select is(public.set_place_location_coordinates('test-map-a', 1, 2, 'nominatim', 'Old address'), false,
  'A lookup for an address that has since changed is not stored');
select ok((select lat is null from public.place_locations where id = 'test-map-a'),
  'The changed location keeps no stale pin');

set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select throws_ok($$
  select public.set_place_location_coordinates('test-map-b', 0, 0, 'manual', 'x')
$$, 'P0001', null, 'Non-members cannot set coordinates');

select * from finish();
rollback;
