// Runs supabase/migrations/20261229130000_delete_own_account.sql, after the others, in a real Postgres in memory.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createDatabase } from '../scripts/build-local-schema.mjs'

const [LEAVING, STAYING] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']
const database = await createDatabase()
const rows = async (sql, values) => (await database.query(sql, values)).rows
const as = (role, user = '') => database.exec(`reset role; set request.uid = '${user}'; ${role ? `set role ${role};` : ''}`)

/** One of each record, linked to each other the way the app links them. */
async function fill(user) {
  await as('')
  await database.query('insert into neon_auth."user" (id, email) values ($1, $2)', [user, `${user}@example.com`])
  await as('authenticated', user)
  const add = async (table, values) => {
    const names = Object.keys(values)
    return (await rows(`insert into public.${table} (user_id, ${names.join(', ')}) values ($1, ${names.map((_, index) => `$${index + 2}`).join(', ')}) returning id`, [user, ...Object.values(values)]))[0].id
  }
  await database.query('insert into public.profiles (id, display_name) values ($1, $2)', [user, 'A'])
  await add('tasks', { title: 'Task' })
  const quest = await add('side_quests', { title: 'Quest' })
  await add('quest_milestones', { quest_id: quest, title: 'Step' })
  const note = await add('knowledge_notes', { title: 'Note' })
  const other = await add('knowledge_notes', { title: 'Other' })
  await database.query('insert into public.quest_notes (user_id, quest_id, note_id) values ($1, $2, $3)', [user, quest, note])
  await database.query("insert into public.knowledge_links (user_id, source_note_id, target_note_id, relation_type) values ($1, $2, $3, 'related')", [user, note, other])
  const resource = await add('learning_resources', { url: 'https://example.com', canonical_url: 'https://example.com/', title: 'Link', resource_type: 'article' })
  await add('learning_sessions', { quest_id: quest, resource_id: resource, topic: 'Maths', session_type: 'study', started_at: '2026-12-01T10:00:00Z', duration_minutes: 30 })
}
const TABLES = (await rows("select c.relname as name, exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'user_id') as owned from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'"))
const count = async (user) => {
  await as('')
  let total = 0
  for (const { name, owned } of TABLES) total += (await rows(`select count(*)::int as n from public.${name} where ${owned ? 'user_id' : 'id'} = $1`, [user]))[0].n
  return total
}

await fill(LEAVING)
await fill(STAYING)

test('nobody can call it without being signed in', async () => {
  await as('anonymous')
  await assert.rejects(database.query('select public.lifeos_delete_own_account()'), /permission denied/)
  await as('authenticated')
  await assert.rejects(database.query('select public.lifeos_delete_own_account()'), /Not signed in/)
})

test('it removes the caller and all their records, linked ones too, and nobody else', async () => {
  const before = await count(STAYING)
  assert.ok((await count(LEAVING)) >= 10)
  await as('authenticated', LEAVING)
  assert.deepEqual(await rows('select public.lifeos_delete_own_account() as gone'), [{ gone: true }])
  assert.equal(await count(LEAVING), 0)
  assert.equal(await count(STAYING), before)
  assert.deepEqual(await rows('select id from neon_auth."user"'), [{ id: STAYING }])
  await as('authenticated', LEAVING)
  assert.deepEqual(await rows('select public.lifeos_delete_own_account() as gone'), [{ gone: false }])
})

test('every table is removed with its owner', async () => {
  await as('')
  // Directly, or through another record of the same person that goes with it.
  const kept = await rows(`with recursive removed(id) as (
      select 'neon_auth."user"'::regclass::oid
      union select k.conrelid from pg_constraint k join removed on k.confrelid = removed.id where k.contype = 'f' and k.confdeltype = 'c'
    )
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.oid not in (select id from removed)`)
  assert.deepEqual(kept, [])
})

test('the function can only ever remove the caller', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261229130000_delete_own_account.sql', import.meta.url), 'utf8')
  assert.equal(sql.match(/^\s*delete from .*$/gm).join().trim(), 'delete from auth.users where id = caller;')
  assert.match(sql, /set search_path = ''/)
})
