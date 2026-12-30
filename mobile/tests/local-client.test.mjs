import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { SCHEMA, USER, defaultValue, memoryDisk, phone } from './helpers/local.mjs'

const { runAction } = await load('src/platform/run-action.ts')
const { matchesLike } = await load('src/offline/query.ts')
const tasks = await load('../features/tasks/task-actions.ts')
const { getTasksPageData } = await load('../features/tasks/task-service.ts')

const all = { view: 'all', pillar: null, query: null }
const DAY = 86_400_000

test('every default in the database has a value on the phone', () => {
  const tools = { newId: () => 'id', now: () => new Date(0) }
  for (const [table, { columns }] of Object.entries(SCHEMA)) for (const [name, column] of Object.entries(columns)) {
    if (column.default) assert.doesNotThrow(() => defaultValue(column.default, tools), `${table}.${name}`)
  }
})

test('add, edit, start, finish, reopen and delete a task with the website\'s own actions', async () => {
  const { client, rows } = await phone()
  assert.equal((await runAction(tasks.createTaskPageAction, { title: 'Read', dueDate: '2027-01-05', dueTime: '09:30', estimatedMinutes: '30' })).notice, 'task-created')
  const [{ id: taskId }] = rows('tasks')
  assert.equal((await runAction(tasks.updateTaskAction, { taskId, title: 'Read more', priority: 'high' })).notice, 'task-updated')
  for (const [intent, status] of [['start', 'in_progress'], ['complete', 'done'], ['reopen', 'todo']]) {
    await runAction(tasks.setTaskStatusAction, { taskId, intent })
    assert.equal(rows('tasks')[0].status, status)
  }
  const page = await getTasksPageData(client, USER, all, 'Asia/Kolkata')
  assert.equal(page.hasLoadError, false)
  assert.deepEqual([page.tasks[0].title, page.tasks[0].priority, page.counts.open], ['Read more', 'high', 1])
  assert.equal((await runAction(tasks.deleteTaskAction, { taskId, confirm: 'delete' })).notice, 'task-deleted')
  assert.equal(rows('tasks').length, 0)
})

test('completing a repeating task twice adds one next task', async () => {
  const { rows, store } = await phone()
  await runAction(tasks.createTaskPageAction, { title: 'Water plants', dueDate: '2026-01-01', repeat: 'daily' })
  const taskId = rows('tasks')[0].id
  const results = await Promise.all([1, 2].map(() => runAction(tasks.setTaskStatusAction, { taskId, intent: 'complete' })))
  assert.deepEqual(results.map(({ notice }) => notice).sort(), ['task-complete', 'task-complete-repeat'])
  assert.deepEqual(rows('tasks').map(({ status }) => status).sort(), ['done', 'todo'])
  const edit = store.edits.at(-1)
  assert.equal(edit.next.id, rows('tasks').find(({ status }) => status === 'todo').id)
})

test('changes and unsent edits are still there after the app restarts', async () => {
  const disk = memoryDisk()
  await phone({ disk })
  await runAction(tasks.createTaskPageAction, { title: 'Read' })
  const again = await phone({ disk })
  assert.equal(again.rows('tasks')[0].title, 'Read')
  assert.deepEqual(again.store.edits.map(({ table, kind }) => `${kind} ${table}`), ['insert profiles', 'insert tasks'])
})

test('when the phone cannot save, nothing changes and the failure is reported', async () => {
  const { disk, rows, store } = await phone()
  disk.fail = true
  await assert.rejects(runAction(tasks.createTaskPageAction, { title: 'Read' }), /disk full/)
  assert.equal(rows('tasks').length, 0)
  assert.equal(store.edits.length, 1)
})

test('an edit records only what changed, with the old value', async () => {
  const { store, client } = await phone()
  const { data } = await client.from('tasks').insert({ user_id: USER, title: 'A' }).select('id').single()
  await client.from('tasks').update({ title: 'B', priority: 'medium' }).eq('id', data.id)
  const { values, base } = store.edits.at(-1)
  assert.deepEqual([values, base], [{ title: 'B' }, { title: 'A' }])
})

test('deleting removes and unlinks the same records as the database', async () => {
  const { client, rows, store } = await phone()
  const add = async (table, values) => (await client.from(table).insert({ user_id: USER, ...values }).select('id').single()).data.id
  const quest = await add('side_quests', { title: 'Learn Go' })
  const note = await add('knowledge_notes', { title: 'Notes', body: '' })
  await client.from('quest_notes').insert({ user_id: USER, quest_id: quest, note_id: note })
  await client.from('learning_sessions').insert({ user_id: USER, quest_id: quest, session_type: 'study', started_at: '2026-12-01T10:00:00Z', duration_minutes: 30 })
  const { error } = await client.from('side_quests').delete().eq('id', quest)
  assert.equal(error, null)
  assert.deepEqual([rows('side_quests').length, rows('quest_notes').length, rows('knowledge_notes').length], [0, 0, 1])
  assert.deepEqual([rows('learning_sessions')[0].quest_id, rows('learning_sessions')[0].topic], [null, 'Learn Go'])
  assert.equal(store.edits.filter(({ kind }) => kind === 'delete').length, 1)
})

