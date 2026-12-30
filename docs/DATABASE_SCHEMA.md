# Database schema

Source of truth: `supabase/migrations/`. Applied in this order (text order of versions):

| Version | File | Contents |
|---|---|---|
| 202611110001 | `202611110001_lifeos_core.sql` | 39 tables: profiles, habits, habit_logs, tasks, reviews, goals (+ milestones, progress entries), physical, reading and knowledge, academic, professional, rabbit holes, DSA, communication; `lifeos_set_updated_at`, `lifeos_handle_new_user` + trigger on `auth.users`; owner RLS on every table |
| 20261112 | `20261112_habit_google_calendar_sync.sql` | `habit_calendar_connections`, `habit_calendar_events` (status only; tokens live in Vercel Connect) |
| 20261126090000 | `20261126090000_revoke_handle_new_user_execute.sql` | Revokes EXECUTE on the SECURITY DEFINER auth trigger function from public/anon/authenticated (matches production) |
| 20261126100000 | `20261126100000_side_quests_core.sql` | Side Quests (below) and the TRUNCATE guard |
| 20261126110000 | `20261126110000_learning_sessions.sql` | Learning sessions, `active_learning_sessions` view, soft-delete guard, quest-delete topic trigger |
| 20261126120000 | `20261126120000_resource_library.sql` | Resource Library tables, `learning_sessions.resource_id`, guard and view updated for it |
| 20261126130000 | `20261126130000_resource_imports.sql` | `import_runs`, `import_candidates`, `resource_source_records.import_run_id` |
| 20261128090000 | `20261128090000_harden_core_table_grants.sql` | Grants only: revokes everything from `anon` and `authenticated` on the 37 pre-M1 tables (core and Google Calendar), then grants `select, insert, update, delete` to `authenticated`. Legacy `rabbit_holes`, `rabbit_hole_resources`, `rabbit_hole_experiments`, `study_sessions` deliberately unchanged. Applied to staging and production (2026-11-28). |
| 20261222100000 | `20261222100000_complete_repeating_task.sql` | Function `lifeos_complete_repeating_task(task id, expected due time, next due time)`: marks the caller's open repeating task as done and creates the next one, both or neither (`security invoker`, not executable by `anon`). On the live Neon database, not on the Supabase projects; the app works without it. |
| 20261222110000 | `20261222110000_rls_initplan.sql` | Rewrites all 51 owner policies from `auth.uid()` to `(select auth.uid())` with the same meaning, including the Google Calendar and the four legacy tables. On the live Neon database, not on the Supabase projects. |
| 20261229100000 | `20261229100000_study_features.sql` | `learning_sessions.subject_id` (guard and view updated for it), `focus_timers`, `focus_records`, `plan_blocks`, `exams` and the timer functions. Live since 2026-12-29. |
| 20261229110000 | `20261229110000_sharing_and_rankings.sql` | `public_profiles`, `study_groups`, `group_members`, `group_invites`, and the ranking, profile and group functions. Changes no existing object. Live since 2026-12-29. |
| 20261229120000 | `20261229120000_public_name_lookalikes.sql` | Function `lifeos_name_key`; the unique index on public names now uses it, and names nobody can see are refused. Live since 2026-12-29. |
| 20261230090000 | `20261230090000_subject_links.sql` | Optional `subject_id` on `tasks` and `knowledge_notes`: foreign key `(subject_id, user_id)` to `subjects`, cleared when the subject is deleted. `lifeos_complete_repeating_task` now copies it to the next occurrence. **Not on the live database yet: apply it before deploying the code that reads it.** |

The live database is on Neon, where accounts are in `neon_auth."user"` and signed-out callers have the role `anonymous`: see [NEON.md](NEON.md).

