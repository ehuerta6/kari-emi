# Decision: MVP product behavior

- **Status:** Approved future product decisions; not implemented.
- **Date:** 2026-12-06
- **Approval source:** The user's completed product questionnaire and subsequent clarification on universal CRUD.

## Durable decisions

- The product is for Kari and Emi only, and both can view and edit shared content.
- No photos in the MVP. Every content card has an editable date that defaults to today.
- Events always include both members and use `pending` / `done`; deleting a pending event is how it is canceled.
- Reviews support any named subject and half-star ratings from 1 to 5.
- The wishlist is shared; acquired items remain in history.
- Tags filter content; cards use one fixed color.
- All content has basic CRUD. Deleting one item requires confirmation and does not delete other cards.
- The approved stack is React, TypeScript, Vite, Vercel, and Supabase.

These decisions replace earlier proposals for photos, additional event states, tag-driven colors, shared timezone setup, and special archive/delete rules.

## Canonical source

See the [Product Specification](../../docs/product-spec.md) and [Technical Architecture](../../docs/technical-architecture.md) for the complete behavior, constraints, and acceptance criteria. Review status and the remaining proposal are recorded in the Product Specification.
