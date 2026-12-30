// Runs the app's own services and actions against a real database, as signed-in users: import failure and
// retry, lists longer than the API row cap, repeating tasks. Same environment variables as the other
// integration tests; see docs/TESTING.md. Every row it creates is removed again.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { load, runAction } from '../helpers/app-modules.mjs'

const env = process.env
const URL_BASE = env.LIFEOS_TEST_SUPABASE_URL
const KEY = env.LIFEOS_TEST_SUPABASE_ANON_KEY
const PROD_REF = env.LIFEOS_PRODUCTION_PROJECT_REF
const configured = Boolean(URL_BASE && KEY && PROD_REF && env.LIFEOS_TEST_USER_A_EMAIL && env.LIFEOS_TEST_USER_B_EMAIL)
if (configured && URL_BASE.includes(PROD_REF)) throw new Error('Refusing to run against the production project')
const options = { skip: configured ? false : 'staging test environment variables are not set' }

/** A signed-in client whose requests can be broken: `before` never sends them, `after` loses the reply. */
async function signIn(email, password) {
  let broken = null
  const db = createClient(URL_BASE, KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const hit = broken && String(input).includes(`/rest/v1/${broken.table}`) && init.method === broken.method
        if (hit && broken.when === 'after') await fetch(input, init)
        if (hit) return new Response(JSON.stringify({ code: 'XX000', message: 'injected failure' }), { status: 500 })
        return fetch(input, init)
      },
    },
  })
  const { data, error } = await db.auth.signInWithPassword({ email, password })
  assert.equal(error, null, `sign-in failed: ${error?.message}`)
  return { db, id: data.user.id, breakOn: (call) => { broken = call } }
}
const signInA = () => signIn(env.LIFEOS_TEST_USER_A_EMAIL, env.LIFEOS_TEST_USER_A_PASSWORD)
const signInB = () => signIn(env.LIFEOS_TEST_USER_B_EMAIL, env.LIFEOS_TEST_USER_B_PASSWORD)

const ok = ({ data, error }) => {
  assert.equal(error, null, error?.message)
  return data
}
async function insertAll(db, table, rows) {
  for (let i = 0; i < rows.length; i += 1000) ok(await db.from(table).insert(rows.slice(i, i + 1000)))
}
const count = async (query) => {
  const { count: rows, error } = await query
  assert.equal(error, null)
  return rows
}

async function stagedImport(t, user, size, tag) {
  const run = ok(await user.db.from('import_runs').insert({ user_id: user.id, provider: 'chrome_html', file_name: 'qa.html', items_seen: size, items_staged: size }).select('id').single())
  const quest = ok(await user.db.from('side_quests').insert({ user_id: user.id, title: `QA ${tag}` }).select('id').single())
  t.after(async () => {
    user.breakOn(null)
    ok(await user.db.from('side_quests').delete().eq('id', quest.id))
    ok(await user.db.from('import_runs').delete().eq('id', run.id))
    ok(await user.db.from('learning_resources').delete().like('canonical_url', `https://${tag}.example.com/%`))
  })
  await insertAll(user.db, 'import_candidates', Array.from({ length: size }, (_, position) => {
    const url = `https://${tag}.example.com/${position}`
    return { user_id: user.id, import_run_id: run.id, position, url, canonical_url: url, title: `Link ${position}`, resource_type: 'article' }
  }))
  const exact = { count: 'exact', head: true }
  const totals = async () => ({
    staged: await count(user.db.from('import_candidates').select('id', exact).eq('import_run_id', run.id)),
    resources: await count(user.db.from('learning_resources').select('id', exact).like('canonical_url', `https://${tag}.example.com/%`)),
    sources: await count(user.db.from('resource_source_records').select('id', exact).eq('import_run_id', run.id)),
    linked: await count(user.db.from('quest_resources').select('quest_id', exact).eq('quest_id', quest.id)),
  })
  return { run, quest, totals }
}