## Ownership pattern (every user-owned table)
- `user_id uuid not null references auth.users on delete cascade`
- `unique (id, user_id)` so children can reference `(parent_id, user_id)`
- Foreign keys to user-owned parents include `user_id`: Postgres checks foreign keys without RLS, so this is what prevents linking to another user's rows.
- RLS policy `lifeos_<table>_owner_access`: `for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)` (the `select` lets Postgres read the id once per query; a test refuses new policies without it)
- `updated_at` maintained by the `lifeos_updated_at` trigger (link tables have no `updated_at`).

## Side Quests (M1)
| Table | Key columns | Notes |
|---|---|---|
| `side_quests` | title (1–160, not blank), description (≤4000), category (≤60), difficulty (intro/intermediate/advanced/expert), structure (structured/exploratory, default exploratory), status (backlog/active/paused/completed, default backlog), pillar (default intellectual), weekly_target_minutes (1–10080), target_date, started_at, completed_at | Checks: `completed ⇔ completed_at is set`; non-backlog requires started_at; completed_at ≥ started_at. TRUNCATE rejected by trigger. |
| `quest_objectives` | quest_id, title (1–240), position, achieved_at | FK `(quest_id, user_id)` → side_quests, cascade |
| `quest_milestones` | quest_id, title (1–180), description (≤2000), due_on, position, completed_at | FK `(quest_id, user_id)` → side_quests, cascade |
| `quest_notes` | quest_id, note_id, created_at; PK (quest_id, note_id) | FKs to side_quests and knowledge_notes, both `(…, user_id)`, cascade from either side; `authenticated` has no UPDATE |

Grants: `anon` none; `authenticated` select/insert/update/delete (select/insert/delete on `quest_notes`). Supabase's default privileges would otherwise grant everything, so the migration revokes first.

## Learning sessions (M2)
| Object | Details |
|---|---|
| `learning_sessions` | quest_id (optional; FK `(quest_id, user_id)` → side_quests **on delete set null (quest_id)**), topic (≤160; required when there is no quest), pillar (standalone only), session_type (study/practice/build/watch/read/other), started_at, duration_minutes (1–1440), notes (≤4000), deleted_at. resource_id (optional; FK `(resource_id, user_id)` → learning_resources **on delete set null (resource_id)**, added in M3). subject_id (optional; FK `(subject_id, user_id)` → subjects **on delete set null (subject_id)**, added with the study features). |
| `lifeos_session_guard` (BEFORE INSERT OR UPDATE) | Inserts start active; soft delete stamps `deleted_at = now()`; restore only within 30 days by the database clock and only without other edits; deleted rows cannot be edited except the system changes (quest_id → null, empty topic filled). |
| `lifeos_preserve_session_topics` (BEFORE DELETE on side_quests) | Copies the quest title into empty session topics so deleting a quest never invalidates or destroys sessions. Runs with the caller's privileges. |
| `active_learning_sessions` view | `security_invoker = true`; all normal reads and analytics use it. Only "Recently deleted" reads the table directly. |
| TRUNCATE | Rejected by `lifeos_no_truncate`. |

Physical cleanup of expired soft-deleted rows happens lazily under the user's session when the learning log loads (31-day cutoff, conservative); logical expiry is enforced by the trigger.

## Resource Library (M3)
| Table | Key columns | Notes |
|---|---|---|
| `learning_resources` | url (http(s) only), canonical_url (https, **unique per user**), url_source and title_source (user/youtube/chrome/x), title (1–500), resource_type (article, documentation, video, playlist, book, paper, course, post, repository, other), origin (manual/chrome_html/chrome_extension/youtube/x; **immutable**, enforced by `lifeos_origin_guard`), category, status (saved/in_progress/completed/archived), completed_at (set ⇔ completed), notes, generated `search_document` | TRUNCATE rejected (and cascading into sessions is blocked by the sessions guard) |
| `resource_source_records` | resource_id, provider, external_id (**unique per user + provider**), source_url, source_title, provider_metadata (jsonb object), metadata_refreshed_at, sync_state, first_seen_at, last_seen_at | Provider data kept apart from the core record; cascades with its resource. Written by imports; `import_run_id` (M4, optional; FK `(import_run_id, user_id)` → import_runs **on delete set null (import_run_id)**) records which import touched the resource. |
| `quest_resources` | quest_id, resource_id, position, added_at; PK (quest_id, resource_id) | Both FKs include user_id; no UPDATE grant |

