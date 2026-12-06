# Decision: Local mock database, testing, and CI/CD pipeline

- **Status:** Approved and implemented.
- **Date:** 2026-12-06
- **Approval source:** User request for an isolated local database with mock data for PRs/debugging, local seed and test scripts, and a deploy-ready CI/CD pipeline.

## Context

Contributors and PR reviewers need a safe way to debug, seed, reset, and run automated checks locally without risking writes to any production Supabase instance.

## Decision

- **Production safety guard (`scripts/check-local-env.mjs`):** All local DB seed/reset scripts verify that `VITE_SUPABASE_URL` / `SUPABASE_URL` is either unset or points strictly to `localhost` / `127.0.0.1`, aborting immediately if a remote URL is detected.
- **Zero-dependency local mock DB (`scripts/seed-local-db.mjs`):** Generates and resets `local-db/db.json` (gitignored) with realistic mock records via `npm run db:seed`, `npm run db:reset`, and `npm run db:stats`.
- **Local Supabase schema & seed (`supabase/migrations/20261206000000_init_mvp_schema.sql`, `supabase/seed.sql`):** Defines the PostgreSQL MVP tables, non-cascading `ON DELETE SET NULL` links, half-star rating constraints, two-member RLS policies, and local seed data runnable via `npm run db:supabase:reset` when Docker/Supabase CLI is active.
- **Automated tests (`vitest`):** Unit and referential-integrity tests under `src/__tests__/` (`dates.test.ts`, `links.test.ts`, `mockData.test.ts`) runnable via `npm test` and `npm run check`.
- **CI/CD (`.github/workflows/ci.yml`, `.github/workflows/deploy.yml`):**
  - CI runs `npm ci`, `npm run db:reset && npm run db:stats`, `npm run typecheck`, `npm test`, and `npm run build` on pull requests and pushes to `main`.
  - CD builds and deploys the static bundle (`dist/`) to GitHub Pages on pushes to `main` or manual dispatch.

## Consequences

- PRs are verified automatically against type safety, unit/data tests, local seed scripts, and production bundle compilation before merge.
- Local debugging never requires production Supabase credentials.
