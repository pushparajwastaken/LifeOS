import assert from 'node:assert/strict'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { confirmImportAction } = await load('features/imports/import-actions.ts')
const { getImportRunData, chunkByLength } = await load('features/imports/import-service.ts')
const { QUEST_NOTICES } = await load('features/quests/quest-notices.ts')

const RUN = '11111111-1111-4111-8111-111111111111'
const QUEST = '22222222-2222-4222-8222-222222222222'
const candidateId = (i) => `33333333-3333-4333-8333-${String(i).padStart(12, '0')}`
const owned = { user_id: 'user-1' }

function workspace(count = 3) {
  return fakeSupabase({
    profiles: [{ id: 'user-1', timezone: 'Asia/Kolkata' }],
    side_quests: [{ id: QUEST, title: 'Quest', ...owned }],
    import_runs: [{ id: RUN, ...owned, provider: 'chrome_html', status: 'staged', error_code: null, items_imported: 0, items_duplicate: 0, completed_at: null, created_at: new Date(Date.now() - 60_000).toISOString(), expires_at: new Date(Date.now() + 3_600_000).toISOString() }],
    import_candidates: Array.from({ length: count }, (_, i) => ({ id: candidateId(i), ...owned, import_run_id: RUN, position: i, url: `https://example.com/${i}`, canonical_url: `https://example.com/${i}`, title: `Link ${i}`, folder_path: null, resource_type: 'article', already_in_library: false })),
    learning_resources: [],
    resource_source_records: [],
    quest_resources: [],
  })
}

const confirm = (db, count = 3) => runAction(confirmImportAction, db, { runId: RUN, candidate: Array.from({ length: count }, (_, i) => candidateId(i)), questId: QUEST })
const PAGE = `/library/import/${RUN}`

test('a successful import saves everything and clears the staged links', async () => {
  const db = workspace()
  assert.equal(await confirm(db), `${PAGE}?notice=import-completed`)
  assert.equal(db.tables.learning_resources.length, 3)
  assert.equal(db.tables.resource_source_records.length, 3)
  assert.equal(db.tables.quest_resources.length, 3)
  assert.equal(db.tables.import_candidates.length, 0)
  assert.equal(db.tables.import_runs[0].status, 'completed')
  assert.equal(db.tables.import_runs[0].items_imported, 3)
})

const steps = {
  'reading the staged links': { table: 'import_candidates', operation: 'select' },
  'saving resources': { table: 'learning_resources', operation: 'upsert' },
  'recording sources': { table: 'resource_source_records', operation: 'upsert' },
  'attaching to the quest': { table: 'quest_resources', operation: 'upsert' },
  'finishing the run': { table: 'import_runs', operation: 'update' },
}
for (const [step, call] of Object.entries(steps)) {
  test(`a failure while ${step} keeps the staged links, and a retry finishes without duplicates`, async () => {
    const db = workspace()
    db.fail(call)
    assert.equal(await confirm(db), `${PAGE}?notice=import-incomplete`)
    assert.equal(db.tables.import_candidates.length, 3)
    assert.equal(db.tables.import_runs[0].status, 'staged')

    db.heal()
    assert.equal(await confirm(db), `${PAGE}?notice=import-completed`)
    assert.equal(db.tables.learning_resources.length, 3)
    assert.equal(db.tables.resource_source_records.length, 3)
    assert.equal(db.tables.quest_resources.length, 3)
    assert.equal(db.tables.import_candidates.length, 0)
    const [run] = db.tables.import_runs
    assert.deepEqual([run.status, run.items_imported, run.items_duplicate], ['completed', 3, 0], 'counts cover both attempts')
  })
}

test('a failure while looking up existing resources keeps the staged links', async () => {
  const db = workspace()
  db.tables.learning_resources.push({ id: 'old', ...owned, canonical_url: 'https://example.com/0', title: 'Mine', origin: 'manual', created_at: '2026-01-01T00:00:00Z' })
  db.fail({ table: 'learning_resources', operation: 'select' })
  assert.equal(await confirm(db), `${PAGE}?notice=import-incomplete`)
  assert.equal(db.tables.import_candidates.length, 3)

  db.heal()
  assert.equal(await confirm(db), `${PAGE}?notice=import-completed`)
  assert.equal(db.tables.learning_resources.find((row) => row.id === 'old').title, 'Mine', 'existing resources are not overwritten')
  assert.deepEqual([db.tables.import_runs[0].items_imported, db.tables.import_runs[0].items_duplicate], [2, 1])
})

test('a run finished by another request is reported, not repeated', async () => {
  const db = workspace()
  const original = db.from
  db.from = (table) => {
    if (table === 'quest_resources') db.tables.import_runs[0].status = 'completed'
    return original(table)
  }
  assert.equal(await confirm(db), `${PAGE}?notice=import-not-staged`)
})

test('the review shows every staged link up to the import limit', async () => {
  const db = workspace(5000)
  const data = await getImportRunData(db, 'user-1', RUN)
  assert.equal(data.candidates.length, 5000)
  assert.deepEqual(data.candidates.map((row) => row.position), Array.from({ length: 5000 }, (_, i) => i))
})

test('long links are looked up in requests small enough for a URL', () => {
  const links = Array.from({ length: 50 }, (_, i) => `https://example.com/${'é'.repeat(300)}/${i}`)
  const parts = chunkByLength(links, 200, 6000)
  assert.deepEqual(parts.flat(), links)
  for (const part of parts) assert.ok(part.length === 1 || encodeURIComponent(part.join(',')).length <= 6000)
  assert.deepEqual(chunkByLength(['a', 'b', 'c'], 2, 6000), [['a', 'b'], ['c']])
})

test('the new notice has a message', () => {
  assert.equal(QUEST_NOTICES['import-incomplete'].tone, 'error')
})
