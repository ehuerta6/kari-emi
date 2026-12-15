# Kari + Emi — Product Specification

- **Status:** Current product requirements for the deployed Kari + Emi app. Proposed decisions remain clearly labeled; hosted verification is ongoing.
- **Users:** Kari and Emi only.
- **Last updated:** 2026-12-14.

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
- Offline use.

### Proposed future exclusions

- Social features, chat, push notifications, calendar sync, recurring events, in-app mapping, and location tracking. Place records may still link out to Google Maps.
- Native mobile apps and imported movie or restaurant catalogs.
- Live collaborative editing. This remains a reversible technical default, not an explicit user decision.

## Functional requirements

The product includes:

- Timeline of completed events and a list of pending events.
- Reviews with a named subject, optional event link, optional text, and optional half-star rating.
- Preferences associated with Kari or Emi, optionally linked to a subject.
- A shared wishlist with a recipient and an acquired state.
- Reusable places, menu items, and other named subjects.
- Profiles derived from events, reviews, preferences, and wishlist records.
- Shared tags for classification and filtering.
- Member avatars and up to three private photos per event or catalog item.
- Duplicate catalog maintenance and portable JSON backups that include attached images.
- Basic CRUD for all content cards.

## Constraints

- The shared space has exactly two members. All content is visible and editable by both.
- The application requires an internet connection; offline use is excluded.
- Members can use custom profile avatars and attach up to three private photos to an event or catalog item.
- Proposed future exclusions are listed under Scope boundaries; reversible engineering defaults are identified in the Technical Architecture.

## User-visible behavior

### Cards and tags

- All content cards use a consistent layout with a title, type, date, tags, and available actions.
- Cards use one fixed color. Tags do not set card colors; they classify and filter cards.
- The card type determines which fields appear. Forms remain specific to the selected content type.
- Every content card has an editable date that defaults to the current local date. The system creation timestamp remains separate and does not change when the visible date is edited.
- Tags and derived profile views are metadata/views, not dated content cards.

### Events, plans, and timeline

- Every event is shared by Kari and Emi; there is no participant selector or individual event mode.
- Vocabulary is unified across views and forms: completed items (`done`) are called **Memories**, scheduled `pending` items are **Plans**, and undated `pending` items are **Ideas**.
- Home places a single quick-capture bar at the top of the Plans column with 1-tap date chips (**Someday**, **Today**, **Tomorrow**, plus a custom date picker) and an optional saved-place link, so either a scheduled Plan or a Someday Idea can be added in one Enter.
- Pending events are split into two sections below the quick-capture bar:
  - **Plans** (top): scheduled pending events ordered chronologically.
  - **Ideas** (below): undated pending events ("Someday" ideas) ordered newest first.
- Giving an idea a date promotes it into **Plans**. Marking either a plan or an idea done moves the same card to the Timeline (undated ideas default to today) and offers a toast action to add reviews.
- Canceling a plan or idea means deleting that event.
- Dates and times are displayed in the viewing device's local timezone. All-day events retain their calendar date without timezone conversion.

A memory can include several catalog items, including stops without ratings. Choose or create each item once and optionally add both people’s reviews. A dish can belong to a different place from the main stop. Unchecking an additional item in the editor preserves its catalog entry and any reviews. Reviewed items still appear through their reviews.

### Reviews, subjects, and duplicate prevention

