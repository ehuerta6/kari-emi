#!/usr/bin/env node
/**
 * Local JSON Mock Database seed/reset/stats tool for PR testing & local debugging.
 * Creates/resets `local-db/db.json` without touching any remote or production database.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const localDbDir = path.join(rootDir, 'local-db');
const dbPath = path.join(localDbDir, 'db.json');

const SEED_DATA = {
  meta: {
    environment: 'local-debug',
    seededAt: new Date().toISOString(),
    warning: 'Local mock database only. Never used in production.',
  },
  profiles: {
    kari: {
      id: 'kari',
      name: 'Kari',
      email: 'kari@kariemi.app',
      shortBio: 'Always down for iced matcha, indie movies, and late-night tacos.',
    },
    emi: {
      id: 'emi',
      name: 'Emi',
      email: 'emi@kariemi.app',
      shortBio: 'Specialty coffee nerd, spicy food fan, and quiet Sunday walker.',
    },
  },
  tags: [
    { id: 'tag-food', name: 'food' },
    { id: 'tag-movies', name: 'movies' },
    { id: 'tag-date-night', name: 'date-night' },
    { id: 'tag-coffee', name: 'coffee' },
    { id: 'tag-travel', name: 'travel' },
    { id: 'tag-gifts', name: 'gifts' },
  ],
  subjects: [
    {
      id: 'sub-taco-bell',
      name: 'Taco Bell',
      kind: 'place',
      location: '214 Mesa Ave, Downtown',
      notes: 'Our go-to late-night craving spot.',
      date: '2026-10-01',
      tagIds: ['tag-food'],
    },
    {
      id: 'sub-crunchwrap',
      name: 'Crunchwrap Supreme',
      kind: 'menu_item',
      parentPlaceId: 'sub-taco-bell',
      notes: 'Extra crunchy when ordered fresh.',
      date: '2026-10-01',
      tagIds: ['tag-food'],
    },
    {
      id: 'sub-cafe-nube',
      name: 'Cafe Nube',
      kind: 'place',
      location: '480 Laurel St, Arts District',
      notes: 'Quiet corner table by the window and solid oat matcha.',
      date: '2026-10-12',
      tagIds: ['tag-coffee'],
    },
    {
      id: 'sub-past-lives',
      name: 'Past Lives',
      kind: 'movie',
      notes: 'Watched on a rainy Friday night.',
      date: '2026-11-05',
      tagIds: ['tag-movies'],
    },
  ],
  events: [
    {
      id: 'evt-1',
      title: 'Sunday matcha & walk',
      status: 'pending',
      date: '2026-12-13',
      startsAt: '2026-12-13T17:30:00.000Z',
      placeId: 'sub-cafe-nube',
      notes: 'Bring our books and try the seasonal pastry.',
      tagIds: ['tag-coffee', 'tag-date-night'],
    },
    {
      id: 'evt-2',
      title: 'Movie night at home',
      status: 'pending',
      date: '2026-12-18',
      startsAt: '2026-12-19T03:00:00.000Z',
      notes: 'Popcorn + pick something from our watchlist.',
      tagIds: ['tag-movies', 'tag-date-night'],
    },
    {
      id: 'evt-3',
      title: 'Late-night Taco Bell run',
      status: 'done',
      date: '2026-11-29',
      startsAt: '2026-11-30T04:15:00.000Z',
      placeId: 'sub-taco-bell',
      notes: 'Split a box and rated the Crunchwrap right in the car.',
      tagIds: ['tag-food'],
    },
    {
      id: 'evt-4',
      title: 'Rainy Friday cinema',
      status: 'done',
      date: '2026-11-05',
      startsAt: '2026-11-06T02:45:00.000Z',
      notes: 'Talked about the ending for an hour afterward.',
      tagIds: ['tag-movies'],
    },
  ],
  reviews: [
    {
      id: 'rev-1',
      authorId: 'kari',
      subjectName: 'Crunchwrap Supreme',
      subjectId: 'sub-crunchwrap',
      eventId: 'evt-3',
      rating: 4.5,
      text: 'Still unbeaten at 9 PM. Extra sour cream makes it.',
      date: '2026-11-29',
      tagIds: ['tag-food'],
    },
    {
      id: 'rev-2',
      authorId: 'emi',
      subjectName: 'Crunchwrap Supreme',
      subjectId: 'sub-crunchwrap',
      eventId: 'evt-3',
      rating: 4.0,
      text: 'Super crispy tonight, needs Diablo sauce though.',
      date: '2026-11-29',
      tagIds: ['tag-food'],
    },
    {
      id: 'rev-3',
      authorId: 'kari',
      subjectName: 'Past Lives',
      subjectId: 'sub-past-lives',
      eventId: 'evt-4',
      rating: 5.0,
      text: 'Quiet, tender, and stayed with me all week.',
      date: '2026-11-05',
      tagIds: ['tag-movies'],
    },
  ],
  preferences: [
    {
      id: 'pref-1',
      personId: 'kari',
      title: 'Iced matcha with oat milk',
      subjectId: 'sub-cafe-nube',
      subjectName: 'Cafe Nube',
      note: 'Light ice and just a tiny splash of vanilla.',
      date: '2026-10-12',
      tagIds: ['tag-coffee'],
    },
    {
      id: 'pref-2',
      personId: 'emi',
      title: 'Extra Diablo sauce packets',
      subjectId: 'sub-taco-bell',
      subjectName: 'Taco Bell',
      note: 'Always grab at least three packets.',
      date: '2026-11-29',
      tagIds: ['tag-food'],
    },
  ],
  wishlist: [
    {
      id: 'wish-1',
      title: 'Handmade stoneware matcha bowl',
      recipientId: 'kari',
      status: 'pending',
      occasion: 'Birthday',
      notes: 'Warm cream or speckled clay glaze.',
      date: '2026-11-20',
      tagIds: ['tag-gifts'],
    },
    {
      id: 'wish-2',
      title: 'Gooseneck pour-over kettle',
      recipientId: 'emi',
      status: 'pending',
      occasion: 'Anniversary',
      notes: 'Matte black electric version.',
      date: '2026-11-22',
      tagIds: ['tag-gifts'],
    },
    {
      id: 'wish-3',
      title: 'Cozy linen throw blanket',
      recipientId: 'kari',
      status: 'acquired',
      occasion: 'Housewarming',
      notes: 'Already on the living room couch.',
      date: '2026-10-08',
      tagIds: ['tag-gifts'],
    },
  ],
};

const args = new Set(process.argv.slice(2));
const isReset = args.has('--reset');
const isStats = args.has('--stats');

fs.mkdirSync(localDbDir, { recursive: true });

if (isStats) {
  if (!fs.existsSync(dbPath)) {
    console.log('Local DB not initialized yet. Run `npm run db:seed` first.');
    process.exit(0);
  }
  const current = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  console.log('Local mock DB stats:', {
    path: path.relative(rootDir, dbPath),
    tags: current.tags?.length ?? 0,
    subjects: current.subjects?.length ?? 0,
    events: current.events?.length ?? 0,
    reviews: current.reviews?.length ?? 0,
    preferences: current.preferences?.length ?? 0,
    wishlist: current.wishlist?.length ?? 0,
  });
  process.exit(0);
}

if (fs.existsSync(dbPath) && !isReset) {
  console.log(`Local mock DB already exists at ${path.relative(rootDir, dbPath)}. Use --reset to overwrite.`);
  process.exit(0);
}

fs.writeFileSync(dbPath, `${JSON.stringify(SEED_DATA, null, 2)}\n`, 'utf8');
console.log(
  `${isReset ? 'Reset' : 'Seeded'} local mock DB at ${path.relative(rootDir, dbPath)} (${SEED_DATA.events.length} events, ${SEED_DATA.reviews.length} reviews, ${SEED_DATA.subjects.length} subjects).`
);
