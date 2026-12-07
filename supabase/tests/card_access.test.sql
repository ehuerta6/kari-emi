begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

-- Isolated fixtures. The transaction rolls back the accounts and cards.
insert into auth.users (id) values
  ('01111111-1111-4111-8111-111111111111'),
  ('02222222-2222-4222-8222-222222222222'),
  ('03333333-3333-4333-8333-333333333333');

insert into public.members (id, auth_user_id, name, email) values
  ('kari', '01111111-1111-4111-8111-111111111111', 'Test Kari', 'test-kari@example.test'),
  ('emi', '02222222-2222-4222-8222-222222222222', 'Test Emi', 'test-emi@example.test')
on conflict (id) do update set auth_user_id = excluded.auth_user_id;

set local role authenticated;
set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';

select is((select count(*) from public.members), 2::bigint, 'Kari can read the members');
select lives_ok($$
  insert into public.tags (id, name) values ('test-tag', 'test-tag')
$$, 'Kari can create a tag');
select lives_ok($$
  select public.save_card('event', 'test-event', '{"title":"Test plan","status":"pending"}', array['test-tag'], true)
$$, 'Kari can save an event and its tag together');
select lives_ok($$
  select public.save_card('review', 'test-review', '{"author_id":"kari","event_id":"test-event","subject_name":"Test subject"}', array['test-tag'], true)
$$, 'A subject-only review is accepted while P-12 is open');
select throws_ok($$
  select public.save_card('event', 'test-event', '{"title":"Rejected title"}', array['missing-tag'])
$$, '23503', null, 'An invalid tag rejects the full save');
select is((select title from public.events where id = 'test-event'), 'Test plan', 'A rejected save preserves the existing card');
select is((select count(*) from public.entity_tags where entity_id = 'test-event'), 1::bigint, 'A rejected save preserves the existing tag');

set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select is((select created_by from public.events where id = 'test-event'), 'kari', 'Emi can read a card created by Kari');
select throws_ok($$
  update public.members set email = 'changed@example.test' where id = 'emi'
$$, 'P0001', null, 'A member cannot change their account identity');
select throws_ok($$
  update public.events set created_by = 'emi', updated_by = 'emi' where id = 'test-event'
$$, 'P0001', null, 'A member cannot change the creator on a shared card');
select throws_ok($$
  select public.save_card('event', 'test-event', '{"status":"done"}')
$$, '23514', null, 'Completing an undated event requires supplying a date');
select lives_ok($$
  select public.save_card('event', 'test-event', '{"status":"done","date":"2026-12-06"}')
$$, 'Emi can mark the shared event done with a date');
select is((select updated_by from public.events where id = 'test-event'), 'emi', 'The edit records Emi as the last editor');
delete from public.events where id = 'test-event';
select is((select count(*) from public.entity_tags where entity_id = 'test-event'), 0::bigint, 'Deleting the event clears only its tag associations');
select is((select event_id from public.reviews where id = 'test-review'), null::text, 'The linked review remains and its event link is cleared');

insert into public.tags (id, name) values ('test-tag-target', 'test-tag-target');
select is(
  public.rename_or_merge_tag('test-tag', 'test-tag-target'),
  'test-tag-target',
  'An existing tag name returns the surviving tag ID'
);
select is(
  (select tag_id from public.entity_tags where entity_id = 'test-review'),
  'test-tag-target',
  'Tag merges carry associations over to the surviving tag'
);
select is(
  (select count(*) from public.tags where id = 'test-tag'),
  0::bigint,
  'The merged source tag is removed'
);

set local request.jwt.claim.sub = '03333333-3333-4333-8333-333333333333';
select is((select count(*) from public.reviews), 0::bigint, 'A third account cannot see reviews');
select throws_ok($$
  select public.save_card('event', 'other-event', '{"title":"Test plan","status":"pending"}', null, true)
$$, 'P0001', null, 'A third account cannot save a shared card');
reset role;
set local role anon;
set local request.jwt.claim.sub = '';
select is((select count(*) from public.reviews), 0::bigint, 'An anonymous session cannot see reviews');

select * from finish();
rollback;
