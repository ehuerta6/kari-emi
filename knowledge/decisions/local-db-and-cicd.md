# Decision: Local mock database, Supabase RLS, testing, and Vercel CI/CD

- **Status:** Approved. The workflow and local checks are in the feature branch. Hosted deployment is pending.
- **Date:** 2026-12-06
- **Approval source:** User request for an isolated local database with mock data for PRs/debugging, local seed and test scripts, deploy-ready CI/CD, and follow-up security/architecture review fixes.

## Context

Contributors and PR reviewers need a safe way to debug, seed, reset, and run automated checks locally without risking writes to production Supabase, while production deployments must enforce real two-member authentication, non-recursive PostgreSQL RLS, and Vercel static hosting per `docs/technical-architecture.md`.

## Decision

- **Supabase Auth & PostgreSQL (`src/lib/supabase.ts`, `src/data/store.tsx`):**
  - Production builds require `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or the legacy anon key) and authenticate via Supabase email/password (`signInWithPassword`, `resetPasswordForEmail`, `signOut`, `onAuthStateChange`).
  - Local mock mode (`localStorage`) is available in development with missing Supabase settings or an explicit `VITE_DATA_SOURCE=local` override.
- **Hardened non-recursive RLS (`supabase/migrations/20261206000000_init_mvp_schema.sql`):**
  - `private.current_member_id()` and `private.is_kari_or_emi()` run as `SECURITY DEFINER` with `SET search_path = ''`, with `EXECUTE` revoked from `PUBLIC`/`anon` and granted only to `authenticated`, breaking recursive policy evaluation on `public.members`.
  - `public.members` allows `SELECT` for Kari/Emi and `UPDATE` only for the signed-in member's own row (`auth_user_id = auth.uid()`), backed by a `BEFORE UPDATE` trigger (`protect_member_identity`) that blocks changes to `id`, `auth_user_id`, or `email`.
  - Content tables use explicit per-operation RLS policies validating `created_by = current_member_id()` on `INSERT` and `updated_by = current_member_id()` on `UPDATE`, plus a `BEFORE UPDATE` trigger (`preserve_audit_columns`) keeping `created_by` and `created_at` immutable.
  - Timed events store UTC instants in `events.starts_at timestamptz` so each device renders them in local time, while all-day `events.date` stays timezone-free.
- **Production safety guard (`scripts/check-local-env.mjs`):** Local DB seed/reset scripts verify that `VITE_SUPABASE_URL` / `SUPABASE_URL` is unset or points strictly to `localhost` / `127.0.0.1`, aborting immediately if a remote URL is detected.
- **Zero-dependency local mock DB (`scripts/seed-local-db.mjs`):** Generates and resets `local-db/db.json` (gitignored) with realistic mock records via `npm run db:seed`, `npm run db:reset`, and `npm run db:stats`.
- **Automated tests:** The local Supabase checks use `supabase test db` to verify permissions, transactional card writes, and deletion. Run the unit and mock-data integrity tests with `npm test` or `npm run check`.
- **CI/CD (`.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `vercel.json`):**
  - CI runs `npm ci`, `npm run db:reset && npm run db:stats`, `npm run typecheck`, `npm test`, and `npm run build` on pull requests and pushes to `main`.
  - CI validates the local Supabase migration and pgTAP checks.
  - CD verifies the bundle with `npm run check` and deploys to **Vercel** when `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` secrets are configured.

## Consequences

- Production never ships hardcoded credentials or demo login bypasses; only the two provisioned Supabase Auth accounts linked in `public.members` can access or mutate data.
- PRs are verified automatically against type safety, unit/data tests, local seed scripts, and production bundle compilation before merge.
- Local debugging never requires production Supabase credentials.
