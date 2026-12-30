# Testing

## Unit and static tests (no network)
```bash
node --test tests/*.test.mjs
```
| File | Covers |
|---|---|
| `habit-domain.test.mjs` | Timezones, schedules, period metrics, streaks |
| `task-status.test.mjs` | Task status contract vs the database constraint, completion and reopen timestamps, open-task filter |
| `quest-domain.test.mjs` | Quest constants vs SQL checks and `HABIT_PILLARS`, status transitions, timestamps, progress (no percentage for exploratory), input validation |
| `note-domain.test.mjs` | Note types vs SQL check, http(s)-only links, validation, search normalisation |
| `learning-domain.test.mjs` | Session constants vs SQL, topic rule, 1–1440 minutes, timezone and DST conversion, week totals, target attainment, restore window |
| `learning-sessions-migration.test.mjs` | Static allowlist for M2; only change to an existing table is the quest-delete trigger; soft-delete rules present |
| `resource-domain.test.mjs` | URL canonicalization (unsafe schemes, host/query/port normalisation, tracking params, YouTube and X variants), type detection, validation, filters |
| `resource-library-migration.test.mjs` | Static allowlist for M3 including the permitted changes to M2 objects; constants vs SQL; dedup and FK rules |
| `core-grants-migration.test.mjs` | Grants migration has only read-only preconditions, one revoke and one grant over the same tables; never touches the legacy tables; covers every table created before M1 |
| `pillar-domains.test.mjs` | Status enums vs the core migration for books, topics, mistakes, projects, milestones, project tasks, DSA outcomes, practice types and videos; shared helpers (dates, plurals, URL and number validation); book status dates and progress; spaced revision schedule; assessments; projects; video pipeline; weekly review weeks |
| `calendar-view-domain.test.mjs` | Month parsing and limits, month shifting across years, six-week Monday-first grids, selected day kept inside the grid, per-day summaries and accessible descriptions, links |
| `calendar-view-service.test.mjs` | Exams with and without a time, planned blocks on each of their days (repeats, skipped days, end dates), failed reads |
| `physical-domain.test.mjs` | Physical limits vs the core migration, duration parsing (minutes, m:ss, h:mm:ss), pace and clock formatting, km/mi conversion, workout/run/body/sleep/set validation, weight change against an entry at least 4 weeks older (unit-aware) |
| `planner-domain.test.mjs` | Planner date parsing and links, due-time rules (keep the time, never plan into the past, next day, unschedule), review input and that review prompts are real `daily_reviews` columns, planned load |
| `settings-domain.test.mjs` | Timezone validation and picker (current IANA names instead of ICU legacy ones), profile name cleaning and default, export table list covers every migration table with a `user_id` column, export file name |
| `goal-domain.test.mjs` | Goal literals vs the core migration (pillars, periods, statuses, title length), period end dates, goal/progress/milestone validation (decimals, commas, limits, custom end after start), latest-reading progress capped at 100%, milestone fallback, period position, status transitions |
| `task-domain.test.mjs` | Task input validation (trim, limits, real dates, times, estimates), end-of-day default and date clearing, filter parsing and links, return-path allowlist, LIKE escaping, status transitions against the status contract, overdue/today/upcoming/undated grouping |
| `analytics-domain.test.mjs` | Metric catalogue vs the contract (kinds, reasons, groups), Monday weeks and 12-week window, timezone and DST dates, weekly counts/sums/distinct days, blank (null) rates, on-time rule, breakdowns, footnotes, last-week-vs-usual comparisons (history rules, blanks, thresholds); module importable without the bundler |
| `extension-lib.test.mjs` | Extension helpers (folder listing, http(s)-only collection, duplicates, limits), page-message protocol, exact origin checks, build-script origin validation and manifest permissions, and the real content script run against stubbed `window`/`chrome` (own window and origin only, own extension only, inert elsewhere) |
| `extension-payload.test.mjs` | Server-side validation of extension payloads: schema, size and count limits, unsafe schemes, re-canonicalisation and de-duplication, text cleaning |
| `bookmark-parser.test.mjs` | Netscape bookmark parsing: folders, entities, unsafe schemes skipped, in-file duplicates, limits, non-bookmark input |
| `resource-imports-migration.test.mjs` | Static allowlist for M4; only change to an existing table is `resource_source_records.import_run_id`; constants vs SQL |
| `side-quests-migration.test.mjs` | Static allowlist: every statement in the M1 migration matches an approved shape; legacy tables untouched; RLS, policies, grants, triggers present; every FK includes `user_id` |
| `import-confirm.test.mjs` | A failing step of an import confirmation keeps the staged links, tells the user and can be retried without duplicates |
| `paging.test.mjs` | `fetchAllRows` order, page joins, limit and `truncated`; import review shows all 5,000 links; no service asks for more rows than the API returns |
| `profile-timezone.test.mjs` | A failed profile read is not "no timezone": date-dependent actions save nothing and show `save-failed`; pages throw |
| `device-timezone.test.mjs` | A new account takes its device's timezone: only while still on UTC and never edited, sent once per page load, tried again after a failure; quick add waits for it. In the browser: `tests/e2e/signed-in/timezone.spec.ts`, which signs up a user and so needs the local database |
| `home-tasks.test.mjs` | Home task ranking (overdue, due today, then priority and due date) and that a high-priority undated task is not cut off |
| `complete-repeating-task.test.mjs` | Completing a repeating task from Tasks and Home, with and without the migration, double submits and failures; the migration's shape |
| `rls-initplan-migration.test.mjs` | Compares all 51 rewritten policies with the migrations that created them; later policies must keep the `(select auth.uid())` form |
| `route-decision.test.mjs`, `proxy-session.test.mjs` | Who may open which path, including who sees the landing page at `/`; an unreachable sign-in service gives 503, never access or a sign-out; `next` accepts only LifeOS paths |
| `landing-preview.test.mjs` | The working sample of Home on the landing page: finishing tasks, habits and undo, starting again |
| `student-preview.test.mjs` | The sample day on the students' landing page (timer, ticking off, starting again), and that the page follows the default layout. `tests/e2e/signed-out/landing.spec.ts` tests the landing page of the current default and skips the other one's sample |
| `page-metadata.test.mjs` | The browser tab and the heading show a page's name in the current layout, on every page where the two layouts differ |
| `suggestion-domain.test.mjs` | When a new account sees the first question and when Today suggests a habit; saving both answers |
| `site-url.test.mjs` | The public address used in the sitemap and link previews, and its fallbacks |
| `password-update.test.mjs` | Setting a new password from a recovery link: an unreachable sign-in service asks to try again and keeps the link; a saved password or a refused session ends it and really clears the browser's recovery cookie |
| `actions-kit.test.mjs` | Notice URLs, allowed return paths, ids; action files don't redefine the shared helpers |
| `study-features-migration.test.mjs` | The study and sharing migrations: owner-only tables, TRUNCATE guard, read-only timers, records and groups; functions with raised rights pin the search path, check the caller, refuse signed-out callers and return no account id |
| `focus-domain.test.mjs`, `focus-control.test.mjs`, `focus-actions.test.mjs` | Focused seconds against the database formula, Pomodoro phases, limits; how the bar reacts to late, missing and failed answers; starting, pausing, stopping once, very short and very long timers |
| `timeline-domain.test.mjs`, `timeline-service.test.mjs`, `block-actions.test.mjs` | Repeats and skipped days, days with a clock change, items across midnight, overlapping items side by side; what a day shows; saving, skipping and deleting blocks, also at the same time |
| `study-domain.test.mjs`, `study-insights-service.test.mjs` | Periods, heatmap steps, time by subject, usual times, week pace; long histories, timezones and failed reads |
| `subject-links-migration.test.mjs`, `subject-options.test.mjs`, `subject-page.test.mjs` | The subject of a to-do or note: the migration's shape; choosing one, someone else's is refused, a form without the field changes nothing; what a subject's page lists, and its week in the profile timezone. On a database: `tests/integration/app-writes.test.mjs`. In the browser: `tests/e2e/signed-in/subjects.spec.ts` |
| `student-nav.test.mjs`, `add-domain.test.mjs`, `add-actions.test.mjs`, `today-domain.test.mjs`, `today-service.test.mjs` | The simpler layout: every page can be reached, what the Add box makes of typed words and saves, what Today shows and in what order. In the browser: `tests/e2e/signed-in/students.spec.ts`, which signs up its own users and so needs the local database |
| `exam-domain.test.mjs`, `exam-actions.test.mjs` | Countdown and past exams in the profile timezone; adding, editing, deleting; a result is saved once |
| `sharing-settings.test.mjs`, `privacy-wording.test.mjs` | Public name rules against the database checks, taken names, turning sharing off; no page promises that nobody else can see anything |
| `leaderboard-domain.test.mjs`, `leaderboard-service.test.mjs` | Periods and reset times, badges ("Top X%" from 20 people, a place below that), the user's own row, hidden profiles |
| `group-domain.test.mjs`, `group-actions.test.mjs`, `group-refresh.test.mjs` | Limits and names against the database, invitations that never join on their own, manager and member actions, and refreshing only while the page is visible |
| `neon-email-confirmation.test.mjs`, `neon-password-reset.test.mjs` | Confirmation codes and password resets on Neon, with the service replaced by a stand-in |

