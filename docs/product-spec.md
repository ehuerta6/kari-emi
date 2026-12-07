# Kari + Emi — MVP Product Specification

- **Status:** MVP requirements. The app is implemented on the feature branch. Final approval of the draft proposals and hosted verification are pending.
- **Users:** Kari and Emi only.
- **Last updated:** 2026-12-06.

## Problem

Plans, reviews, preferences, wishlists, and shared memories are scattered across notes and tables. Kari and Emi want one private place to organize plans, remember what they did, and connect reviews and preferences to the people and subjects they describe.

## Goals

- Keep a shared timeline of completed events and a simple list of pending plans.
- Let both people save or edit a card quickly.
- Connect reviews, preferences, wishlist items, places, and menu items to people and reusable subjects.
- Show each person's reviews and preferences on their profile without duplicating records.
- Use one consistent card design; tags help search and filter.

## Scope boundaries

### Confirmed exclusions

- More than two members, public registration, or public profiles.
- Points and rewards.
- Photos in the MVP.
- Offline use.

### Proposed exclusions for the first release

- Social features, chat, push notifications, calendar sync, recurring events, maps, and location tracking.
- Native mobile apps and imported movie or restaurant catalogs.
- Live collaborative editing. This remains a reversible technical default, not an explicit user decision.

## Functional requirements

The MVP includes:

- Timeline of completed events and a list of pending events.
- Reviews with a named subject, optional event link, optional text, and optional half-star rating.
- Preferences associated with Kari or Emi, optionally linked to a subject.
- A shared wishlist with a recipient and an acquired state.
- Reusable places, menu items, and other named subjects.
- Profiles derived from events, reviews, preferences, and wishlist records.
- Shared tags for classification and filtering.
- Basic CRUD for all content cards.

## Constraints

- The shared space has exactly two members. All content is visible and editable by both.
- The application requires an internet connection; offline use is excluded.
- No photos are included in the MVP.
- Proposed first-release exclusions are listed under Scope boundaries; reversible engineering defaults are identified in the Technical Architecture.

## User-visible behavior

### Cards and tags

- All content cards use a consistent layout with a title, type, date, tags, and available actions.
- Cards use one fixed color. Tags do not set card colors; they classify and filter cards.
- The card type determines which fields appear. Forms remain specific to the selected content type.
- Every content card has an editable date that defaults to the current local date. The system creation timestamp remains separate and does not change when the visible date is edited.
- Tags and derived profile views are metadata/views, not dated content cards.

### Events and timeline

- Every event is shared by Kari and Emi; there is no participant selector or individual event mode.
- An event has one of two states: `pending` or `done`.
- Pending events are split into two sections in the Plans column (with visual spacing between them):
  - **Scheduled plans** (top): pending events that have a date (and optional time), ordered chronologically.
  - **Ideas** (below): undated pending events ("Someday" ideas) that Kari and Emi want to do eventually, ordered newest first.
- Giving an idea a date promotes it into **Scheduled plans**. Dates and optional times can be changed at any time.
- Marking either a scheduled plan or an idea done moves the same card to the Timeline; it does not create a duplicate. If an undated idea is marked done, its date defaults to today. The editable event date determines its timeline position.
- Canceling a pending plan or idea means deleting that event.
- Dates and times are displayed in the viewing device's local timezone. All-day events retain their calendar date without timezone conversion.

### Reviews and subjects

- A review belongs to one author and must name what it reviews. The subject can be any named thing and can be reused.
- A review may link to an event. Each person can write their own review of the same subject or event.
- When writing a new review for a subject the **same author** has already reviewed, the form shows a non-blocking warning and offers to edit the existing review instead, while still allowing saving anyway (e.g. for a rewatch or revisit). No warning is shown when only the other person has reviewed that subject.
- Picking a saved subject or linked event in the review form automatically fills the review date from that subject or event unless the user has already edited the date manually.
- Review text and rating are optional fields. Ratings use a 1-to-5-star scale in half-star increments.
- A review's subject name remains visible if its reusable subject record is deleted; only the reusable link is removed.
- A review does not produce a combined couple rating.

### Preferences, wishlist, and profiles

