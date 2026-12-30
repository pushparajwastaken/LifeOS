# Live database on Neon

The live site has used Neon since 2026-12-26: Neon Postgres for the data, the Neon Data API for queries and Neon Auth for sign-in. Local development and the automated tests use Supabase. `supabase/migrations/` stays the source of truth for both.

## How the app chooses

`LIFEOS_BACKEND=neon` switches the app to Neon; without it the app uses Supabase. These variables are then needed on the server:

| Variable | Used for |
|---|---|
| `LIFEOS_BACKEND` | `neon` turns Neon on |
| `NEON_AUTH_BASE_URL` | Address of the sign-in service |
| `NEON_AUTH_COOKIE_SECRET` | Protects the session cookie. Secret: set it before the first deployment, or pages answer 500 |
| `NEON_DATA_API_URL` | Address of the Data API |

None of them may start with `NEXT_PUBLIC_`.

- `lib/neon/session.ts`: settings, session cookies and reading the user from a token.
- `lib/neon/client.ts`: gives services and actions the parts of the Supabase client they use (`from`, `rpc`, `auth`), so feature code does not know which backend it runs on.
- `lib/supabase/proxy.ts`: asks Neon about the session on every request.

## Differences from Supabase

| | Supabase | Neon |
|---|---|---|
| Table of accounts | `auth.users` | `neon_auth."user"` |
| Role of signed-out callers | `anon` | `anonymous` |
| New profile row | Trigger on sign-up | Created by the app with the first session (`ensureProfile`) |
| Confirming an email address | Link | Code, entered at `/sign-up-success` |
| New tables and functions in the API | Picked up on their own | Only after the schema cache is refreshed |

The role `authenticated` and the function `auth.uid()` have the same names on both.

## Changing the live schema

Every change needs the owner's approval. Run the database change before the code that needs it is deployed: pages that read a missing table show a load error.

1. Add the migration to `supabase/migrations/` and test it on a local Supabase database ([TESTING.md](TESTING.md)).
2. Make a Neon copy of the file. Replace `auth.users` with `neon_auth."user"`, and the role `anon` with `anonymous`. Compare the two files: nothing else may differ.
3. Try the copy on a separate PostgreSQL 18 database that has the live schema, never on the live project. The live version was 18.7 on 2026-12-30; `show server_version;` gives the current one.
4. Neon Console > SQL Editor. Check that the branch and database are the live ones. Run one file at a time, in version order, with `begin;` before it and `commit;` after it, so a failure changes nothing. Stop at the first failure.
5. **Neon Console > Postgres database > Data API > Refresh schema cache.** Until this is done the API may not know new tables, columns or functions, and the app fails as if the change had never been made.
6. Check that the change is there, for example:
   ```sql
   select to_regclass('public.exams'), to_regprocedure('public.lifeos_my_groups()');
   ```
   `null` means it was not saved. The editor's History lists what really ran.
7. Sign in on the live site and use the changed pages.
8. Add a line to the list below.

## Applied

| Date | What |
|---|---|
| 2026-12-25 | All migrations up to `20261222110000`, as one file (51 tables). It leaves out the Supabase sign-up trigger, and `20261126090000`, which only concerns that trigger's function |
| 2026-12-29 | `20261229100000_study_features`, `20261229110000_sharing_and_rankings`, `20261229120000_public_name_lookalikes`, one transaction each |
| 2026-12-30 | `20261230090000_subject_links`, one transaction |

These files are run by hand, so this list is the only record of what the live database has.

## Do not
- Run tests or scripts that sign up users against the live project. `tests/integration/neon-isolation.test.mjs` creates two accounts in whatever project its variables name, so give it a separate one.
- Use `supabase db push` for Neon. It is made for Supabase projects.
- Turn on "Allow Localhost" for the live project's sign-in service.