Services and actions are tested through `tests/helpers/app-modules.mjs` (loads `@/` modules in plain Node with small Next.js stubs) and `tests/helpers/fake-supabase.mjs` (an in-memory client with the 1,000-row cap and injected failures). The fake does not check RLS, grants or constraints; those need the staging tests below.

### To check on staging before applying `20261222100000` and `20261222110000` to a Supabase project
The live Neon database already has both.

Both were applied to a local database with all earlier migrations (2026-12-22): the integration tests below passed; a failed insert left the repeating task open; signed-out callers were refused; a second user saw none of the first user's rows in any of the 51 tables. On staging:
- Run all integration tests below again after both migrations.
- The performance advisor should no longer list lint 0003 for these policies.

## Staging integration tests (real Supabase Auth sessions)
`tests/integration/app-writes.test.mjs` runs the app's own actions and services: every step of an import failing before the database acts or losing its reply, a 5,000-link import, Home with 1,500 open tasks, and repeating tasks submitted twice at once or by another user. It also passes without migration `20261222100000` (the function check is then skipped). These tests can run against staging or a local Supabase database.

`tests/integration/side-quests-rls.test.mjs`, `learning-sessions-rls.test.mjs` , `resource-library-rls.test.mjs`, `resource-imports-rls.test.mjs`, `app-writes.test.mjs` and `public-names.test.mjs` are skipped unless these variables are set (never commit them):
`LIFEOS_TEST_SUPABASE_URL`, `LIFEOS_TEST_SUPABASE_ANON_KEY`, `LIFEOS_PRODUCTION_PROJECT_REF` (only used to refuse production),
`LIFEOS_TEST_USER_A_EMAIL`, `LIFEOS_TEST_USER_A_PASSWORD`, `LIFEOS_TEST_USER_B_EMAIL`, `LIFEOS_TEST_USER_B_PASSWORD`.

