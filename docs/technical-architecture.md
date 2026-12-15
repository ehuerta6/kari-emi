# Kari + Emi — Technical Architecture

- **Status:** Architecture for the deployed two-person Kari + Emi app. It runs on Vercel with Supabase Auth, PostgreSQL, and private Storage. Proposed future behavior remains labeled as such; hosted security and user-journey verification is ongoing.
- **Last updated:** 2026-12-14.

## Architecture

- **Frontend:** React + TypeScript + Vite as a responsive single-page application.
- **Personal appearance:** Theme, palette, font, surface, density, member-accent preference, and sidebar-collapse state are stored in browser `localStorage`, namespaced per member on each device. These preferences are not synchronized through Supabase.
- **Hosting:** Vercel static hosting. The user approved this recommendation and delegated setup details to engineering.
- **Backend and database:** Supabase Auth and PostgreSQL, with Row Level Security (RLS) on every exposed table.
- **Plan:** Supabase Free. The user accepts the possibility of pausing after a period of low activity and manually resuming the project from the dashboard.
- **Connectivity:** Online use only is approved. Current scope has no Realtime sync, offline cache, service worker, notifications, calendar integration, or custom backend/API.
- **Storage:** A private Supabase Storage bucket serves member avatars and event/catalog photos. Kari and Emi are the only authorized readers and writers.

React + Vite covers the private interactive UI without server rendering. PostgreSQL fits the relationships between events, reviews, subjects, preferences, and profiles. Next.js and Firestore are not selected because the product does not need public SEO pages, server rendering, or offline use.

## Authentication and access

- Only two pre-created accounts may access the application: Kari and Emi.
- Public registration and anonymous sign-in are disabled. Account creation/provisioning happens outside the application through the Supabase dashboard.
- Sign in with email and password. Password recovery uses an email link. Google Sign-In is out of scope.
- RLS authorizes access using the two fixed member IDs. Both members have shared CRUD over content; anonymous users and any third account have no access.
- The browser may contain only the Supabase project URL and publishable key. Service-role and other administrative secrets must never be included in client code, the repository, or public deployment configuration.
- RLS must validate ownership and links on writes so a client cannot forge `created_by`, the person a preference describes, a wishlist recipient, or a relationship to another space.

## Conceptual data model

These are domain concepts, not a final SQL schema:

- **PairSpace:** one fixed shared space with the two authorized member IDs.
- **Profile:** display information for an authenticated member; profile views are derived from linked records.
- **Event:** shared by both members; `pending` or `done`; editable date, optional time, optional place, author, and audit timestamps.
- **Subject:** reusable named content such as a movie, place, menu item, activity, or other thing. A menu item may reference its parent place.
- **Review:** author, required subject name, optional reusable subject link, optional event link, optional text, optional half-star rating, editable content date.
- **Preference:** person described, optional subject, preference value/note, editable content date.
- **WishlistItem:** recipient, author, description, optional occasion, editable content date, and `pending` or `acquired` state.
- **Tag + RecordTag:** shared labels and associations for filtering. Tags have no card color.

Every user-facing content card has an editable calendar date defaulting to the current local date. `created_at` and `updated_at` are separate system timestamps. Editing the visible date must not rewrite the audit timestamps. Timed events are stored as instants and displayed in the viewer's device timezone; all-day dates remain calendar dates without timezone conversion.

## Connected memories

- The main activity and venue remain on the event. Additional explicit links live in `event_items` with member-only row access. The `outing_subjects` invoker view combines these links with review subjects and removes duplicate IDs. The client loads explicit links separately so editing a memory never removes review history.
- `save_outing_items` calls `save_outing` per item in a single transaction. Stable IDs support retries. Photo uploads follow the commit and can be retried separately. `update_outing` edits the card and removes only requested or redundant extra links.
- Place references target a generated key available only on places. Photo paths are checked at creation and stay fixed when merging subjects. Apply `20261215045500_save_outing_items.sql` and then `20261215050000_outing_integrity.sql` before deploying this client.

## Data integrity and deletion

- Every content type supports basic create, read, update, and delete operations.
- A delete action asks once for confirmation and then deletes only the selected record.
- Links to a deleted record are cleared; related cards are not deleted as a side effect. A review retains its subject name as text if the reusable subject record is deleted.
- No archive state, trash, reference-based delete block, or cascade that removes other authored cards.
- Both members can edit all shared content. Preserve `created_by`; record `updated_by` and `updated_at`.
- **Proposed behavior:** concurrent changes use basic last-write-wins behavior; there is no live collaboration or conflict-resolution workflow.

## Security and operational constraints