test('imports', options, async (t) => {
  const { confirmImportAction } = await load('features/imports/import-actions.ts')
  const { getImportRunData } = await load('features/imports/import-service.ts')
  const user = await signInA()
  const confirm = (staged, candidates) => runAction(confirmImportAction, user.db, { runId: staged.run.id, questId: staged.quest.id, candidate: candidates.map(({ id }) => id) })

  const steps = [
    ['reading the staged links', 'import_candidates', 'GET'],
    ['saving resources', 'learning_resources', 'POST'],
    ['recording sources', 'resource_source_records', 'POST'],
    ['attaching to the quest', 'quest_resources', 'POST'],
    ['finishing the run', 'import_runs', 'PATCH'],
  ]
  for (const [step, table, method] of steps) {
    for (const when of ['before', 'after']) {
      if (method === 'GET' && when === 'after') continue
      await t.test(`${step} fails (${when} the database acts): links are kept, a retry makes no duplicates`, async (t) => {
        const staged = await stagedImport(t, user, 3, `qa-${table.replaceAll('_', '-')}-${when}`)
        const { candidates } = await getImportRunData(user.db, user.id, staged.run.id)
        const page = `/library/import/${staged.run.id}`

        user.breakOn({ table, method, when })
        assert.equal(await confirm(staged, candidates), `${page}?notice=import-incomplete`)
        user.breakOn(null)
        assert.equal((await staged.totals()).staged, 3)

        const retried = await confirm(staged, candidates)
        const { staged: left, ...saved } = await staged.totals()
        assert.deepEqual(saved, { resources: 3, sources: 3, linked: 3 })
        const run = ok(await user.db.from('import_runs').select('status,items_imported,items_duplicate').eq('id', staged.run.id).single())
        assert.deepEqual(run, { status: 'completed', items_imported: 3, items_duplicate: 0 })
        // When only the last reply was lost, the run is already completed and the retry says so.
        if (table === 'import_runs' && when === 'after') assert.match(retried, /notice=import-not-staged$/)
        else assert.deepEqual([retried, left], [`${page}?notice=import-completed`, 0])
      })
    }
  }

  await t.test('the largest import is reviewed and saved completely', async (t) => {
    const staged = await stagedImport(t, user, 5000, 'qa-large')
    const cut = ok(await user.db.from('import_candidates').select('id').eq('import_run_id', staged.run.id).limit(5000))
    assert.equal(cut.length, 1000, 'the API is expected to cut a single request at 1,000 rows')
    const { candidates } = await getImportRunData(user.db, user.id, staged.run.id)
    assert.deepEqual(candidates.map(({ position }) => position), Array.from({ length: 5000 }, (_, i) => i))
    assert.match(await confirm(staged, candidates), /notice=import-completed$/)
    assert.deepEqual(await staged.totals(), { staged: 0, resources: 5000, sources: 5000, linked: 5000 })
  })
})

test('Home ranks more open tasks than one request returns', options, async (t) => {
  const { getDashboardData } = await load('features/dashboard/dashboard-service.ts')
  const user = await signInA()
  t.after(async () => ok(await user.db.from('tasks').delete().like('title', 'QA home %')))
  const later = new Date(Date.now() + 5 * 86_400_000).toISOString()
  await insertAll(user.db, 'tasks', Array.from({ length: 1500 }, (_, i) => ({ user_id: user.id, title: `QA home filler ${i}`, priority: 'low', due_at: later })))
  await insertAll(user.db, 'tasks', [
    { user_id: user.id, title: 'QA home undated', priority: 'high' },
    { user_id: user.id, title: 'QA home overdue', priority: 'low', due_at: new Date(Date.now() - 5 * 86_400_000).toISOString() },
  ])
  const data = await getDashboardData(user.db, user.id)
  assert.equal(data.hasLoadError, false)
  assert.deepEqual(data.tasks.slice(0, 2).map(({ title }) => title), ['QA home overdue', 'QA home undated'])
})

