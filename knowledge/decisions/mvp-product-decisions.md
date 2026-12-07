# Decision: MVP product behavior

- **Status:** Approved decisions. The feature branch implements the MVP. See the spec for open proposals and the launch checks.
- **Date:** 2026-12-06
- **Approval source:** The user's completed product questionnaire, clarification on universal CRUD, iterative MVP review, and security/spec compliance review.

## Durable decisions

- The product is for Kari and Emi only, authenticated via Supabase Auth (`public.members`), and both can view and edit shared content.
- No photos in the MVP. Every content card has an editable date that defaults to today.
- Events always include both members and use `pending` / `done`; deleting a pending event is how it is canceled. Timed events are stored as UTC instants (`starts_at timestamptz`) and displayed in each viewer's local timezone; all-day dates remain calendar dates without timezone conversion.
- Reviews support any named subject and half-star ratings from 1 to 5, without a combined couple rating. Proposal **P-12** (requiring review text or rating) remains unapproved and is not enforced.
- Profiles are derived from events, reviews, preferences, and wishlist records rather than duplicating content.
- The wishlist is shared (with optional external links); acquired items remain in history.
- Places support optional clickable location/address links.
- Tags filter content; cards use one fixed color (`#ffffff`).
- All content has basic CRUD. Deleting one item requires single named confirmation (defaulting focus safely to **Cancel**) and does not cascade-delete other cards.
- The approved stack is React, TypeScript, Vite, Tailwind CSS v4, Vercel static hosting, and Supabase (Auth + PostgreSQL + RLS).

These decisions replace earlier proposals for photos, additional event states, tag-driven colors, shared timezone setup, and special archive/delete rules.

## Canonical source

See the [Product Specification](../../docs/product-spec.md) and [Technical Architecture](../../docs/technical-architecture.md) for the complete behavior, constraints, and acceptance criteria. UI implementation details live in [UI architecture and Tailwind CSS v4 design system](ui-architecture-and-tailwind.md).