- A preference identifies whose preference it is; its author and the person it describes are distinct.
- A wishlist item identifies its recipient and who added it. Both members can see and edit every item; there are no private surprise items.
- Wishlist items can be marked acquired and remain visible in the recipient's profile/history.
- Profiles are views of shared records. They show a person's preferences, reviews they authored, wishlist items for them, and shared events.

### Places, menu items, and tags

- A place can be reused across events and reviews. A menu item can be associated with its place.
- Add only places, menu items, or other subjects worth remembering; there is no imported catalog.
- Both members share tags. Tags only classify and filter; deleting a tag removes its associations and does not delete cards.

### Shared editing and CRUD

- Both members can create, read, edit, and delete all content. The creator and most recent editor remain visible.
- Deleting any card requires one confirmation naming that card. After confirmation, only the selected card is deleted; other cards remain and links to the deleted card are cleared.
- Deleting a reusable subject removes its reusable link from reviews, while each review keeps the subject name as text.
- There is no archive state, trash, reference-based delete block, or cascading deletion of other cards.
- **Proposed technical default:** edits use basic last-write-wins behavior; there is no live synchronization or conflict-resolution flow.

## Main workflows

### Plan to memory

1. Create a pending event—either as a scheduled plan with a date, or as an undated idea ("Someday").
2. Both members can view or edit scheduled plans and ideas in separate sections of the Plans column, and promote an idea to a scheduled plan by giving it a date.
3. After the outing, mark either the scheduled plan or the idea done and adjust its date if needed (undated ideas default to today).
4. The event appears once in the Timeline under its saved date.
5. Either person can create a review of the movie, place, menu item, or other named subject and link it to the event.

### Place and menu item

1. Create or reuse a place such as Taco Bell.
2. Link the outing to that place.
3. Create a menu item only if it is useful to remember, and associate it with the place.
4. Link reviews and preferences to the relevant subject.

## Edge cases

- A completed event uses its editable event date; correcting the date does not change when the record was created.
- Deleting a pending event removes that event, leaves its reviews, and clears their event links.
- Deleting a reusable subject leaves the subject's name on existing reviews and removes the reusable link.
- An acquired wishlist item remains visible in history.
- All-day dates remain calendar dates when users view them from devices in different timezones.

## Implementation decisions

The approved stack and proposed technical defaults are described in the [Technical Architecture](technical-architecture.md). See the architecture for the current implementation and launch checks.

## Acceptance criteria

1. A member can create a pending event as a scheduled plan (with a date and optional time) or as an undated idea, and turn an idea into a scheduled plan by giving it a date.
2. Marking either a scheduled plan or an idea done moves the same card to the Timeline under its saved date (or today if previously undated).
3. Every event is shared by both members; there is no participant control.
4. Deleting a pending event requires confirmation, removes only that event, and leaves linked reviews with their event link cleared.
5. A reusable named subject can be selected for a review; deleting that subject leaves the review's saved subject name visible.
6. A rating supports values from 1 to 5 in half-star increments.
7. Wishlist items are shared, identify recipient and author, and remain in history after being marked acquired.
8. Tags filter cards and do not change their fixed color.
9. Each content type supports basic CRUD by both members. Delete asks for one confirmation and does not delete other cards.
10. Events, reviews, preferences, wishlist items, places, menu items, and reusable subjects have editable dates defaulting to the current local date; editing a date does not alter the creation timestamp.
11. Anonymous sessions and third accounts cannot read or change shared data. Password recovery is sent by email.
12. Timeline, Plans, Reviews, Profiles, and subject details are usable on phone and desktop without horizontal overflow hiding actions.

## Verification

After implementation, verify each content type's CRUD; event state transitions; date editing and timezone display; review/subject/event links; wishlist acquisition; profile views; and responsive use of the five named views. Verify database access for both members, anonymous sessions, and a third authenticated account. The repository includes application unit tests and local database checks. Verify the complete hosted journeys before launch.

## Open decisions

- **P-12 — Proposed:** require either review text or a rating before saving, to prevent empty reviews. The subject remains required. This is a small validation choice; the user asked to avoid unnecessary product questions. Approve this default or remove the restriction as part of final spec approval.

## Review status

The preceding Spanish design underwent independent product, security/architecture, specification, and implementation-readiness reviews. Their findings were reconciled in this English version. The English consolidation itself has not received a new independent review. P-12 and the exclusions/defaults labeled **Proposed** remain subject to final spec approval.
