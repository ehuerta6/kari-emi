# Shared memories and plans — MVP system design

**Status:** DRAFT — product scope is taking shape; the data model and technology recommendations remain proposals for review.  
**Last updated:** 2026-12-06  
**Stage:** system design only; no application code has been approved or written.

## Product intent

Create a private shared space for two people to save what they like, what they want, what they plan, and what they have experienced together. It should feel like a living scrapbook that is useful before and after an activity, rather than a relationship scorecard.

## Goals

- Capture an everyday moment or idea in a few seconds.
- Schedule an idea as a future activity and later turn that same plan into a memory.
- Keep reviews, preferences, wishlists, places, and menu items connected to people and experiences.
- Let each person browse a profile that gathers information linked to them.
- Make the interface consistent and easy to scan through reusable cards and color-coded tags.

## MVP scope

- A private shared space for two members, with individual profiles.
- Create, read, update, and delete supported records.
- Shared cards for events, reviews, preferences, wishlist items, places, and catalog items such as menu items.
- Custom tags with a user-selected color; cards can carry multiple tags.
- An event planner and chronological history. Events can be unscheduled ideas, scheduled, or completed.
- A dedicated reviews area. A review has an author and a subject (movie, restaurant, menu item, or other place/thing); it may also link to the event where the experience happened.
- Place records that can be reused across events and reviews. A place may link to catalog items such as favorite menu choices.
- Personal preferences linked to the person they describe and, where useful, to a place or catalog item.
- Wishlist items linked to the person they are for and optionally to an occasion.
- Profile views assembled from the records linked to that person: preferences, wishlist, reviews written, and events they participate in.

## Out of scope for MVP

- Points, rankings, or rewards for affection or participation.
- Public profiles, social discovery, or sharing outside the two-person space.
- Automatic location tracking, recurring event automation, or required posting streaks.
- Native mobile apps. Start with a responsive web experience.

## Card and tag behavior

**User direction:** cards should have a consistent appearance; tags categorize them and influence their color. This behavior is included in the intended MVP scope.

**Design proposal:** use one reusable card presentation, while keeping different record types structured separately underneath. Tags answer “what is this about?” (for example, `food`, `movies`, `likes`, or `wishlist`) and supply color. Record type and fields answer “what can I do with it?” A scheduled event needs a date and status; a review needs an author, subject, rating, and text; a preference needs the person it describes and the item it refers to.

When a card has multiple tags, show all tag chips and use one designated primary tag for its tint. Dates and event status should remain visible independently of tag color, so meaning does not depend on color alone.

This preserves a uniform visual system without forcing every kind of information into a single record with many unrelated optional fields. The internal data model is a proposal and needs approval.

## Main flows

### Save and schedule an idea

1. A member creates an event card such as “Go see a movie.”
2. It may start as an idea without a date, or be scheduled with a date and time.
3. The upcoming view shows scheduled events in date order.
4. After the activity, a member marks the event completed and can add photos or link a review.
5. The same event appears in the chronological history; it is not copied into a separate memory.

### Review an experience

1. A member creates a review with a rating and short text.
2. They link it to a movie, place, menu item, or other subject.
3. If the review describes a specific outing, it can also link to that event.
4. The review appears in the reviews area and in relevant subject/person views.

### Browse a person’s profile

1. A member opens Karina’s or Emi’s profile.
2. The profile gathers records about that person: preferences and wishlist items, plus records they authored such as reviews.
3. Events show participants separately from the person who created or edited the record.

## Conceptual domain model

- **Shared space:** contains the two members and all shared records.
- **Person:** a member/profile; distinguish the author of a record from the person it describes or is intended for.
- **Event:** activity with optional scheduled date/time, participants, place, and lifecycle state (`idea`, `scheduled`, `completed`).
- **Review:** authored opinion about a subject, optionally linked to an event.
- **Place and catalog item:** reusable subjects such as Taco Bell and an item from its menu.
- **Preference:** a person’s like/dislike connected to a subject when applicable.
- **Wishlist item:** something wanted by a person, optionally tied to an occasion.
- **Tag:** shared label with name and color; connected to records for filtering and display.