```bash
node --test tests/integration/*.test.mjs
```

`public-names.test.mjs` saves look-alike copies of a public name and expects each to be refused. A public profile cannot be deleted, so it leaves one on each of the two test users, with sharing off.

`neon-isolation.test.mjs` is separate: it signs up two new users on the Neon project in `NEON_AUTH_BASE_URL` and `NEON_DATA_API_URL`, and is skipped without them. Never give it the live project ([NEON.md](NEON.md)).

### Disposable staging users
Create two users **in staging only** (SQL editor or the Supabase plugin) with your own throwaway passwords:
```sql
-- repeat per user; replace <id>, <email>, <password>
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
  phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', '<id>', 'authenticated', 'authenticated', '<email>',
  extensions.crypt('<password>', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"QA"}',
  now(), now(), '', '', '', '', '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), '<id>', '<id>', jsonb_build_object('sub', '<id>', 'email', '<email>', 'email_verified', true), 'email', now(), now(), now());
```
Remove them afterwards (cascades all their data; never use TRUNCATE):
```sql
delete from auth.users where email like 'qa-rls-%@lifeos-staging.test';
```

## Database checks run as postgres on staging (M1)
- `truncate public.side_quests cascade` → rejected by `lifeos_no_truncate`.
- Reopening a completed quest while keeping `completed_at` → `23514`.
- Re-running the M1 preconditions → fails with "tables already exist".
- Legacy-table fingerprint (columns, constraints, indexes, policies, triggers, RLS, grants) identical before and after the migration.

