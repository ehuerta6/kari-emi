# Decision: Supabase Free and two-account access

- **Status:** Approved. Auth and database access are implemented on the feature branch. Hosted setup and verification are pending.
- **Date:** 2026-12-06
- **Approval source:** The user explicitly accepted Supabase Free and limited access to Karina and Emi, preferring email and password.

## Decision

- Use Supabase Free for the MVP and accept a possible pause after a period of low activity.
- Use Supabase Auth and PostgreSQL with RLS. No file storage is needed because photos are outside the MVP.
- Allow only two pre-created accounts, with public sign-up and anonymous access disabled.
- Use email and password sign-in, with password recovery by email.
- Do not use Google Sign-In or approve a recurring paid plan.

## Rationale

The product is a private space for two people. Supabase provides the relational database and authentication needed for that scope. The user accepts manually resuming a paused Free project and prefers email/password to configuring a separate OAuth provider.

## Consequences

- If Supabase pauses the project, the app is unavailable until someone resumes it from the dashboard. Supabase states that a paused project can be restored within one year; see its [project pausing documentation](https://supabase.com/docs/guides/platform/free-project-pausing).
- Login alone does not restrict the app to two people. RLS must check the fixed member IDs on every exposed table.
- See the [setup instructions](../../README.md#supabase-setup) for hosted account provisioning and Auth settings.

## Canonical source

See [Technical Architecture](../../docs/technical-architecture.md) for access-control requirements and [Product Specification](../../docs/product-spec.md) for user-visible behavior.
