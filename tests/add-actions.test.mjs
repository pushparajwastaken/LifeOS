import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { addItemAction, getAddContextAction } = await load('features/add/add-actions.ts')
const { isHabitScheduledOnDate } = await load('features/habits/habit-domain.ts')

const USER = 'user-1'
const SUBJECT = '11111111-1111-4111-8111-111111111111'
const OTHERS = '22222222-2222-4222-8222-222222222222'
const setup = () => fakeSupabase({
  profiles: [{ id: USER, timezone: 'Asia/Kolkata' }],
  subjects: [{ id: SUBJECT, user_id: USER, name: 'Biology' }, { id: OTHERS, user_id: 'user-2', name: 'Secret' }],
})
const add = (client, input) => {
  globalThis.__fakeSupabase = client
  return addItemAction({ date: null, subjectId: null, ...input })
}
const writes = (client) => client.calls.filter((call) => call.operation !== 'select')

test('a to-do is due at the end of its day, where the user is', async () => {
  const client = setup()
  const result = await add(client, { kind: 'todo', title: ' Biology essay ', date: '2027-01-01', subjectId: SUBJECT })
  assert.equal(result.ok, true)
  assert.equal(result.title, 'Biology essay')
  const [row] = client.tables.tasks
  assert.deepEqual([row.user_id, row.title, row.status, row.subject_id, row.due_at], [USER, 'Biology essay', 'todo', SUBJECT, '2027-01-01T18:29:00.000Z'])
  assert.equal(writes(client).length, 1)
})

test('an exam, a note and a habit each write one row in their own table', async () => {
  const client = setup()
  assert.equal((await add(client, { kind: 'exam', title: 'Biology final', date: '2027-01-12', subjectId: SUBJECT })).ok, true)
  assert.equal((await add(client, { kind: 'note', title: 'Cells', subjectId: SUBJECT })).ok, true)
  assert.equal((await add(client, { kind: 'habit', title: 'Read 10 min' })).ok, true)
  assert.deepEqual(writes(client).map((call) => call.table), ['exams', 'knowledge_notes', 'habits'])

  const [exam] = client.tables.exams
  assert.deepEqual([exam.user_id, exam.title, exam.exam_date, exam.exam_time, exam.subject_id], [USER, 'Biology final', '2027-01-12', null, SUBJECT])
  assert.deepEqual([client.tables.knowledge_notes[0].title, client.tables.knowledge_notes[0].subject_id], ['Cells', SUBJECT])

  const [habit] = client.tables.habits
  assert.deepEqual([habit.name, habit.pillar, habit.cadence_type, habit.tracking_type, habit.target_value, habit.active], ['Read 10 min', 'personal', 'daily', 'boolean', null, true])
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  assert.deepEqual([habit.schedule.daysOfWeek, habit.schedule.startDate], [[0, 1, 2, 3, 4, 5, 6], today])
  assert.equal(isHabitScheduledOnDate(habit, today), true)
})

test('an exam needs a day', async () => {
  const client = setup()
  assert.deepEqual(await add(client, { kind: 'exam', title: 'Maths final' }), { ok: false, message: 'When is it? Add a day at the end, like “12 january”.' })
  assert.deepEqual(writes(client), [])
})

test('someone else’s subject, an empty title and nonsense are refused', async () => {
  const client = setup()
  for (const kind of ['todo', 'note', 'exam']) assert.equal((await add(client, { kind, title: 'x', date: '2027-01-01', subjectId: OTHERS })).ok, false)
  assert.deepEqual(await add(client, { kind: 'todo', title: '  ' }), { ok: false, message: 'Type something first.' })
  assert.equal((await add(client, { kind: 'todo', title: 'x', date: '2027-02-31' })).ok, false)
  assert.equal((await add(client, { kind: 'other', title: 'x' })).ok, false)
  assert.equal((await add(client, { kind: 'habit', title: 'x'.repeat(121) })).ok, false)
  globalThis.__fakeSupabase = client
  assert.equal((await addItemAction(null)).ok, false)
  assert.deepEqual(writes(client), [])
})

test('a failed save or time zone never says that it was saved', async () => {
  for (const [kind, table] of [['todo', 'tasks'], ['exam', 'exams'], ['habit', 'habits'], ['note', 'knowledge_notes']]) {
    const client = setup()
    client.fail({ table, operation: 'insert' })
    const result = await add(client, { kind, title: 'x', date: '2027-01-01' })
    assert.equal(result.ok, false, kind)
    assert.match(result.message, /nothing was added/i)
  }
  for (const input of [{ kind: 'todo', title: 'x', date: '2027-01-01' }, { kind: 'habit', title: 'x' }]) {
    const client = setup()
    client.fail({ table: 'profiles' })
    assert.equal((await add(client, input)).ok, false)
    assert.deepEqual(writes(client), [])
  }
})

test('signed out, nothing is saved', async () => {
  const client = fakeSupabase({}, { user: null })
  assert.match((await add(client, { kind: 'todo', title: 'x' })).message, /signed out/i)
})

test('the box knows the time zone and only the user’s own subjects', async () => {
  const client = setup()
  globalThis.__fakeSupabase = client
  const context = await getAddContextAction()
  assert.equal(context.timeZone, 'Asia/Kolkata')
  assert.deepEqual(context.subjects.map(({ id, name }) => ({ id, name })), [{ id: SUBJECT, name: 'Biology' }])
  client.fail({ table: 'profiles' })
  assert.equal(await getAddContextAction(), null)
})
