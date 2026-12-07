begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local storage.allow_delete_query = 'true';
select plan(12);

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
select lives_ok($$
  insert into storage.objects (bucket_id, name) values ('kari-emi-photos', 'avatar/kari/test.png')
$$, 'Kari can upload her avatar');
select results_eq($$
  update public.members set birthday = date '2000-02-29', phone_number = '+52 (123) 456-7890 ext. 5',
    short_bio = 'Weekend walks', avatar_url = 'avatar/kari/test.png'
  where id = 'kari' returning id
$$, $$ values ('kari'::text) $$, 'Kari can save her profile details');
select is_empty($$
  delete from storage.objects where name = 'avatar/kari/test.png' returning name
$$, 'The current avatar stays in storage while attached');

set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select results_eq($$
  select birthday, phone_number, short_bio, avatar_url from public.members where id = 'kari'
$$, $$ values (date '2000-02-29', '+52 (123) 456-7890 ext. 5'::text, 'Weekend walks'::text, 'avatar/kari/test.png'::text) $$,
  'Emi can read the saved details with their original formatting');
select is_empty($$
  update public.members set phone_number = null where id = 'kari' returning id
$$, 'The other member cannot edit those details');

set local request.jwt.claim.sub = '03333333-3333-4333-8333-333333333333';
select is_empty($$
  select birthday, phone_number from public.members
$$, 'An authenticated third account cannot see the profiles');

set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';
select results_eq($$
  update public.members set birthday = null, phone_number = null, avatar_url = null
  where id = 'kari' returning birthday, phone_number, avatar_url
$$, $$ values (null::date, null::text, null::text) $$, 'Kari can clear optional profile details');
select is((select count(*) from public.pending_photo_deletions where storage_path = 'avatar/kari/test.png'),
  1::bigint, 'Removing the avatar queues its physical file for cleanup');

set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select is_empty($$
  delete from storage.objects where name = 'avatar/kari/test.png' returning name
$$, 'Emi cannot delete even a detached avatar belonging to Kari');
select is_empty($$
  select storage_path from public.pending_photo_deletions where storage_path = 'avatar/kari/test.png'
$$, 'The other member does not process avatar cleanup');
select throws_ok($$
  update public.members set avatar_url = 'avatar/kari/test.png' where id = 'emi'
$$, '23514', null, 'A member can reference only an avatar path in their folder');

set local request.jwt.claim.sub = '01111111-1111-4111-8111-111111111111';
select results_eq($$
  delete from storage.objects where name = 'avatar/kari/test.png' returning name
$$, $$ values ('avatar/kari/test.png'::text) $$, 'Kari can delete the detached avatar');

select * from finish();
rollback;