test('duplicates and links to missing records are refused with the database\'s codes', async () => {
  const { client } = await phone()
  const review = { user_id: USER, review_date: '2026-12-01' }
  await client.from('daily_reviews').insert(review)
  assert.equal((await client.from('daily_reviews').insert(review)).error.code, '23505')
  assert.equal((await client.from('quest_notes').insert({ user_id: USER, quest_id: USER, note_id: USER })).error.code, '23503')
  assert.equal((await client.from('tasks').insert({ user_id: USER, title: null })).error.code, '23502')
})

test('saving a review again updates it instead of adding one', async () => {
  const { client, rows } = await phone()
  for (let turn = 0; turn < 2; turn += 1) assert.equal((await client.from('daily_reviews').upsert({ user_id: USER, review_date: '2026-12-01' }, { onConflict: 'user_id,review_date' })).error, null)
  assert.equal(rows('daily_reviews').length, 1)
})

test('linked records are read in both directions', async () => {
  const { client } = await phone()
  const add = async (table, values) => (await client.from(table).insert({ user_id: USER, ...values }).select('id').single()).data.id
  const [a, b] = [await add('knowledge_notes', { title: 'A', body: '' }), await add('knowledge_notes', { title: 'B', body: '' })]
  const quest = await add('side_quests', { title: 'Q' })
  await client.from('quest_notes').insert({ user_id: USER, quest_id: quest, note_id: a })
  await client.from('knowledge_links').insert({ user_id: USER, source_note_id: a, target_note_id: b })
  const down = await client.from('knowledge_notes').select('title,quest_notes(side_quests(id,title))').eq('id', a).single()
  assert.deepEqual(down.data, { title: 'A', quest_notes: [{ side_quests: { id: quest, title: 'Q' } }] })
  const link = await client.from('knowledge_links').select('knowledge_notes!knowledge_links_target_owner_fk(title)').single()
  assert.deepEqual(link.data, { knowledge_notes: { title: 'B' } })
})

test('times are compared as moments, and empty values match nothing', async () => {
  const { client } = await phone()
  await client.from('tasks').insert([{ user_id: USER, title: 'A', due_at: '2027-01-01T00:00:00+00:00' }, { user_id: USER, title: 'B' }])
  const titles = async (query) => (await query).data.map(({ title }) => title)
  assert.deepEqual(await titles(client.from('tasks').select('title').eq('due_at', '2027-01-01T05:30:00.000+05:30')), ['A'])
  assert.deepEqual(await titles(client.from('tasks').select('title').neq('due_at', '2026-01-01T00:00:00Z')), ['A'])
  assert.deepEqual(await titles(client.from('tasks').select('title').is('due_at', null)), ['B'])
  assert.deepEqual(await titles(client.from('tasks').select('title').order('due_at')), ['A', 'B'])
  assert.deepEqual(await titles(client.from('tasks').select('title').order('due_at', { ascending: false })), ['B', 'A'])
})

test('a search for % or _ is literal', () => {
  assert.equal(matchesLike('100% done', '%0\\% D%'), true)
  assert.equal(matchesLike('100 done', '%0\\%%'), false)
  assert.equal(matchesLike('snake_case', '%e\\_c%'), true)
})

test('a deleted learning session can be restored for 30 days, but not edited', async () => {
  const { client, store } = await phone()
  const { data: { id } } = await client.from('learning_sessions').insert({ user_id: USER, topic: 'Go', session_type: 'study', started_at: '2026-12-01T10:00:00Z', duration_minutes: 30 }).select('id').single()
  const change = (values) => client.from('learning_sessions').update(values).eq('id', id)
  await change({ deleted_at: new Date().toISOString() })
  assert.equal((await client.from('active_learning_sessions').select('id')).data.length, 0)
  assert.equal((await change({ notes: 'x' })).error.code, 'P0001')
  assert.equal((await change({ deleted_at: null })).error, null)
  await change({ deleted_at: new Date().toISOString() })
  await store.change((draft) => { draft.set('learning_sessions', id, { ...draft.get('learning_sessions', id), deleted_at: new Date(Date.now() - 31 * DAY).toISOString() }); return { result: null } })
  assert.equal((await change({ deleted_at: null })).error.code, 'P0001')
})

test('a query the phone cannot answer is an error in the app, not an empty list', async () => {
  const { client } = await phone()
  assert.throws(() => client.from('no_such_table'))
  await assert.rejects(async () => { await client.from('tasks').select('no_such_column').then((x) => x) ; await client.from('tasks').insert({ user_id: USER, title: 'A' }); await client.from('tasks').select('no_such_column') })
  assert.throws(() => client.from('tasks').select('id').not('title', 'eq', 'x'))
})