The profile is a view over linked records, not a second copy of the same data. Author, subject/owner, event participants, and event location are distinct relationships.

## Privacy and access

- The space is private and limited to its two members.
- No public profile or automatic location capture.
- Both people can browse shared content; each record keeps its author and target person clear.
- Deletions should be explicit and recoverability/retention behavior must be decided before implementation.
- Photo storage, invitations, account recovery, and what happens if one member leaves the space still need detailed design.

## Architecture proposals

### Proposed: React web app + Supabase

Use a responsive React web client, Supabase Auth for sign-in, PostgreSQL for connected records, and private Supabase Storage for photos. Realtime updates can be postponed until they provide clear value. This fits the connected model of people, events, places, reviews, preferences, wishlist items, and tags.

Security depends on explicitly designed and checked database and storage policies; the service does not infer the private two-person relationship automatically. Supabase documents row-level security and policies for private storage: [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Storage access control](https://supabase.com/docs/guides/storage/security/access-control), [Auth architecture](https://supabase.com/docs/guides/auth/architecture).

### Alternative: React + Firebase

Firebase Auth, Cloud Firestore, and Storage can support this product. Its document model and web offline persistence may be attractive if offline-first behavior becomes important. It adds a separate security-rules model that must be deliberately configured and reviewed. [Firestore data model](https://firebase.google.com/docs/firestore/data-model), [offline access](https://firebase.google.com/docs/firestore/manage-data/enable-offline), [Security Rules](https://firebase.google.com/docs/rules/).

### Frontend choice

React is the proposed UI layer because the product has interactive lists, filters, and forms. Next.js remains an option if server-rendered/public pages or server-specific behavior become real needs; those are not in the current scope. A static HTML mockup could help explore appearance, but would not provide the shared, persistent product by itself. [React app guidance](https://react.dev/learn/build-a-react-app-from-scratch), [Next.js deployment options](https://nextjs.org/docs/app/getting-started/deploying).

## Decisions and open questions

| ID | Decision | Status | Rationale / next step |
| --- | --- | --- | --- |
| P-01 | Include events/planning, reviews, preferences, wishlists, places, and menu items in MVP scope. | User-directed | Captured from the design conversation on 2026-12-06. |
| P-02 | No points or affection rewards. | User-directed | Avoid turning spontaneous affection into a score. |
| P-03 | Use consistent cards with color-coded tags. | User-directed | Tags should categorize and visually distinguish records. Decide primary-tag behavior and accessible color treatment during UI design. |
| A-01 | Keep typed records behind the shared card presentation. | Proposed | Supports type-specific fields and behavior while keeping the UI uniform. Needs user approval. |
| A-02 | Use React + Supabase for the first implementation. | Proposed | Relational records and private shared access appear to fit; confirm this architecture before implementation. |
| Q-01 | How are two members invited, authenticated, and recovered if locked out? | Unresolved | Affects private access and setup flow. |
| Q-02 | Can either member edit/delete any shared record, or only records they authored? | Unresolved | Affects permissions and recovery behavior. |
| Q-03 | What should deletion do for linked reviews, events, places, and photos? | Unresolved | Needs a clear data-integrity and retention rule. |
| Q-04 | Is offline use required? | Unresolved | Could change the Supabase/Firebase tradeoff. |

## Readiness

**DRAFT; not implementation-ready.** The product scope is sufficiently clear to establish the repository and continue documenting. The typed-record model and technology choice remain proposals, and privacy, access, and deletion behavior need resolution before implementation.

## Research references

Technology guidance was checked against official documentation on 2026-12-06. These sources support capability comparisons, not approval of an architecture:

- [Supabase Auth architecture](https://supabase.com/docs/guides/auth/architecture)
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Firestore data model](https://firebase.google.com/docs/firestore/data-model)
- [Firestore offline access](https://firebase.google.com/docs/firestore/manage-data/enable-offline)
- [Firebase Security Rules](https://firebase.google.com/docs/rules/)
- [React app guidance](https://react.dev/learn/build-a-react-app-from-scratch)
- [Next.js deployment options](https://nextjs.org/docs/app/getting-started/deploying)
