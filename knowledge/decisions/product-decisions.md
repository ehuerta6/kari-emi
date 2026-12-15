# Decision: Product behavior

- **Status:** Approved and deployed.
- **Date:** 2026-12-09
- **Approval source:** The user's product decisions and follow-up instructions, including confirmation that avatars and photos are part of the live system.

## Decision

- Kari and Emi use one private shared space. Both authenticated members can read and edit its shared records.
- The product includes profile avatars and up to three private photos per event or catalog item.
- The product behavior, workflows, data privacy, deletion rules, and remaining proposals are maintained in the [Product Specification](../../docs/product-spec.md). This note records the durable approved direction without duplicating the specification.
- The deployed architecture and access-control requirements are maintained in the [Technical Architecture](../../docs/technical-architecture.md).
- P-12 remains a proposal and is not enforced unless separately approved.

## Rationale

The app is a private shared space for two people, with records and media that make their plans and memories useful over time. The product needs restricted access, reusable relationships between records, and portable access to its data.

## Consequences

- Photo attachments and avatars stay in the private Storage bucket and remain available to both authorized members.
- JSON backups include image data so they do not depend on the original Storage bucket.
- Product and architecture changes must preserve the distinction between approved behavior and open proposals.

## Connected memories

Approved by the owner on 2026-12-14 following the database audit. A single outing can include several stops, dishes or activities, even without reviews. Save explicit links by ID and keep the reviewed name as a fallback after deletion. This preserves independent reviews and prevents equal names at different venues from silently linking. This supersedes implicit grouping by unique name. See [product behavior](../../docs/product-spec.md#reviews-subjects-and-duplicate-prevention) and [storage model](../../docs/technical-architecture.md#connected-memories).
