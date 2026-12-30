# Architecture

## Stack
Next.js (App Router, Turbopack) · TypeScript (strict) · Postgres + sign-in from Neon (live site) or Supabase (development and tests) · Vercel · Vercel Connect (OAuth tokens for Google) · shadcn-style components in `components/ui` · Recharts via `components/ui/chart.tsx`.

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
lib/neon/               the same client, answered by Neon when LIFEOS_BACKEND=neon (see NEON.md)
app/welcome/            the landing page, shown at `/` to signed-out visitors by the proxy (features/landing/)
supabase/migrations/    the schema's source of truth
tests/                  node:test unit and static tests; tests/integration/ for staging-only tests
```

## Conventions
- **Reads** happen in server components via service functions. **Writes** happen in server actions. There is no REST API.
- **Validation**: every action parses input with zod and re-checks ownership on the server (`getOwned…`) before writing; every query also filters by `user_id`.
- **Feedback**: actions redirect with a `?notice=` code; each page maps codes to messages (`features/quests/quest-notices.ts`).
- **Shared action kit**: every `*-actions.ts` file except Google Calendar uses `features/pillars/pillar-actions-kit.ts` for form fields, ids, the session (`actionSession`), the closing redirect (`finisher`) and return paths (`safeReturnPath`). Don't write these again in a module.
- **Dates need the profile**: an action that depends on the user's date calls `localClock`. "No timezone saved" means UTC; "the profile could not be read" stops the action with `save-failed`, and pages throw to their `error.tsx`. Never fall back to UTC on a failed read. A new account starts on UTC; the app shell sends the device's timezone, which is saved only while the profile has never been edited.
- **More than 1,000 rows**: the API returns at most 1,000 rows whatever `.limit()` says (`max_rows` in `supabase/config.toml`). Use `fetchAllRows` for any list that can pass that; it adds a stable order and a real `truncated` flag. A test refuses larger `.limit()` values.
- **Two writes that belong together** go in a `security invoker` database function (`lifeos_complete_repeating_task`). The app must cope with the function not being there yet, and say so if the second write fails.
- **Reading or ranking other people** happens only in the `security definer` functions of the sharing migration (see SECURITY.md). Never add a policy that lets one user read another's rows.
- **Actions that answer in place**: the timer bar's actions and the group page's refresh return data instead of redirecting, because a redirect would take the user off the page they are on.
- **Domain modules stay import-free** (except `zod` and other domain modules imported with an explicit `.ts` extension, allowed by `allowImportingTsExtensions`) so tests run with plain `node --test`. Shared pillar rules: `features/pillars/pillar-domain.ts` (validation, dates, plurals). Constants that mirror database check constraints have contract tests that read the migration file.
- **No service-role key** in the application. All database access runs as the signed-in user under RLS.

## Environments and migrations
- **Live site**: Neon, since 2026-12-26. Its schema is changed by hand, one file at a time, with the owner's approval: [NEON.md](NEON.md). The Supabase projects below are paused (checked 2026-12-29) and have none of the migrations from December 2026.
- **Staging** `vexgemyvefxhizavhpqc` is rebuilt from `supabase/migrations/` with the pinned CLI: `npx supabase@3.1.0 db push --remote=vexgemyvefxhizavhpqc`.
- **Former production** `qebolligppjfthobviqr` recorded its original migrations under different version numbers (`20261111175517`, `20261112093505`, plus seven read-only verification records). **Do not run `db push` against production** until its history is realigned in a separately approved step; it would try to re-apply the core migrations.
- Later migrations were applied to that project one file at a time, unchanged, with the Supabase `apply_migration` call (owner-approved per rollout). Production version ↔ repository file (2026-11-28 rollout; recorded statements verified identical to the files, ignoring comments and whitespace):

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

## Two layouts
The classic layout has a menu with every page. The simpler one, for students, has four places (Today, Calendar, Subjects, You) and one Add button. Everyone who never chose a layout gets the simpler one (`DEFAULT_LAYOUT` in `features/settings/preferences-domain.ts`); each user can switch in Settings, and the choice is kept in `profiles.preferences`.

- `lib/page-session.ts` reads the layout with the profile, and every page passes it to `AppShell` (a test checks this). Loading and error screens can't read the profile, so the shell uses the last layout it was given and shows no menu until it knows one.
- No page belongs to one layout. `components/layout/student-nav.ts` says which of the four places an address belongs to, and a test checks that every page can still be reached.
- `PageName` gives a page its name in the current layout, such as "Subjects" for "Academic". The browser tab does the same through `pageMetadata` (`lib/page-metadata.ts`); a test finds pages that forgot it.
- The landing page follows `DEFAULT_LAYOUT` too: `app/welcome/page.tsx` shows `landing-page.tsx` for the classic layout and `student-landing.tsx` for the simpler one, with its own title and share image, so visitors never see an app that new accounts don't get.
- Changing the default back: set `DEFAULT_LAYOUT`, and change the test of the default in `tests/preferences.test.mjs` and `newAccount` in `tests/e2e/signed-in/students.spec.ts`. The shared browser test users save the classic layout when they sign in (`tests/e2e/auth.setup.ts`), because their tests use the classic menu. The classic landing page (`landing-page.tsx`, `home-preview.tsx`, `preview-domain.ts` and their tests) is kept only for changing back.

| Part | Code | Notes |
|---|---|---|
| Today | `features/today/` | Home in the simpler layout: one thing to do first, then the rest of today in one list |
| First visit, suggestion | `features/today/suggestion-domain.ts`, `welcome-actions.ts` | An account with no records sees one question, without the menu, until it adds something or skips. After the first finished to-do, Today suggests a habit once. Both answers are kept in `profiles.preferences`; a failed read never shows the question |
| Add | `features/add/` | One text box. Fixed word rules in `add-domain.ts` suggest a to-do, exam, habit or note; the user sees the suggestion and can change it before saving |
| You and More tools | `features/you/` | Account (Settings, Sign out), progress and friends; the other tools, with those in use first. On wide screens the name at the bottom of the sidebar opens Settings and Sign out too (`components/layout/account-menu.tsx`) |
| Subject question | `features/focus/session-subject-actions.ts` | After a stop, asks for the subject of a session without one. The session is saved before the question appears, so skipping loses nothing |

## Study features
How they fit together: the timer writes ordinary sessions, so the learning log, planner, analytics and project time need no second source. Rankings read a separate record that only the timer can write.

| Feature | Code | Pages | Notes |
|---|---|---|---|
| Focus timer | `features/focus/` | "Start timer" in the top bar of every signed-in page (one tap, nothing to fill in; the subject is asked after the stop); all options on `/learning`; bar on every signed-in page, with a full screen view (`focus-screen.tsx`; it fills the window where a browser has no full screen of its own) | One timer per user, kept in the database, so any device can pause or stop it and a closed browser loses nothing. The display counts from the saved start time; Pomodoro phases follow from the elapsed time. Study time becomes a learning session, work time a coding session |
| Day timeline | `features/planner/timeline-*`, `block-actions.ts` | `/planner?view=timeline` | Planned blocks, tasks with a time of day and learning sessions. Blocks can repeat on weekdays; one day can be skipped |
| Study insights | `features/analytics/study-*` | `/analytics/study` | Reads only; rules in ANALYTICS_METRICS.md |
| Exams | `features/academic/exam-*` | `/academic`; the next one on Home | A result is an ordinary assessment that takes the exam's id, so saving twice never adds a second one |
| Sharing | `features/settings/` | `/settings#sharing` | Public name, leaderboard and profile, subject shown to groups |
| Leaderboard and profiles | `features/leaderboard/` | `/leaderboard`, `/people/[profileId]` | Day, week, month and year; all, study or work |
| Study groups | `features/groups/` | `/groups`, `/groups/[groupId]`, `/groups/join/[token]` | The member list refreshes every 30 seconds while the page is visible |

- `features/focus/focus-control.ts` decides how the bar reacts to every answer, including none. A failed stop keeps the timer and offers a retry; a stop without an answer is treated as "may have been saved", never as lost.
- Rankings use UTC days and Monday weeks for everyone, so all users have the same periods. The user's own pages use the profile timezone.
- Stopping asks before it saves in two cases: under a minute of focus (discard it?) and over four hours (what was the real length? It can only be made shorter). Minutes from "I started earlier" are saved in the log and never ranked.
