begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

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
select public.save_card('subject', 'oi-film',
  '{"name":"Film","kind":"movie","try_status":"want_to_try"}', null, true);

select throws_ok($$
  select public.save_outing_items('oi-fail',
    '{"title":"Dinner","status":"done","date":"2026-06-06"}', null,
    '[{"subject_id":"oi-film","reviews":[]},
      {"subject_id":"oi-bad","subject":{"id":"oi-bad","name":"Soup","kind":"menu_item"},
       "reviews":[{"id":"oi-invalid","author_id":"kari","subject_id":"oi-bad","subject_name":"Soup","rating":1.2,"date":"2026-06-06"}]}]')
$$, '23514', null, 'A bad rating on the second item aborts the whole save');
select ok(not exists(select from events where id='oi-fail')
  and not exists(select from subjects where id='oi-bad')
  and (select try_status from subjects where id='oi-film')='want_to_try',
  'A failed save leaves no outing or new subject and preserves the watchlist');

select lives_ok($$
  do $retry$
  begin
    for i in 1..2 loop
      perform public.save_outing_items('oi-event',
        '{"title":"Dinner","status":"done","date":"2026-06-06","place_id":"oi-place"}', null,
        '[{"subject_id":"oi-place","subject":{"id":"oi-place","name":"Cafe","kind":"place"},
           "reviews":[{"id":"oi-r1","author_id":"kari","subject_id":"oi-place","subject_name":"Cafe","rating":4,"date":"2026-06-06"}]},
          {"subject_id":"oi-dish","subject":{"id":"oi-dish","name":"Soup","kind":"menu_item","parent_place_id":"oi-place"},
           "reviews":[{"id":"oi-r2","author_id":"kari","subject_id":"oi-dish","subject_name":"Soup","rating":5,"date":"2026-06-06"}]},
          {"subject_id":"oi-film","subject":null,"reviews":[]}]');
    end loop;
  end $retry$;
$$, 'One person can review multiple items and retry the same submission');
select results_eq($$select subject_id,subject_name from events where id='oi-event'$$,
  $$values ('oi-place'::text,'Cafe'::text)$$, 'First item is the primary event subject');
select results_eq($$select subject_id from event_items where event_id='oi-event' order by 1$$,
  $$values ('oi-dish'::text),('oi-film'::text)$$, 'Extra items persist exactly once, including an unreviewed item');
select results_eq($$select subject_id from reviews where event_id='oi-event' order by 1$$,
  $$values ('oi-dish'::text),('oi-place'::text)$$, 'Each review is linked to the correct item');
select is((select try_status from subjects where id='oi-film'), 'tried', 'Additional items leave the watchlist');
select throws_ok($$
  select public.save_outing_items('oi-event', null, null,
    '[{"subject_id":"oi-film","reviews":[{"id":"oi-r2","author_id":"kari","subject_id":"oi-film","subject_name":"Film"}]}]')
$$, '23505', null, 'A retry cannot reuse another item’s review ID');
select throws_ok($$
  select public.save_outing_items('oi-event',
    '{"title":"Dinner","status":"done","date":"2026-06-06"}', null,
    '[{"subject_id":"oi-stray","subject":{"id":"oi-stray","kind":"other","name":"Stray"},"reviews":[]}]')
$$, '23505', null, 'A retry cannot silently substitute another primary subject');
select ok(not exists(select from subjects where id='oi-stray'),
  'A rejected retry leaves no orphaned subject');

set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select lives_ok($$
  select public.save_outing_items('oi-event', null, null,
    '[{"subject_id":"oi-new","subject":{"id":"oi-new","kind":"other","name":"Book"},"reviews":[]},
      {"subject_id":null,"reviews":[{"id":"oi-r3","author_id":"emi","subject_name":"Snack","rating":4,"date":"2026-06-06"}]}]')
$$, 'The second member can add a new item and a free-text review to an existing event');
select ok(exists(select from event_items where event_id='oi-event' and subject_id='oi-new')
  and exists(select from events where id='oi-event' and subject_id='oi-place')
  and exists(select from reviews where id='oi-r3' and subject_id is null and subject_name='Snack'),
  'Appending items preserves the original primary and the free-text review');
select throws_ok($$
  select public.update_outing('oi-event', '{"title":"Changed"}', array['oi-missing-tag'], array['oi-new'])
$$, '23503', null, 'An invalid tag aborts the combined edit');
select ok(exists(select from events where id='oi-event' and title='Dinner')
  and exists(select from event_items where event_id='oi-event' and subject_id='oi-new'),
  'A failed edit preserves both fields and explicit links');
select public.update_outing('oi-event', '{"subject_id":"oi-film","subject_name":"Film"}', null, array['oi-dish']);
select ok(exists(select from events where id='oi-event' and subject_id='oi-film')
  and (select array_agg(subject_id) from event_items where event_id='oi-event') = array['oi-new']
  and exists(select from reviews where id='oi-r2' and event_id='oi-event' and subject_id='oi-dish'),
  'Editing removes only requested and redundant links, retaining reviews and later additions');
insert into event_items(event_id,subject_id) values ('oi-event','oi-dish');
delete from subjects where id='oi-dish';
select ok(not exists(select from event_items where subject_id='oi-dish')
  and exists(select from reviews where id='oi-r2' and subject_name='Soup' and subject_id is null),
  'Deleting a subject removes its link and keeps the review');
select ok(not has_function_privilege('anon','public.save_outing_items(text,jsonb,text[],jsonb)','execute')
  and not has_function_privilege('anon','public.update_outing(text,jsonb,text[],text[])','execute')
  and not has_table_privilege('anon','public.event_items','select'), 'Anonymous access is denied');
set local request.jwt.claim.sub = '03333333-3333-4333-8333-333333333333';
select is((select count(*) from event_items), 0::bigint, 'Nonmembers cannot read item links');
select throws_ok($$insert into event_items values ('oi-event','oi-place')$$,
  '42501', null, 'Nonmembers cannot add item links directly');
select throws_ok($$select public.save_outing_items('oi-event', null, null, '[{"subject_id":"oi-film","reviews":[]}]')$$,
  '42501', null, 'Nonmembers cannot save through the RPC');
select throws_ok($$select public.update_outing('oi-event', '{}', null, array['oi-new'])$$,
  '42501', null, 'Nonmembers cannot remove links through the edit RPC');
select * from finish();
rollback;
