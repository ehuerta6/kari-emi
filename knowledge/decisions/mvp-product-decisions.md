# Decision: MVP product behavior

- **Status:** Approved decisions. The feature branch implements the MVP. See the spec for open proposals and the launch checks.
- **Date:** 2026-12-06
- **Approval source:** The user's completed product questionnaire, clarification on universal CRUD, iterative MVP review, and security/spec compliance review.

## Durable decisions

- The product is for Kari and Emi only, authenticated via Supabase Auth (`public.members`), and both can view and edit shared content.
- No photos in the MVP. Chronological entities (`Reviews` and `done` `Events`) keep a required date; `pending` `Events` allow undated `"Someday"` ideas (auto-stamped with today's date when marked `done`); evergreen entities (`Preferences`, `Wishlist`, `Places & Things`) omit artificial dates.
- Events always include both members and use `pending` / `done`; deleting a pending event is how it is canceled. Timed events are stored as UTC instants (`starts_at timestamptz`) and displayed in each viewer's local timezone; all-day dates remain calendar dates without timezone conversion.
- Reviews support any named subject and half-star ratings from 1 to 5, without a combined couple rating. Proposal **P-12** (requiring review text or rating) remains unapproved and is not enforced.
- Profiles are derived from reviews, preferences (with lightweight categories), and wishlist records (with discreet `reserved` status hidden from the recipient), plus a compact shared-history strip linking to Timeline.
- The wishlist is shared (with optional external links); acquired items remain in history.
- Places support optional clickable location/address links and inline on-the-fly creation from combobox pickers.
- Tags filter content and support cascading rename (and automatic merge/deduplication on name collision) across every tagged card; cards use one fixed color (`#ffffff`).
- Navigation uses 5 primary tabs (`Home`, `Timeline`, `Places`, `Reviews`, `Kari & Emi`), with the shared **Manage** admin dashboard (`#/manage`) accessible from the header.
- **Timeline** is a unified chronological feed combining completed memories (`done` events), dated `subjects` (e.g., movies or places logged with a date), and standalone dated reviews.
- **Places** focuses on physical locations (`kind === 'place'`) with map links, visits, and nested menu items; **Reviews** provides a dedicated side-by-side comparison tab filterable by category (`Food & Drinks`, `Movies & Shows`, `Places`, `Other`) and surfaces unreviewed saved catalog items for 1-click rating.
- Every tab (`Home`, `Timeline`, `Places`, `Reviews`, `Kari & Emi`, `Manage`) renders a layout-matched shimmer loading skeleton while fetching or transitioning.
- All content has basic CRUD. Deleting one item requires single named confirmation (defaulting focus safely to **Cancel**) and does not cascade-delete other cards.
- The approved stack is React, TypeScript, Vite, Tailwind CSS v4, Vercel static hosting, and Supabase (Auth + PostgreSQL + RLS).

These decisions replace earlier proposals for photos, additional event states, tag-driven colors, shared timezone setup, and special archive/delete rules.

## Canonical source

See the [Product Specification](../../docs/product-spec.md) and [Technical Architecture](../../docs/technical-architecture.md) for the complete behavior, constraints, and acceptance criteria. UI implementation details live in [UI architecture and Tailwind CSS v4 design system](ui-architecture-and-tailwind.md).