test('to-dos and notes linked to a subject', options, async (t) => {
  const { setTaskStatusAction } = await load('features/tasks/task-actions.ts')
  const [user, other] = [await signInA(), await signInB()]
  t.after(async () => {
    for (const { db } of [user, other]) {
      ok(await db.from('tasks').delete().like('title', 'QA subject %'))
      ok(await db.from('knowledge_notes').delete().like('title', 'QA subject %'))
      ok(await db.from('subjects').delete().like('name', 'QA subject %'))
    }
  })
  const newSubject = async (owner, name) => ok(await owner.db.from('subjects').insert({ user_id: owner.id, name }).select('id').single()).id
  const mine = await newSubject(user, 'QA subject mine')
  const theirs = await newSubject(other, 'QA subject theirs')

  await t.test('another user\'s subject is refused', async () => {
    for (const table of ['tasks', 'knowledge_notes']) {
      const { error } = await user.db.from(table).insert({ user_id: user.id, title: 'QA subject refused', subject_id: theirs })
      assert.equal(error?.code, '23503', table)
    }
  })

  await t.test('the next occurrence of a repeating to-do keeps the subject', async () => {
    const due = new Date(Date.now() - 3_600_000).toISOString()
    const task = ok(await user.db.from('tasks').insert({ user_id: user.id, title: 'QA subject repeat', due_at: due, recurrence: { every: 'daily' }, subject_id: mine }).select('id').single())
    assert.match(await runAction(setTaskStatusAction, user.db, { taskId: task.id, intent: 'complete' }), /notice=task-complete-repeat$/)
    const rows = ok(await user.db.from('tasks').select('status,subject_id').eq('title', 'QA subject repeat').order('status'))
    assert.deepEqual(rows, [{ status: 'done', subject_id: mine }, { status: 'todo', subject_id: mine }])
  })

  await t.test('deleting the subject keeps the to-dos and the note, without a subject', async () => {
    ok(await user.db.from('knowledge_notes').insert({ user_id: user.id, title: 'QA subject note', subject_id: mine }))
    ok(await user.db.from('subjects').delete().eq('id', mine))
    assert.deepEqual(ok(await user.db.from('tasks').select('subject_id').eq('title', 'QA subject repeat')), [{ subject_id: null }, { subject_id: null }])
    assert.deepEqual(ok(await user.db.from('knowledge_notes').select('subject_id').eq('title', 'QA subject note')), [{ subject_id: null }])
  })
})

test('completing a repeating task', options, async (t) => {
  const { setTaskStatusAction } = await load('features/tasks/task-actions.ts')
  const [user, other] = [await signInA(), await signInB()]
  const due = new Date(Date.now() - 3_600_000).toISOString()
  const newTask = async (title) => ok(await user.db.from('tasks').insert({ user_id: user.id, title, due_at: due, recurrence: { every: 'daily' } }).select('id').single()).id
  const statuses = async (title) => ok(await user.db.from('tasks').select('status').eq('title', title).order('status')).map(({ status }) => status)
  t.after(async () => ok(await user.db.from('tasks').delete().like('title', 'QA repeat %')))

  await t.test('two submits at once complete it once and create one next task', async () => {
    const taskId = await newTask('QA repeat twice')
    const submit = () => runAction(setTaskStatusAction, user.db, { taskId, intent: 'complete' })
    const notices = await Promise.all([submit(), submit()])
    for (const notice of notices) assert.match(notice, /notice=task-complete(-repeat)?$/)
    assert.deepEqual(await statuses('QA repeat twice'), ['done', 'todo'])
  })

  await t.test('another user can neither complete it through the app nor through the function', async (t) => {
    const taskId = await newTask('QA repeat private')
    assert.match(await runAction(setTaskStatusAction, other.db, { taskId, intent: 'complete' }), /notice=record-not-found$/)
    const { data, error } = await other.db.rpc('lifeos_complete_repeating_task', { p_task_id: taskId, p_expected_due_at: due, p_next_due_at: new Date().toISOString() })
    assert.deepEqual(await statuses('QA repeat private'), ['todo'])
    if (error?.code === 'PGRST202') return t.skip('the function is not on this database')
    assert.equal(error, null)
    assert.equal(data, false)
  })
})
