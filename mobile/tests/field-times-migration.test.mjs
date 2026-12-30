// Runs supabase/migrations/20261229140000_field_edit_times.sql, after the others, in a real Postgres in memory.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabase } from '../scripts/build-local-schema.mjs'

const USER = '11111111-1111-4111-8111-111111111111'
const TASK = '22222222-2222-4222-8222-222222222222'
const database = await createDatabase()
const one = async (sql, values) => (await database.query(sql, values)).rows[0]

await database.query('insert into neon_auth."user" (id, email) values ($1, $2)', [USER, 'a@example.com'])
await database.query('insert into public.profiles (id, display_name) values ($1, $2)', [USER, 'A'])
await database.exec(`set request.uid = '${USER}'; set role authenticated;`)

const reset = async () => {
  await database.query('delete from public.tasks')
  return one('insert into public.tasks (id, user_id, title) values ($1, $2, $3) returning field_times', [TASK, USER, 'Start'])
}
const age = (row, field) => Date.now() - Date.parse(row.field_times[field])

test('a save from the website is stamped with the current time, for changed fields only', async () => {
  assert.deepEqual((await reset()).field_times, {})
  const row = await one("update public.tasks set title = 'Read', priority = priority where id = $1 returning field_times", [TASK])
  assert.deepEqual(Object.keys(row.field_times), ['title'])
  assert.ok(Math.abs(age(row, 'title')) < 5000)
})

test('the phone\'s own time is stored, and a later website save replaces it', async () => {
  await reset()
  const sent = await one("update public.tasks set title = 'Phone', field_times = $2 where id = $1 returning field_times", [TASK, { title: '2026-12-01T10:00:00.000Z' }])
  assert.equal(Date.parse(sent.field_times.title), Date.parse('2026-12-01T10:00:00Z'))
  const web = await one("update public.tasks set title = 'Web' where id = $1 returning field_times", [TASK])
  assert.ok(Math.abs(age(web, 'title')) < 5000)
})

test('a time in the future becomes now, and unchanged fields keep their time', async () => {
  await reset()
  await database.query("update public.tasks set priority = 'high', field_times = $2 where id = $1", [TASK, { priority: '2026-12-02T10:00:00Z' }])
  const row = await one("update public.tasks set title = 'Read', field_times = $2 where id = $1 returning field_times", [TASK, { title: '2099-01-01T00:00:00Z', priority: '2026-12-20T10:00:00Z' }])
  assert.ok(Math.abs(age(row, 'title')) < 5000)
  assert.equal(Date.parse(row.field_times.priority), Date.parse('2026-12-02T10:00:00Z'))
})

test('field_times must be an object', async () => {
  await reset()
  await assert.rejects(database.query("insert into public.tasks (user_id, title, field_times) values ($1, 'x', '[]')", [USER]), /field_times_check/)
})

test('a deleted learning session can still be restored, and completing a repeating task is stamped', async () => {
  const { id } = await one("insert into public.learning_sessions (user_id, topic, pillar, session_type, started_at, duration_minutes) values ($1, 'Maths', 'intellectual', 'study', now(), 30) returning id", [USER])
  const gone = await one('update public.learning_sessions set deleted_at = now() where id = $1 returning field_times', [id])
  assert.deepEqual(Object.keys(gone.field_times), ['deleted_at'])
  const back = await one('update public.learning_sessions set deleted_at = null, field_times = $2 where id = $1 returning deleted_at', [id, { deleted_at: '2026-12-29T00:00:00Z' }])
  assert.equal(back.deleted_at, null)

  await reset()
  await database.query("update public.tasks set recurrence = '{\"every\":\"daily\"}', due_at = '2026-01-01T10:00:00Z' where id = $1", [TASK])
  const { done } = await one("select public.lifeos_complete_repeating_task($1, '2026-01-01T10:00:00Z', '2027-01-02T10:00:00Z') as done", [TASK])
  assert.equal(done, true)
  const row = await one('select field_times from public.tasks where id = $1', [TASK])
  assert.ok(row.field_times.status && row.field_times.completed_at)
})

test('every table the app can update has the column and the trigger', async () => {
  const { rows } = await database.query(`
    select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'lifeos_updated_at')
      and not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'lifeos_field_times')
    order by 1`)
  const without = [
    // Unused tables, and import records that only the import itself writes.
    'import_runs', 'rabbit_hole_experiments', 'rabbit_hole_resources', 'rabbit_holes', 'resource_source_records', 'study_sessions',
    // Study features that only the website has.
    'exams', 'plan_blocks', 'public_profiles',
  ]
  assert.deepEqual(rows.map(({ name }) => name).filter((name) => !without.includes(name)), [])
})
