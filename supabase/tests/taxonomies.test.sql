begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(11);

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
  insert into public.app_taxonomies (id, group_key, slug, label) values
    ('test-type', 'subject_kind', 'board_game', 'Board game'),
    ('test-category', 'preference_category', 'games', 'Games')
$$, 'Kari can create custom taxonomy entries');
select lives_ok($$
  insert into public.subjects (id, name, kind, created_by, updated_by)
  values ('test-game', 'Azul', 'board_game', 'kari', 'kari')
$$, 'A subject can use a custom type');
select lives_ok($$
  insert into public.preferences (id, person_id, title, category, created_by, updated_by)
  values ('test-pref', 'kari', 'Cooperative games', 'games', 'kari', 'kari')
$$, 'A preference can use a custom category');

set local request.jwt.claim.sub = '02222222-2222-4222-8222-222222222222';
select lives_ok($$
  update public.app_taxonomies set label = 'Tabletop games' where id = 'test-type'
$$, 'Emi can rename a type created by Kari');
select lives_ok($$
  select public.delete_taxonomy_with_fallback('test-type');
  select public.delete_taxonomy_with_fallback('test-category');
$$, 'Emi can delete the taxonomy entries while Kari is the last editor of their cards');
select results_eq($$
  select kind, created_by, updated_by from public.subjects where id = 'test-game'
$$, $$ values ('other', 'kari', 'emi') $$, 'The subject keeps its creator and records the new editor');
select results_eq($$
  select category, created_by, updated_by from public.preferences where id = 'test-pref'
$$, $$ values ('other', 'kari', 'emi') $$, 'The preference keeps its creator and records the new editor');
select is((select count(*) from public.app_taxonomies where id in ('test-type', 'test-category')),
  0::bigint, 'Both custom taxonomy entries are deleted');
select throws_ok($$
  select public.delete_taxonomy_with_fallback('tax-sub-menu-item')
$$, 'P0001', 'System types cannot be deleted', 'Menu item remains available to place-linked cards');
select throws_ok($$
  update public.app_taxonomies set is_system = false where id = 'tax-sub-menu-item'
$$, '42501', null, 'Members cannot remove built-in type protection');

set local request.jwt.claim.sub = '03333333-3333-4333-8333-333333333333';
select is((select count(*) from public.app_taxonomies), 0::bigint,
  'An authenticated non-member cannot read taxonomies');

select * from finish();
rollback;