Canonical URLs (`canonicalizeUrl` in `features/resources/resource-domain.ts`): http(s) only; lowercase host without `www.`/trailing dot; default ports dropped; `https` in the key; fragment, `utm_*` and common click-id parameters removed; remaining parameters sorted; trailing slash removed; YouTube videos → `https://youtube.com/watch?v=ID`, playlists → `https://youtube.com/playlist?list=ID`; X/Twitter posts → `https://x.com/i/status/ID`. The original URL is kept for display.

## Imports (M4)
| Table | Key columns | Notes |
|---|---|---|
| `import_runs` | provider (chrome_html/chrome_extension/youtube/x), status (staged/completed/failed/cancelled/expired), file_name (≤255), items_seen/staged/skipped/imported/duplicate (≥0), error_code (slug only), expires_at (default now()+24h), completed_at (set ⇔ completed) | One row per upload; kept as import history. `updated_at` trigger. |
| `import_candidates` | import_run_id (FK `(import_run_id, user_id)` **on delete cascade**), position, url (http(s)), canonical_url (https; **unique per run**), title (≤500), folder_path (≤1000), resource_type, source_added_at, already_in_library | Short-lived staging rows; deleted when the run is confirmed, cancelled or expires. No UPDATE grant. |

## Study features
| Table | Key columns | Notes |
|---|---|---|
| `focus_timers` | user_id (primary key: at most one timer each), kind (study/work), subject_id, quest_id, project_id, topic (≤160), session_type, mode (stopwatch/pomodoro), focus_minutes (5–180), break_minutes (1–60), earlier_minutes (0–720), started_at, running_since (null while paused), elapsed_seconds | A work timer may link only to a project, a study timer only to a subject and a quest. `authenticated` may only read |
| `focus_records` | kind, learning_session_id or coding_session_id (exactly one; cascade), record_date (UTC day), focused_seconds (1–86400), session_seconds | Timed focus, one row per session and UTC day. The only source for rankings. Goes when its session is permanently deleted. `authenticated` may only read |
| `plan_blocks` | title (1–160), block_date, start_time, duration_minutes (5–1440), subject_id, task_id, repeat_days (1 = Monday to 7 = Sunday), repeat_until, skipped_dates (≤400) | Dates and times are local to the profile timezone. A series is one row; `repeat_until` needs `repeat_days` |
| `exams` | title (1–180), exam_date, exam_time (optional), subject_id, assessment_id (the result), result_skipped, notes (≤2000) | Local dates. Deleting the subject or the assessment keeps the exam |

Links to subjects, quests, projects, tasks and assessments include `user_id` and are cleared when the target is deleted.

| Timer function | Does |
|---|---|
| `lifeos_focus_start(…)` | Starts the caller's timer; null when one exists, so two devices cannot start two |
| `lifeos_focus_set_running(timer, running)` | Pauses or continues |
| `lifeos_focus_finish(timer, minutes, notes)` | In one step saves a learning session (study) or coding session (work), writes the focus records and removes the timer. Answers `saved`, `missing`, `too_short` (under a minute) or `confirm_length` (over four hours). `minutes` can only shorten |
| `lifeos_focus_discard(timer)` | Removes the timer without saving |
| `lifeos_focus_seconds(…)` | Internal: focus in an elapsed time, without Pomodoro breaks. Mirrored by `focusSeconds` in `focus-domain.ts` |