- Enable RLS on every table exposed to the client and define explicit read/insert/update/delete policies.
- Validate that every member/person/subject/event/place relationship remains within the one fixed PairSpace.
- Verify permissions for both allowed accounts, anonymous sessions, and a third authenticated account. The two allowed accounts can read/write shared data; the others cannot.
- Supabase Free may pause a project after about a week of insufficient database activity. A paused project is unavailable until resumed in the Supabase dashboard. The user accepts this tradeoff; no paid plan is approved.
- Card writes and their tag updates run in one PostgreSQL transaction. Deleting a card removes its tag associations and clears optional links from other cards.

## Photo attachments, caching & data maintenance

- **Client-side photo compression (`src/lib/storage.ts`):** Uploaded avatars and entity photos (up to 3 per card in a private Supabase Storage bucket) are resized and compressed via HTML5 Canvas (`max 1600px`, JPEG quality `0.82`, skipping GIFs and falling back if the compressed result is larger) before upload. PostgreSQL records each attachment before upload and queues object cleanup on deletion.
- **Session caching & memoization (`src/lib/tmdb.ts`, `src/data/store.tsx`, `src/App.tsx`):** TMDB title searches use an in-memory 60-entry / 10-minute TTL cache. Signed Supabase Storage URLs are cached in memory for 40 minutes during the current page session and cleared on sign-out. `StoreContext.Provider` value and derived view collections in `App.tsx` are memoized with `useMemo`.
- **Atomic duplicate merge & JSON backup (`src/utils/duplicateMerge.ts`, `src/utils/exportBackup.ts`, `supabase/migrations/20261209191503_harden_duplicate_subject_merge.sql`):** `public.merge_duplicate_subjects(p_keep_id, p_drop_id)` runs atomically (`security invoker`, `set search_path = ''`, granted to `authenticated`) to repoint linked records, tags, locations, child items, and photo metadata while retaining existing Storage objects; incompatible types, cross-venue menu items, and merges exceeding three photos are rejected. The JSON backup embeds attachment/avatar image data and excludes transient signed URLs.

## Frontend modularity & routing conventions

- **App shell, hooks & form subcomponents:** `App.tsx` delegates theme persistence (`src/hooks/useTheme.ts`), toast notifications (`src/hooks/useToast.ts`), and accessible header menus (`src/components/AppHeader.tsx`), while `SubjectForm.tsx` delegates TMDB title search (`src/components/modals/TmdbTitleSearchField.tsx`) and multi-location editing (`src/components/modals/PlaceLocationsEditor.tsx`).
- **Per-entity detail views (`src/components/details/`):** `SubjectDetailView` acts as a thin dispatcher delegating to `PlaceDetailView`, `MovieDetailView`, `MenuItemDetailView`, and `GenericItemDetailView`, sharing common primitives (`DetailHeaderBanner`, `DetailReviewsSection`, `DetailPreferencesSection`, `DetailEventsSection`, `useSubjectDetailData`) from `DetailShared.tsx`.
- **Entity-scoped hash routing (`src/utils/hashRoute.ts`):** Routes map each entity kind to its own URL namespace (`#/places/:id`, `#/movies/:id`, `#/menu-items/:id`, `#/items/:id`). Deep links using legacy routes (such as `#/places/<menuItemId>`) are reconciled via `history.replaceState` to the canonical route.
- **Review-to-catalog linking (`src/utils/reviewLinking.ts`):** Centralizes normalized name matching, parent-place context resolution, exact-match lookup, and ID-based grouping. Name matches are suggestions until confirmed.
- **Global member theming (`src/utils/profileTheme.ts`, `src/components/MemberAvatar.tsx`, `src/components/modals/MemberSegmentedPicker.tsx`):** `getGlobalMemberVars(profiles)` injects `--member-kari-*` and `--member-emi-*` CSS custom properties on `.app-shell`, allowing avatars, review borders, pills, and segmented pickers to reflect live profile customization everywhere without duplicating style logic.

## Implementation verification

For each release, verify RLS by table and operation for both members, anonymous access, and a third account; verify relationship spoofing is rejected; exercise password reset; and run the product journeys in the [product specification](product-spec.md). Local CI covers migrations, two-member RLS, transactional card writes, and deletion behavior. Verify recovery email, account provisioning, and production deployment in the hosted environment. See the [setup instructions](../README.md#supabase-setup).

## Technical references

- [Supabase Auth users and administration](https://supabase.com/docs/guides/auth/users)
- [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [React: creating an app](https://react.dev/learn/creating-a-react-app)
- [React: building an app from scratch](https://react.dev/learn/build-a-react-app-from-scratch)
- [Vercel: deploying Vite](https://vercel.com/docs/frameworks/frontend/vite)