## Database checks run as postgres on staging (M2)
Run in one transaction that ends with a deliberate exception (nothing persists): inserts start active; standalone without topic, blank topic, 0 and 1441 minutes rejected; soft delete stamps now(); view hides deleted rows; editing a deleted row, changing deleted_at, and restoring with edits are rejected; restore within 30 days works and after 30 days fails; deleting a quest keeps its sessions with the topic preserved; TRUNCATE rejected.

## Database checks run as postgres on staging (M3)
Rolled back: duplicate canonical URL per user rejected (other users allowed); javascript: URL rejected; origin change rejected; completed without timestamp rejected; cross-user link rejected; view exposes resource_id; TRUNCATE rejected; deleting a quest keeps resources; deleting a resource keeps sessions (including a soft-deleted one, which stays deleted) and removes source records.

## Study features, checked 2026-12-29
- **Local Supabase database**, all migrations applied: 568 unit tests; 20 integration tests (the 3 Neon ones skipped); 86 browser tests, signed-in ones included; type check, lint and build. Also, through the real API with two users: ten starts and ten stops at the same moment gave one timer and one saved session; access rules, opt-in sharing, group limits and handing a group over held.
- **PostgreSQL 17 copy of the live schema**: the three Neon files ran in order; a copied public name was refused.
- **Live site**, signed in as the owner: 13 pages opened without load errors; a timer was started, paused, continued and stopped, and its session showed on Home, the learning log, the timeline and Study insights; an exam was added, counted down on Home and deleted.
- **Not checked on the live site**: creating or joining a group, a place on the leaderboard, Pomodoro mode and planned blocks.

## Browser QA (staging)
Calm UI pass (2026-11-30): user A seeded on staging with worst-case data (a long task title with an unbroken URL, a 140-character book title, accented author, `<script>` title, CJK title, a book called "Dune"). Every sidebar page loaded in 1280px and 375px frames: no horizontal overflow, Geist Mono on body, no visible text under 12px (chart ticks raised to 12px). Lowercase stays on chrome only: "Dune" and "Frank Herbert" keep their capitals (an author-name leak in tile labels was found and fixed). "+ add task" opens with the keyboard and shows a focus ring; a whitespace-only title came back with the panel open and the error shown; a valid task folded the panel and showed "Task added.". Dark theme checked on Home, Physical, Academic and Habits. Below 420px the mobile bar shows its six icons without labels because mono labels overlapped. Users deleted afterwards.

Pillar pages (2026-11-28), using the break-ui approach: user A seeded with worst-case data (a 140-character book title with a German compound word, an accented author, a 1-page book, a `<script>` title, a CJK title, a 70-character German subject name, an unbreakable URL as a revision card, a multi-line mistake, a 90-character project name with a long repository URL, a long DSA link, a weekly repeating task). Every page and detail page at 1280px and 375px: no horizontal overflow, no wrong plurals, no `NaN`/`undefined`, no duplicate ids. Figures checked by hand (43 pages and 55 min this week, 72 of 616 pages = 12%, 92.5% average, 2 cards due). Actions checked: quick reading log, card graded Good (next in 3 days), video moved forward, weekly review saved, tag normalised to lower case, measurements-only body entry, completing the weekly task created the next one 7 days later. User B replaying user A's book, subject and project forms was refused with nothing written; B sees only B's records.

Core grants hardening (2026-11-28): after applying the migration to staging, signed in as a test user and wrote through the app to every changed table type (tasks, goals, goal readings and milestones, runs, sleep, body weight, workouts, exercises, sets, daily review, profile, habit and check-in, note); `/analytics`, `/calendar`, `/goals`, `/tasks`, `/planner`, `/physical` loaded; the data export read all 51 tables with no errors; new users still got profiles from the auth trigger; integration tests 4/4.

Calendar view (M9): seeded tasks due and done, learning, a run, a rest day, a goal end, goal and quest milestones and another user's task; today's cell read "2 tasks due, 1 done, 45 min learning, 1 training session", Monday 30 Nov "1 task due, 2 deadlines", 2 Dec "1 deadline", the rest day "rest day"; today's agenda listed every record in order with times; next month, selecting 15 Dec (agenda and planner link), invalid month/day falling back to this month, no other user's data, 375px (41px cells, no horizontal scroll) and 1280px.

