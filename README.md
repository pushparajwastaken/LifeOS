# LifeOS

A personal productivity app: tasks, habits, a daily planner, goals, learning, notes, a link library and weekly reviews in one place, with a focus timer, study groups and a leaderboard for people who choose to share. Built with Next.js (App Router), TypeScript and Postgres: Supabase for development and tests, [Neon](docs/NEON.md) for the live site.

Signed-out visitors see a public landing page at `/`; signed-in users see their day there. The app opens in a simple layout for students, and the classic one, with a menu of every page, can be chosen in Settings; [ARCHITECTURE.md](docs/ARCHITECTURE.md#two-layouts) explains both layouts.

## Setup

You need Node.js 24 and a Supabase project that has the migrations in `supabase/migrations/`.

```bash
corepack enable
pnpm install
pnpm dev
```

Create `.env.local` before starting (git ignores it):

| Variable | Needed | Used for |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project address |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase public (anon) key |
| `NEXT_PUBLIC_SITE_URL` | When deployed | Links in sign-up and recovery emails, and the public address in the sitemap and link previews; defaults to `http://localhost:3000` |
| `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` | No | Overrides the address those emails return to |

To run on Neon instead, set the variables in [docs/NEON.md](docs/NEON.md).

Never add a service-role key: the app reads and writes as the signed-in user. The Google Calendar connection uses Vercel's own variables and only works when deployed.

### Local database

With Docker running, this starts Supabase with the services LifeOS needs and applies the migrations on first start:

```bash
npx supabase@3.1.0 start -x realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
```

Then create two throwaway test users:

```bash
npx supabase@3.1.0 status -o env | node tests/e2e/support/create-local-users.mjs
```

Their sign-in details go to `.local/test.env`, which git ignores and the browser and integration tests load on their own. The script refuses any project that is not local. To use the app on this database, put the `API_URL` and `ANON_KEY` shown by `status` in `.env.local`.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Development server |
| `pnpm check` | Type check, lint, unit tests and build, in that order |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` / `pnpm build` | One of those on its own |
| `pnpm test:e2e` | Builds the app and runs the browser tests on port 3100 |
| `pnpm test:integration` | Database access tests |

Before the first `pnpm test:e2e`, run `pnpm exec playwright install chromium`. Signed-in browser tests and integration tests need the local database above, or the staging variables in [docs/TESTING.md](docs/TESTING.md). Without either they are skipped, and they refuse to run against production.

## Documentation

- [Product overview](docs/PRODUCT_OVERVIEW.md) and [implementation status](docs/IMPLEMENTATION_STATUS.md)
- [Architecture](docs/ARCHITECTURE.md), [database schema](docs/DATABASE_SCHEMA.md) and [security](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Live database on Neon](docs/NEON.md), including how to change its schema, and the earlier [Supabase production migrations](docs/PRODUCTION_MIGRATION_PLAN.md)
- [Integrations](docs/INTEGRATIONS.md) and the [Chrome extension](extension/README.md)
