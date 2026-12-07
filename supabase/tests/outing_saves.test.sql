begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(20);

insert into auth.users (id) values
  ('01111111-1111-4111-8111-111111111111'),
  ('02222222-2222-4222-8222-222222222222');
insert into public.members (id, auth_user_id, name, email) values
  ('kari', '01111111-1111-4111-8111-111111111111', 'Test Kari', 'test-kari@example.test')
on conflict (id) do update set auth_user_id = excluded.auth_user_id;

set local role authenticated;
set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';
insert into public.tags (id, name) values ('test-outing-tag', 'outing tag');
select public.save_card('subject', 'test-outing-place',
  '{"name":"Living room","kind":"place"}', null, true);
select public.save_card('subject', 'test-outing-movie',
  '{"name":"Saturday film","kind":"movie","try_status":"want_to_try"}', null, true);
select public.save_card('subject', 'test-outing-failed-movie',
  '{"name":"Another film","kind":"movie","try_status":"want_to_try"}', null, true);

select lives_ok($$
  select public.save_outing('test-outing-zero',
    '{"title":"Movie night","status":"done","date":"2026-06-05","subject_id":"test-outing-movie","subject_name":"Saturday film","place_id":"test-outing-place"}',
    array['test-outing-tag'], '[]')
$$, 'A completed outing can be saved with zero reviews');
select results_eq($$
  select subject_id, place_id from public.events where id = 'test-outing-zero'
$$, $$values ('test-outing-movie'::text, 'test-outing-place'::text)$$,
  'The reviewed item and location are separate links');
select is((select try_status from public.subjects where id = 'test-outing-movie'),
  'tried', 'Saving a watchlist outing marks the selected title watched');

select lives_ok($$
  select public.save_outing('test-outing-two',
    '{"title":"Rewatch","status":"done","date":"2026-06-06","subject_id":"test-outing-movie"}',
    array['test-outing-tag'],
    '[{"id":"test-outing-kari","author_id":"kari","subject_id":"test-outing-movie","subject_name":"Saturday film","rating":5,"date":"2026-06-06","tag_ids":["test-outing-tag"]},
      {"id":"test-outing-emi","author_id":"emi","subject_id":"test-outing-movie","subject_name":"Saturday film","rating":4.5,"date":"2026-06-06"}]');
  select public.save_outing('test-outing-two',
    '{"title":"Rewatch","status":"done","date":"2026-06-06","subject_id":"test-outing-movie"}',
    array['test-outing-tag'],
    '[{"id":"test-outing-kari","author_id":"kari","subject_id":"test-outing-movie","subject_name":"Saturday film","rating":5,"date":"2026-06-06","tag_ids":["test-outing-tag"]},
      {"id":"test-outing-emi","author_id":"emi","subject_id":"test-outing-movie","subject_name":"Saturday film","rating":4.5,"date":"2026-06-06"}]')
$$, 'Retrying the same two-review save succeeds');
select results_eq($$
  select author_id, subject_id from public.reviews where event_id = 'test-outing-two' order by author_id
$$, $$values ('emi'::text, 'test-outing-movie'::text), ('kari'::text, 'test-outing-movie'::text)$$,
  'One rewatch has two separately attributed reviews after retry');
select is((select tag_id from public.entity_tags
  where entity_type = 'review' and entity_id = 'test-outing-kari'),
  'test-outing-tag', 'Review tags persist through retry');

select lives_ok($$
  select public.save_outing('test-outing-zero', null, null,
    '[{"id":"test-outing-later","author_id":"emi","subject_id":"test-outing-movie","subject_name":"Saturday film","rating":4,"date":"2026-06-05"}]')
$$, 'A review can be added later to an existing outing');
select is((select event_id from public.reviews where id = 'test-outing-later'),
  'test-outing-zero', 'The new review links to the original outing');

select throws_ok($$
  select public.save_outing('test-outing-failed',
    '{"title":"Failed save","status":"done","date":"2026-06-07","subject_id":"test-outing-failed-movie"}',
    null,
    '[{"id":"test-outing-failed-kari","author_id":"kari","subject_name":"Another film","subject_id":"test-outing-failed-movie","rating":5,"date":"2026-06-07"},
      {"id":"test-outing-failed-emi","author_id":"emi","subject_name":"Another film","subject_id":"test-outing-failed-movie","rating":1.2,"date":"2026-06-07"}]')
$$, '23514', null, 'A failed second review aborts the combined save');
select is((select count(*) from public.events where id = 'test-outing-failed'),
  0::bigint, 'A failed save leaves no memory');
select is((select count(*) from public.reviews where id = 'test-outing-failed-kari'),
  0::bigint, 'A failed save leaves no first review');
select is((select try_status from public.subjects where id = 'test-outing-failed-movie'),
  'want_to_try', 'A failed save leaves the movie in the watchlist');

select throws_ok($$
  select public.save_outing('test-outing-staged',
    '{"title":"Special dinner","status":"done","date":"2026-06-07","subject_id":"test-outing-staged-place","subject_name":"A new place","place_id":"test-outing-staged-place"}',
    null,
    '[{"id":"test-outing-staged-kari","author_id":"kari","subject_id":"test-outing-staged-place","subject_name":"A new place","rating":1.2,"date":"2026-06-07"}]',
    '{"id":"test-outing-staged-place","name":"A new place","kind":"place"}')
$$, '23514', null, 'An invalid review aborts new-item creation');
select is((select count(*) from public.subjects where id = 'test-outing-staged-place'),
  0::bigint, 'The failed save leaves no new catalog item');
select lives_ok($$
  select public.save_outing('test-outing-staged',
    '{"title":"Special dinner","status":"done","date":"2026-06-07","subject_id":"test-outing-staged-place","subject_name":"A new place","place_id":"test-outing-staged-place"}',
    null, '[]', '{"id":"test-outing-staged-place","name":"A new place","kind":"place"}');
  select public.save_outing('test-outing-staged',
    '{"title":"Special dinner","status":"done","date":"2026-06-07","subject_id":"test-outing-staged-place","subject_name":"A new place","place_id":"test-outing-staged-place"}',
    null, '[]', '{"id":"test-outing-staged-place","name":"A new place","kind":"place"}')
$$, 'Retrying a save with a new reusable place succeeds');
select results_eq($$
  select subject_id, place_id, subject_name from public.events where id = 'test-outing-staged'
$$, $$values ('test-outing-staged-place'::text, 'test-outing-staged-place'::text, 'A new place'::text)$$,
  'A new reusable place can be both the outing subject and location');

delete from public.subjects where id = 'test-outing-movie';
select results_eq($$
  select subject_id, place_id from public.events where id = 'test-outing-zero'
$$, $$values (null::text, 'test-outing-place'::text)$$,
  'Deleting the title clears its link while preserving the outing and its location');
select is((select subject_name from public.events where id = 'test-outing-zero'),
  'Saturday film', 'The subject name remains available after the reusable item is deleted');

select ok(not has_function_privilege('anon', 'public.save_outing(text,jsonb,text[],jsonb,jsonb)', 'execute'),
  'Anonymous callers cannot execute the save');
set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select throws_ok($$
  select public.save_outing('test-outing-denied',
    '{"title":"Denied","status":"done","date":"2026-06-05"}', null, '[]')
$$, '42501', null, 'The save requires a PairSpace member');

select * from finish();
rollback;