Physical (M9): seeded two weeks across a Monday boundary with a run in miles; "this week" (1 workout, 12.8 km over 2 runs, 7 h average sleep, 73.2 kg with -1.8 kg since Oct 23) and last week's chart values (2 workouts, 5 km, 7.5 h) matched hand calculations; paces correct; invalid duration and a future date refused; run, weight and sleep logged (re-logging a night replaced it); workout created and opened, exercise and sets added, empty set refused, set deleted; user B replaying user A's add-set form refused and nothing written; rest day counted separately; delete from the recent list; 375px.

Daily planner (M9): overdue task carried over and planned for today (a passed 18:00 time became end of day), backlog task planned, task moved to the next day (time kept), task unscheduled back to the backlog, complete from the planner, quick add with estimate, daily review saved and shown on its day, a forged future-dated review refused, tomorrow showing today's intention, past days read-only for planning, invalid date falling back to today, quest titles shown for sessions of any quest status, 375px. A double-clicked "next day" first moved the task two days (server actions run one after another); fixed by sending the due date the user saw and by disabling row buttons while pending, then re-tested.

Settings (M9): profile save (markup in the name shown as text, sidebar updated), injected unknown timezone rejected, "use this device's timezone" mapping the browser's `Asia/Calcutta` to `Asia/Kolkata`, data export (51 tables, all 1,005 seeded sessions across pages, no other user's rows, attachment with `no-store`), signed-out export redirected to login, sign out from Settings, 375px.

Goals (M9): create (invalid custom period rejected), "Day 27 of 90", readings (latest counts, 120 of 300 km = 40%; future date and negative value rejected), milestones (add, double-submitted reach recorded once, reopen, delete), pause/resume/achieve/reopen, edit to a custom period without a target (progress switches to milestones), delete refused without and done with the confirmation, user B replaying user A's milestone form refused with "record not found" and nothing written, B's list and A's URL show none of A's data, 375px. Note: scripted rapid re-submits while a navigation was in flight created duplicate milestones; real clicks are protected because submit buttons disable while pending.

Tasks (M9) were checked as a user in Asia/Kolkata: grouping (overdue, upcoming, no date), add with date and time (09:30 IST stored as 04:00 UTC), invalid input rejected, literal `%` search, complete, start, cancel, reopen from the Done view (filters kept), double-clicked complete reported once without error, edit with the date cleared, delete refused without the confirmation box and done with it, another user's task never shown, 375px layout, Home "All tasks" link.

M9 was checked with a seeded user (2 tasks and 60 min of learning in each of four baseline weeks, 5 tasks and 30 min last week, 1 task and 45 min over two days this week): Home showed 1 / 5 tasks, 45 min / 30 min, 2 / 1 days; `/analytics` showed tasks "higher than the usual 2", learning time "lower than the usual 1 h", sessions and active days "about the same", and no comparison for the unmeasured on-time rate. A second user saw zeros, no comparisons and only empty states. Both pages fit 375px.

M7 was checked on `/library/import` with the built `config.js`, `lib.js` and `content.js` loaded into the page and the service worker and approval window replaced by a stub: "not installed" state, detection, deny, cancel, a forged result with an unknown request id (ignored), approve (staged with the existing link flagged, markup in a title shown as text), confirm (resources saved with `origin = chrome_extension`, existing resource unchanged, provenance recorded, candidates removed), forged invalid payloads rejected by the server, 375px layout. **Not yet done:** loading `extension/dist` in a real Chrome profile (permission prompt, approval window, `documentId` delivery).

M5 was checked with a seeded user whose expected figures were worked out by hand (tasks on time and late, overdue, goal milestones and progress, a daily habit with rest and skipped days, quest sessions plus a soft-deleted one, weekly target, resources, an import with duplicates, structured quest progress) and a second user who must see only empty states. Also checked: 375px layout without horizontal scrolling.

M4 was exercised with a sample export: preview counts and skips, in-file and library duplicates, script-like titles rendered as text, empty selection, confirm with partial selection, re-import, cancel, non-bookmark/empty/oversize files, and the 375px layout.

Run the dev server with a temporary, gitignored `.env.local` pointing at staging, sign in as a disposable user, and exercise the workflow. Remove `.env.local` afterwards.

## Not yet automated
- The browser and integration tests are not part of CI; they need a database and are run by hand.
- No automated browser test uses Pomodoro or work timers, groups, the leaderboard or Study insights while signed in. Their rules are unit tested, and the signed-out tests check that their pages need a sign-in.
- Nothing runs automatically against Neon.
