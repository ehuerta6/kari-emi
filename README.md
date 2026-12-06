# Kari + Emi

A private shared space for two people to keep upcoming plans, timeline memories, side-by-side reviews, preferences, wishlist items, and reusable places/things together.

Built with React 19, TypeScript, Vite 6, and Tailwind CSS v4.

## Local development (isolated from production)

By default the app runs against isolated local mock data so local debugging and PR testing never touch production Supabase.

```bash
npm install
npm run db:seed   # creates local-db/db.json (gitignored)
npm run dev       # http://localhost:5173
```

## Local DB, test & verification scripts

```bash
npm run db:seed            # initialize local mock DB (safe no-op if present)
npm run db:reset           # reset local mock DB back to clean seed data
npm run db:stats           # print record counts in local-db/db.json
npm run db:supabase:reset  # reset local Supabase (requires local Supabase CLI; blocks remote URLs)
npm run typecheck          # TypeScript check (tsc --noEmit)
npm test                   # Vitest unit & mock-data integrity tests
npm run build              # production build (dist/)
npm run check              # full local verification (typecheck + test + build)
```

## CI/CD & deployment

- **CI (`.github/workflows/ci.yml`):** Runs local DB seed verification, `npm run typecheck`, `npm test`, and `npm run build` on pull requests and pushes to `main`.
- **Deploy (`.github/workflows/deploy.yml`):** Builds `dist/` with relative paths (`base: './'`) and deploys automatically to GitHub Pages on pushes to `main` (enable **Settings → Pages → Source: GitHub Actions**).

## Documentation

- [Product specification](docs/product-spec.md)
- [Technical architecture](docs/technical-architecture.md)
- [Documentation index](docs/README.md)
- [Project knowledge & approved decisions](knowledge/README.md)
