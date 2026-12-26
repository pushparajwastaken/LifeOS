# Architecture

## Stack
Next.js (App Router, Turbopack) · TypeScript (strict) · Supabase Postgres + Auth · Vercel · Vercel Connect (OAuth tokens for Google) · shadcn-style components in `components/ui` · Recharts via `components/ui/chart.tsx`.

## Code layout
```
app/                    routes (server components); route handlers only for auth and OAuth callbacks
components/layout/      AppShell (sidebar, breadcrumbs, mobile bar)
components/ui/          shared UI primitives
features/<module>/      one folder per module:
  <module>-domain.ts      pure rules + zod validation (no app imports, so node:test can load it)
  <module>-service.ts     reads through the signed-in user's Supabase client (RLS applies)
  <module>-actions.ts     'use server' writes: FormData → zod → ownership check → write → redirect ?notice=
  components/             UI for the module
lib/page-session.ts     signed-in page context (user, display name, profile timezone)
lib/profile.ts          reads the profile timezone; tells "not saved" from "could not be read"
lib/paging.ts           reads past the API's 1,000-row cap
lib/site-url.ts         the public address, for the sitemap and link previews
lib/supabase/           browser, server and proxy Supabase clients; route-decision.ts says who sees which page
app/welcome/            the landing page, shown at `/` to signed-out visitors by the proxy (features/landing/)
supabase/migrations/    the schema's source of truth
tests/                  node:test unit and static tests; tests/integration/ for staging-only tests
```

## Conventions
- **Reads** happen in server components via service functions. **Writes** happen in server actions. There is no REST API.
- **Validation**: every action parses input with zod and re-checks ownership on the server (`getOwned…`) before writing; every query also filters by `user_id`.
- **Feedback**: actions redirect with a `?notice=` code; each page maps codes to messages (`features/quests/quest-notices.ts`).
- **Shared action kit**: every `*-actions.ts` file except Google Calendar uses `features/pillars/pillar-actions-kit.ts` for form fields, ids, the session (`actionSession`), the closing redirect (`finisher`) and return paths (`safeReturnPath`). Don't write these again in a module.
- **Dates need the profile**: an action that depends on the user's date calls `localClock`. "No timezone saved" means UTC; "the profile could not be read" stops the action with `save-failed`, and pages throw to their `error.tsx`. Never fall back to UTC on a failed read.
- **More than 1,000 rows**: the API returns at most 1,000 rows whatever `.limit()` says (`max_rows` in `supabase/config.toml`). Use `fetchAllRows` for any list that can pass that; it adds a stable order and a real `truncated` flag. A test refuses larger `.limit()` values.
- **Two writes that belong together** go in a `security invoker` database function (`lifeos_complete_repeating_task`). The app must cope with the function not being there yet, and say so if the second write fails.
- **Domain modules stay import-free** (except `zod` and other domain modules imported with an explicit `.ts` extension, allowed by `allowImportingTsExtensions`) so tests run with plain `node --test`. Shared pillar rules: `features/pillars/pillar-domain.ts` (validation, dates, plurals). Constants that mirror database check constraints have contract tests that read the migration file.
- **No service-role key** in the application. All database access runs as the signed-in user under RLS.

## Environments and migrations
- **Staging** `vexgemyvefxhizavhpqc` is rebuilt from `supabase/migrations/` with the pinned CLI: `npx supabase@3.1.0 db push --remote=vexgemyvefxhizavhpqc`.
- **Production** `qebolligppjfthobviqr` recorded its original migrations under different version numbers (`20261111175517`, `20261112093505`, plus seven read-only verification records). **Do not run `db push` against production** until its history is realigned in a separately approved step; it would try to re-apply the core migrations.
- Later migrations are applied to production one file at a time, unchanged, with the Supabase `apply_migration` call (owner-approved per rollout). Production version ↔ repository file (2026-11-28 rollout; recorded statements verified identical to the files, ignoring comments and whitespace):

  | Production version | Name | Repository file |
  |---|---|---|
  | 20261127190000 | revoke_handle_new_user_execute | `20261126090000_revoke_handle_new_user_execute.sql` |
  | 20261127190036 | side_quests_core | `20261126100000_side_quests_core.sql` |
  | 20261127190104 | learning_sessions | `20261126110000_learning_sessions.sql` |
  | 20261127190138 | resource_library | `20261126120000_resource_library.sql` |
  | 20261127190156 | resource_imports | `20261126130000_resource_imports.sql` |
  | 20261127190210 | harden_core_table_grants | `20261128090000_harden_core_table_grants.sql` |
- CLI 3.1.0 orders migrations by comparing versions as text. Keep the CLI pinned and re-verify ordering before upgrading.
- Never edit an applied migration; add a new one.

## Module boundaries (M1)
- Side Quests own `side_quests`, `quest_objectives`, `quest_milestones`, `quest_notes`.
- Notes are owned by the knowledge vault (`knowledge_notes`); quests only link to them. Deleting a quest removes links, never notes.
- The notes UI reuses the quest styles (`features/quests/quests.module.css`) and submit button.