- A review belongs to one author and must name what it reviews. The subject can be any named thing and can be reused.
- Writing a review supports optional **inline partner rating** (*Add [partner]'s rating*) and an optional **Also save as a Memory** toggle (with optional title and photos), so logging a movie or meal review does not require opening a separate memory flow.
- **Catalog linking & duplicate prevention:**
  - Typing a subject name in the review form that matches an existing catalog item displays a 1-click **Link to...** banner (showing parent place context when multiple menu items share a name).
  - Creating a new catalog item whose name matches an existing item of the same kind displays a non-blocking duplicate warning (and prompts setting a parent place for menu items at different venues).
  - Side-by-side reviews suggest matching catalog items. A name alone never establishes a link. Unlinked reviews stay separate across outings.
- When writing a new review for a subject the **same author** has already reviewed, the form shows a non-blocking warning and offers to edit the existing review instead, while still allowing saving anyway (e.g. for a rewatch or revisit).
- Picking a saved subject or linked event in the review form automatically fills the review date from that subject or event unless the user has already edited the date manually.
- Review text and rating are optional fields. Ratings use a 1-to-5-star scale in half-star increments. Reviews do not produce a combined couple rating.
- A review's subject name remains visible if its reusable subject record is deleted; only the reusable link is removed.

### Member identity, preferences, wishlist, and profiles

- Each member's custom accent color, banner color, and avatar (photo or monogram) propagate globally across the header, Home greeting, Timeline, Reviews, Places, Movies, Profiles, Admin, and form member pickers (`MemberSegmentedPicker`).
- All forms that choose Kari or Emi (Review, Quick Review, Preference, Wishlist) use the same 1-tap segmented picker with member avatars and colors.
- A preference identifies whose preference it is; its author and the person it describes are distinct.
- A wishlist item identifies its recipient and who added it. Wishlist items can be marked reserved or acquired and remain visible in the recipient's profile/history.
- Profiles are views of shared records showing preferences, reviews, wishlist items, couple highlights, and a discrete link to **Manage** (tags, types, and data).

### Navigation, detail pages, and search

- Primary navigation has 6 content tabs (`Home`, `Timeline`, `Album`, `Places`, `Movies`, `Reviews`) in a collapsible sidebar, a 5-action `+ Add` menu (`Log memory`, `Review`, `Plan / Idea`, `Place`, `Movie / Show`), global search (`Cmd/Ctrl + K`), theme toggle, appearance settings, and the `Kari & Emi` profile control. The sidebar collapses with `[` and navigation switches are instant (no artificial transition skeleton delay).
- Appearance settings are personal to the signed-in member on the current device. Each member can choose light/dark mode, a color palette, typography, card surface, density, whether their profile accent colors active controls, and the saved sidebar state.
- **Album** (`#/album`; the older `#/photos` link still opens it) is a scrolling photo album of event and catalog-item photos. Months with photos or with completed memories, plus the current month, are stacked newest first as calendars with square day tiles; a month list (a sticky side rail on desktop, a horizontal chip row on phones) shows per-month photo counts, highlights the month in view, and jumps to a month. A day with photos shows its first photo with the day number and a count when there are more. A day with a completed memory but no photos shows a small dot. Event photos use the event's local calendar date; catalog-item photos use the subject date, falling back to the photo or subject creation date. Tapping a photo or dot day opens a sheet grouped by memory or subject, listing photo-less memories for that day, with links to the associated memory or place and earlier/later navigation. Tapping an empty day starts a memory dated to that day, and tapping a photo opens an in-app lightbox.
- Reviews filters sit in a compact toolbar: category chips, a 1-tap `Missing mine` pill, comparison selector, and sorting by recency, highest rating, or largest rating split.
- Places cards include a 1-click **Maps** button (opening the primary saved location directly in Google Maps) and an automatic area/zone filter chip row whenever two or more distinct branch labels exist.
- Profiles include 1-line inline quick-add bars at the top of both **Likes & Cheat Sheet** and **Wishlist** so notes and gift ideas can be added with Enter without opening the full modal.
- Manage (`AdminDashboard`) includes a **Data Tools** (`maintenance`) section to detect and merge duplicate subjects (respecting distinct parent places for menu items) and download a portable JSON backup of all shared data.
- Each entity type has its own dedicated detail route and view (`#/places/:id`, `#/movies/:id`, `#/menu-items/:id`, `#/items/:id`), showing only sections relevant to that entity. Empty optional sections (preferences, memories, or menu items with 0 entries) are hidden in favor of a subtle inline action bar at the bottom.
- Global search (`Cmd/Ctrl + K`) navigates directly to `Timeline` for dated memories and to the entity detail page for linked reviews, opening the editor only for unlinked reviews or pending plans.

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

The approved stack and proposed technical defaults are described in the [Technical Architecture](technical-architecture.md). See the architecture for current implementation and operational checks.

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
13. Profile avatars and event/catalog photos are private, retain their data when duplicate subjects are merged, and appear in portable JSON backups. Subject merges preserve the three-photo limit and reject incompatible types or menu items from different places.

## Verification

Verify each content type's CRUD; event state transitions; date editing and timezone display; review/subject/event links; wishlist acquisition; profile views; photo upload, access, deletion, backup, and merge behavior; and responsive use of the six named views. Verify database access for both members, anonymous sessions, and a third authenticated account. The repository includes application unit tests and local database checks. Verify complete hosted journeys in the deployed environment.

## Open decisions

- **P-12 — Proposed:** require either review text or a rating before saving, to prevent empty reviews. The subject remains required. This is a small validation choice; the user asked to avoid unnecessary product questions. Approve this default or remove the restriction as part of final spec approval.

## Review status

The product and architecture have been reviewed against the deployed behavior. P-12 and other items labeled **Proposed** remain open until explicitly approved.
