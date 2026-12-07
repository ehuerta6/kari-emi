# Kari + Emi — Technical Architecture

- **Status:** Architecture for the two-person MVP. The feature branch includes the React app, Supabase integration, schema, and Vercel workflow. Hosted setup and verification are pending. Product and major stack choices are approved. Reversible defaults marked as proposed remain open.
- **Last updated:** 2026-12-06.

## Architecture

- **Frontend:** React + TypeScript + Vite as a responsive single-page application.
- **Hosting:** Vercel static hosting. The user approved this recommendation and delegated setup details to engineering.
- **Backend and database:** Supabase Auth and PostgreSQL, with Row Level Security (RLS) on every exposed table.
- **Plan:** Supabase Free. The user accepts the possibility of pausing after a period of low activity and manually resuming the project from the dashboard.
- **Connectivity:** Online use only is approved. **Proposed for the MVP:** no Realtime, offline cache, service worker, notifications, calendar integration, or custom backend/API.
- **Storage:** No file storage in the MVP because photos are out of scope.

React + Vite covers the private interactive UI without server rendering. PostgreSQL fits the relationships between events, reviews, subjects, preferences, and profiles. Next.js and Firestore are not selected because the MVP does not need public SEO pages, server rendering, or offline use.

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

## Photo attachments after the MVP

Events and subjects can hold up to three images in a private Supabase Storage bucket. PostgreSQL records each attachment before upload and queues object cleanup when an attachment or its card is deleted. The app retries queued cleanup after sign-in, a refresh, or the next deletion. Shared cards refresh when the app returns to view or reconnects.

## Implementation verification

Before launch, verify RLS by table and operation for both members, anonymous access, and a third account; verify relationship spoofing is rejected; exercise password reset; and run the product journeys in the [product specification](product-spec.md). Local CI covers the migration, two-member RLS, transactional card writes, and deletion behavior. Verify recovery email, account provisioning, and the Vercel deployment in the hosted environment. See the [setup instructions](../README.md#supabase-setup).

## Technical references

- [Supabase Auth users and administration](https://supabase.com/docs/guides/auth/users)
- [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [React: creating an app](https://react.dev/learn/creating-a-react-app)
- [React: building an app from scratch](https://react.dev/learn/build-a-react-app-from-scratch)
- [Vercel: deploying Vite](https://vercel.com/docs/frameworks/frontend/vite)