## Sharing and rankings
| Table | Key columns | Notes |
|---|---|---|
| `public_profiles` | user_id (primary key), profile_id (the id other people see), public_name (2–40), on_leaderboard (default false), show_subject (default false) | Names are unique by `lifeos_name_key`: letter case, width, kinds of space and invisible characters do not make a different name. No DELETE grant |
| `study_groups` | user_id (the manager), name (1–80) | Written only by functions |
| `group_members` | PK (group_id, user_id); user_id → public_profiles, so members have a public name | At most 50 per group and 20 groups per user, enforced by the functions |
| `group_invites` | group_id (primary key: one working invitation each), token, expires_at (null = never) | Making a new one, removing a member or a change of manager ends the old one |

| Function | Returns or does |
|---|---|
| `lifeos_leaderboard(period, kind, group)` | The first 100 places plus the caller's own row; app-wide when `group` is null. Equal times share a place. Empty for a group the caller is not in |
| `lifeos_public_profile(profile)` | One row per period. No rows for an unknown or hidden profile; owners always see their own |
| `lifeos_group_create`, `_rename`, `_delete`, `_invite_reset`, `_remove` | Create a group; the other four work only for its manager |
| `lifeos_group_invite_info`, `lifeos_group_join`, `lifeos_group_leave` | Reading an invitation never joins. When the manager leaves, the longest-standing member takes over; the last member out deletes the group |
| `lifeos_my_groups()`, `lifeos_group_status(group)` | The caller's groups; the members of one of them with their timer state |
| `lifeos_period_start(period)`, `lifeos_focus_totals(since, kind)` | Internal, not callable by clients. Periods are UTC, weeks start on Monday; a day counts 16 hours at most; sessions in Recently deleted do not count; shortening a session lowers its time |

Access rules for these functions: [SECURITY.md](SECURITY.md).

## Legacy tables kept unchanged
`rabbit_holes`, `rabbit_hole_resources`, `rabbit_hole_experiments`, `study_sessions` are preserved and unused by the app. `knowledge_notes` is reused by the Notes page.

## Rollback notes
The three study migrations are undone in reverse order. Export the data first; the live database is in use.
- 20261229120000: drop `public_profiles_name_seen_check` and `study_groups_name_seen_check`, drop the index `public_profiles_name_key` and create it again on `lower(public_name)`, then drop `lifeos_name_key(text)`. Creating the old index fails if two saved names have become equal under it.
- 20261229110000: drop the ranking, profile and group functions, then `group_invites`, `group_members`, `study_groups` and `public_profiles`. Sharing choices and groups are lost; no other record is.
- 20261229100000: only after the one above. Drop the `lifeos_focus_*` functions, `focus_records`, `focus_timers`, `plan_blocks` and `exams`; drop the view, restore the view and guard from `20261126120000`, then drop `learning_sessions.subject_id`. Sessions saved by the timer stay; planned blocks, exams, timed focus and subject links are lost.
- 20261230090000: first deploy code that does not read the columns. Create `lifeos_complete_repeating_task` again from `20261222100000` with `create or replace`, then drop `tasks.subject_id` and `knowledge_notes.subject_id`. The to-dos and notes stay; only their subject is lost.
- 20261222110000: nothing to undo for behaviour; to restore the old text, run the same `alter policy` statements with `auth.uid()`.
- 20261222100000: `drop function public.lifeos_complete_repeating_task(uuid, timestamptz, timestamptz);` The app falls back to two separate writes.
- 20261126130000: drop the `resource_source_records.import_run_id` column (and its FK and index), then `import_candidates` and `import_runs`. Resources created by imports are unaffected.
- 20261126120000: drop `quest_resources`, `resource_source_records`, the `learning_sessions.resource_id` column (after recreating the M2 view and guard), and `learning_resources`.
- 20261126110000: drop `active_learning_sessions`, the `lifeos_preserve_session_topics` trigger on side_quests, `learning_sessions`, and both functions.
- 20261126100000: no automatic down migration. If never used, drop `quest_notes`, `quest_milestones`, `quest_objectives`, `side_quests` and `lifeos_reject_truncate()`; no legacy object depends on them.
- 20261126090000: `grant execute on function public.lifeos_handle_new_user() to public, anon, authenticated;` restores the previous state (not recommended).
