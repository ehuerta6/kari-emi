-- Local-only mock seed data for Kari + Emi (never run against production!)
-- Used automatically by `supabase db reset` in local development / PR testing.

insert into public.members (id, name, email, short_bio) values
  ('kari', 'Kari', 'kari@kariemi.app', 'Always down for iced matcha, indie movies, and late-night tacos.'),
  ('emi', 'Emi', 'emi@kariemi.app', 'Specialty coffee nerd, spicy food fan, and quiet Sunday walker.')
on conflict (id) do update set
  name = excluded.name,
  short_bio = excluded.short_bio;

insert into public.tags (id, name) values
  ('tag-food', 'food'),
  ('tag-movies', 'movies'),
  ('tag-date-night', 'date-night'),
  ('tag-coffee', 'coffee'),
  ('tag-travel', 'travel'),
  ('tag-gifts', 'gifts')
on conflict (id) do nothing;

insert into public.subjects (id, name, kind, parent_place_id, location, notes, created_by, updated_by) values
  ('sub-taco-bell', 'Taco Bell', 'place', null, '214 Mesa Ave, Downtown', 'Our go-to late-night craving spot.', 'emi', 'emi'),
  ('sub-crunchwrap', 'Crunchwrap Supreme', 'menu_item', 'sub-taco-bell', null, 'Extra crunchy when ordered fresh.', 'kari', 'kari'),
  ('sub-cafe-nube', 'Cafe Nube', 'place', null, '480 Laurel St, Arts District', 'Quiet corner table by the window and solid oat matcha.', 'kari', 'kari'),
  ('sub-past-lives', 'Past Lives', 'movie', null, null, 'Watched on a rainy Friday night.', 'emi', 'emi')
on conflict (id) do nothing;

insert into public.events (id, title, status, date, starts_at, place_id, notes, created_by, updated_by) values
  ('evt-1', 'Sunday matcha & walk', 'pending', '2026-12-13', '2026-12-13T17:30:00Z', 'sub-cafe-nube', 'Bring our books and try the seasonal pastry.', 'kari', 'kari'),
  ('evt-2', 'Movie night at home', 'pending', '2026-12-18', null, null, 'Popcorn + pick something from our watchlist.', 'emi', 'emi'),
  ('evt-plan-someday', 'Try handmade ramen downtown', 'pending', null, null, null, 'Whenever we have a free evening.', 'kari', 'kari'),
  ('evt-3', 'Late-night Taco Bell run', 'done', '2026-11-29', '2026-11-30T04:15:00Z', 'sub-taco-bell', 'Split a box and rated the Crunchwrap right in the car.', 'emi', 'emi'),
  ('evt-4', 'Rainy Friday cinema', 'done', '2026-11-05', '2026-11-06T02:45:00Z', null, 'Talked about the ending for an hour afterward.', 'kari', 'kari')
on conflict (id) do nothing;

insert into public.reviews (id, author_id, subject_name, subject_id, event_id, rating, text, date, created_by, updated_by) values
  ('rev-1', 'kari', 'Crunchwrap Supreme', 'sub-crunchwrap', 'evt-3', 4.5, 'Still unbeaten at 9 PM. Extra sour cream makes it.', '2026-11-29', 'kari', 'kari'),
  ('rev-2', 'emi', 'Crunchwrap Supreme', 'sub-crunchwrap', 'evt-3', 4.0, 'Super crispy tonight, needs Diablo sauce though.', '2026-11-29', 'emi', 'emi'),
  ('rev-3', 'kari', 'Past Lives', 'sub-past-lives', 'evt-4', 5.0, 'Quiet, tender, and stayed with me all week.', '2026-11-05', 'kari', 'kari'),
  ('rev-4', 'emi', 'Cafe Nube', 'sub-cafe-nube', null, 4.5, 'Best cortado in the neighborhood and calm playlist.', '2026-10-12', 'emi', 'emi')
on conflict (id) do nothing;

insert into public.preferences (id, person_id, title, category, subject_id, subject_name, note, created_by, updated_by) values
  ('pref-1', 'kari', 'Iced matcha with oat milk', 'coffee', 'sub-cafe-nube', 'Cafe Nube', 'Light ice and just a tiny splash of vanilla.', 'kari', 'kari'),
  ('pref-2', 'emi', 'Extra Diablo sauce packets', 'food', 'sub-taco-bell', 'Taco Bell', 'Always grab at least three packets.', 'emi', 'emi')
on conflict (id) do nothing;

insert into public.wishlist (id, title, recipient_id, status, occasion, url, notes, created_by, updated_by) values
  ('wish-1', 'Handmade stoneware matcha bowl', 'kari', 'pending', 'Birthday', null, 'Warm cream or speckled clay glaze.', 'kari', 'kari'),
  ('wish-2', 'Gooseneck pour-over kettle', 'emi', 'pending', 'Anniversary', null, 'Matte black electric version.', 'emi', 'emi'),
  ('wish-3', 'Cozy linen throw blanket', 'kari', 'acquired', 'Housewarming', null, 'Already on the living room couch.', 'emi', 'emi')
on conflict (id) do nothing;

insert into public.entity_tags (entity_type, entity_id, tag_id) values
  ('event', 'evt-1', 'tag-coffee'),
  ('event', 'evt-1', 'tag-date-night'),
  ('event', 'evt-2', 'tag-movies'),
  ('event', 'evt-2', 'tag-date-night'),
  ('event', 'evt-3', 'tag-food'),
  ('event', 'evt-4', 'tag-movies'),
  ('review', 'rev-1', 'tag-food'),
  ('review', 'rev-2', 'tag-food'),
  ('review', 'rev-3', 'tag-movies'),
  ('review', 'rev-4', 'tag-coffee'),
  ('wishlist', 'wish-1', 'tag-gifts'),
  ('wishlist', 'wish-2', 'tag-gifts')
on conflict do nothing;
