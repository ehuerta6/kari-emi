# Kari + Emi

A private shared space for two people to keep upcoming plans, timeline memories, side-by-side reviews, preferences, wishlist items, and reusable places/things together.

Built with React 19, TypeScript, Vite 6, Tailwind CSS v4, and Supabase (Auth + PostgreSQL with Row Level Security), with deployment configured for Vercel.

## Environment variables (Supabase)

In production (Vercel) or when testing against a local Supabase instance, configure only the browser-safe variables (never expose a service-role key):

- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable key. The legacy `VITE_SUPABASE_ANON_KEY` is accepted as a fallback.

In local development (`npm run dev`), if those variables are unset, the app falls back to isolated local demo mode backed by `localStorage`. In production builds (`npm run build`), demo mode is disabled and Supabase configuration is required.

TMDB search requires a signed-in Kari or Emi account. Configure `TMDB_READ_ACCESS_TOKEN` for the Vercel function, or in `.env.local` when developing against local Supabase. Keep it server-side. The function also reads the Supabase URL and publishable key listed above. Demo mode supports manual movie entries.

The Places map looks up place addresses with OpenStreetMap's Nominatim through the `api/geocode` function (same Kari/Emi sign-in check). No key is needed; optionally set `NOMINATIM_CONTACT_EMAIL` so Nominatim can reach us if there's a problem. Lookups only happen when a place's address is new or changed, one at a time, per the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/). Apply the `place_location_coordinates` migration before deploying the frontend that reads coordinates. Address lookups are limited to the US and Mexico by default; set `GEOCODE_COUNTRY_CODES` (e.g. `us,mx,ca`) to change that.

The Places map uses CARTO's low-detail Positron map (Dark Matter in dark mode), tinted to the current Appearance palette. Set a free key from <https://carto.com/basemaps/apikey> (personal use) as `VITE_CARTO_BASEMAP_KEY` in `.env.local` for local development, and as a GitHub Actions secret with the same name for deploys (the deploy workflow passes it to the build). Without a key, the map falls back to OpenStreetMap's standard tiles.

## Local development (isolated from production)

```bash
npm install
npm run dev       # http://localhost:5173
```

## Local DB, test & verification scripts

```bash
npm run db:seed            # initialize local mock DB (safe no-op if present)
npm run db:reset           # reset local mock DB back to clean seed data
npm run db:stats           # print record counts in local-db/db.json
npm run db:supabase:reset  # reset the local PostgreSQL stack (requires Supabase CLI and Docker)
supabase test db           # run RLS and transaction checks against local PostgreSQL
npm run typecheck          # TypeScript check (tsc --noEmit)
npm test                   # Vitest unit & mock-data integrity tests
npm run build              # production build (dist/)
npm run check              # full local verification (typecheck + test + build)
```

## CI/CD & deployment (Vercel)

- **CI (`.github/workflows/ci.yml`):** Runs the mock seed, TypeScript, Vitest, production build, and isolated Supabase migration and database tests on pull requests and pushes to `main`.
- **Deploy (`.github/workflows/deploy.yml` + `vercel.json`):** Runs `npm run check` on pushes to `main` and deploys the static Vite SPA to **Vercel** when `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` secrets are configured. The legacy anon-key secret is accepted as a fallback.

## Supabase setup

For local Auth and database development, run `supabase start` and point Vite at the local URL and publishable key that the CLI prints. Create two users in local Studio and map their Auth UUIDs to the seeded `kari` and `emi` rows in `public.members` as an administrator. The SQL seed contains mock cards and profiles.

For the hosted environment, apply pending Supabase migrations in order before deploying the app, without the mock seed. In [Supabase Auth settings](https://supabase.com/docs/guides/auth/general-configuration), disable public signup and anonymous sign-ins. Create Kari and Emi through the dashboard and insert their corresponding `kari` and `emi` rows in `public.members` with the Auth UUIDs. Set the Site URL to the app origin and add the app's exact `/reset-password` URL to the [redirect allowlist](https://supabase.com/docs/guides/auth/redirect-urls). Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for password recovery to both addresses.

## Documentation

- [Product specification](docs/product-spec.md)
- [Technical architecture](docs/technical-architecture.md)
- [Documentation index](docs/README.md)
- [Project knowledge & approved decisions](knowledge/README.md)
