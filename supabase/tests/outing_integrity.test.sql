begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users (id) values ('01111111-1111-4111-8111-111111111111');
insert into public.members (id, auth_user_id, name, email) values
  ('kari', '01111111-1111-4111-8111-111111111111', 'Test Kari', 'test-kari@example.test')
on conflict (id) do update set auth_user_id = excluded.auth_user_id;
set local role authenticated;
set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';

insert into public.subjects (id, name, kind, created_by, updated_by) values
  ('oi-place', 'Cafe', 'place', 'kari', 'kari'),
  ('oi-movie', 'Film', 'movie', 'kari', 'kari'),
  ('oi-review', 'Tea', 'menu_item', 'kari', 'kari'),
  ('oi-keep', 'Toast', 'menu_item', 'kari', 'kari'),
  ('oi-drop', 'Toast', 'menu_item', 'kari', 'kari');
insert into public.events (id, title, status, date, place_id, subject_id, created_by, updated_by) values
  ('oi-event', 'Day out', 'done', current_date, 'oi-place', 'oi-movie', 'kari', 'kari'),
  ('oi-primary-keep', 'Visit A', 'done', current_date, null, 'oi-keep', 'kari', 'kari'),
  ('oi-primary-drop', 'Visit B', 'done', current_date, null, 'oi-drop', 'kari', 'kari'),
  ('oi-other', 'Another day', 'done', current_date, null, null, 'kari', 'kari');
insert into public.reviews (id, author_id, subject_name, subject_id, event_id, created_by, updated_by) values
  ('oi-a', 'kari', 'Tea', 'oi-review', 'oi-event', 'kari', 'kari'),
  ('oi-b', 'kari', 'Film', 'oi-movie', 'oi-event', 'kari', 'kari');
insert into public.event_items (event_id, subject_id) values
  ('oi-primary-keep', 'oi-drop'), ('oi-primary-drop', 'oi-keep'),
  ('oi-event', 'oi-drop'), ('oi-other', 'oi-keep'), ('oi-other', 'oi-drop');

select throws_ok($$update public.events set place_id='oi-movie' where id='oi-event'$$,
  '23503', null, 'A movie cannot serve as an event venue');
select throws_ok($$update public.subjects set parent_place_id='oi-movie' where id='oi-review'$$,
  '23503', null, 'A movie cannot own menu items');
select throws_ok($$insert into public.place_locations (id, subject_id, address) values ('oi-loc','oi-movie','Test')$$,
  '23503', null, 'Only places can have locations');
select throws_ok($$update public.subjects set kind='other' where id='oi-place'$$,
  '23503', null, 'A referenced venue cannot change kind');
update public.subjects set parent_place_id='oi-place' where id='oi-review';
select throws_ok($$update public.subjects set kind='movie' where id='oi-review'$$,
  '23514', null, 'Changing the child kind must clear its parent');
select throws_ok($$insert into public.entity_photos (id,entity_type,entity_id,storage_path,created_by)
  values ('oi-bad','subject','oi-drop','subject/oi-keep/a.jpg','kari')$$,
  '23514', null, 'New reservations must match the owner path');
insert into public.entity_photos (id,entity_type,entity_id,storage_path,created_by)
  values ('oi-photo','subject','oi-drop','subject/oi-drop/a.jpg','kari');
select lives_ok($$select public.merge_duplicate_subjects('oi-keep','oi-drop')$$,
  'Merging reassigns photos and explicit event links');
select is((select storage_path from public.entity_photos where entity_id='oi-keep'),
  'subject/oi-drop/a.jpg', 'The original Storage key survives the merge');
select results_eq($$select subject_id from public.outing_subjects where event_id='oi-event' order by 1$$,
  $$values ('oi-keep'), ('oi-movie'), ('oi-place'), ('oi-review')$$,
  'Venue, primary subject, review and explicit item each appear once');
select is((select count(*) from public.event_items where event_id='oi-other'), 1::bigint,
  'Merging co-occurring items collapses duplicates');
select is((select count(*) from public.events where id in ('oi-primary-keep','oi-primary-drop')
           and subject_id='oi-keep'), 2::bigint, 'Both primary links resolve to the kept item');
select is((select count(*) from public.event_items where event_id in ('oi-primary-keep','oi-primary-drop')),
  0::bigint, 'Neither direction of a merge leaves the primary as an extra');
delete from public.subjects where id='oi-place';
select is((select place_id from public.events where id='oi-event'), null::text,
  'Venue deletion preserves the event');
select is((select parent_place_id from public.subjects where id='oi-review'), null::text,
  'Venue deletion preserves the child');
select ok(not has_table_privilege('anon','public.outing_subjects','SELECT'), 'Anonymous callers cannot read the view');
set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select is((select count(*) from public.outing_subjects), 0::bigint, 'Nonmembers cannot see outing links');
select * from finish();
rollback;
