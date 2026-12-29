import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { getTimelineData } = await load('features/planner/timeline-service.ts')

const USER = 'user-1'
const ZONE = 'Asia/Kolkata'
// 2026-12-28 is a Monday; its local midnight is 18:30 UTC the evening before.
const DATE = '2026-12-28'
const id = (n) => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`
const block = (n, extra = {}) => ({ id: id(n), user_id: USER, title: `Block ${n}`, block_date: DATE, start_time: '09:00:00', duration_minutes: 60, subject_id: null, task_id: null, repeat_days: null, repeat_until: null, skipped_dates: [], ...extra })
const task = (n, due, extra = {}) => ({ id: id(n), user_id: USER, title: `Task ${n}`, status: 'todo', due_at: due, estimated_minutes: null, created_at: '2026-12-01T00:00:00Z', ...extra })
const session = (n, started, extra = {}) => ({ id: id(n), user_id: USER, topic: `Session ${n}`, quest_id: null, subject_id: null, started_at: started, duration_minutes: 30, ...extra })
const read = (tables, blockId = null) => {
  const client = fakeSupabase(tables)
  return getTimelineData(client, USER, DATE, ZONE, blockId)
}
const titles = (data) => data.items.map((item) => item.title)

test('the day shows its blocks, including repeats and the end of last night’s', async () => {
  const data = await read({ plan_blocks: [
    block(1),
    block(2, { block_date: '2026-12-27', start_time: '23:00:00', duration_minutes: 120 }),
    block(3, { block_date: '2026-12-01', repeat_days: [1] }),
    block(4, { block_date: '2026-12-01', repeat_days: [2] }),
    block(5, { block_date: '2026-12-29' }),
    block(6, { block_date: '2026-12-01', repeat_days: [1], repeat_until: '2026-12-21' }),
    block(7, { user_id: 'someone-else' }),
  ] })
  assert.deepEqual(titles(data).sort(), ['Block 1', 'Block 2', 'Block 3'])
  const night = data.items.find((item) => item.title === 'Block 2')
  assert.equal(night.date, '2026-12-27', 'it links to the day it starts on')
  const first = data.items.find((item) => item.title === 'Block 1')
  assert.deepEqual([first.kind, new Date(first.startMs).toISOString(), first.minutes], ['block', '2026-12-28T03:30:00.000Z', 60])
  assert.equal(data.hasLoadError, false)
})

test('a block names its subject and task', async () => {
  const data = await read({
    plan_blocks: [block(1, { subject_id: id(50), task_id: id(60) })],
    subjects: [{ id: id(50), user_id: USER, name: 'Maths' }],
    tasks: [task(60, null, { title: 'Read chapter 3', status: 'done' })],
  })
  assert.deepEqual(data.items[0].details, ['Maths', 'Read chapter 3'])
  assert.deepEqual(data.subjects.map((subject) => subject.name), ['Maths'])
  assert.deepEqual(data.tasks, [], 'a finished task is not offered for new blocks')
})

test('a skipped day is listed so it can be put back', async () => {
  const data = await read({ plan_blocks: [block(1, { repeat_days: [1], skipped_dates: [DATE] }), block(2, { repeat_days: [1], skipped_dates: ['2027-01-04'] })] })
  assert.deepEqual(titles(data), ['Block 2'])
  assert.deepEqual(data.skipped.map((entry) => entry.id), [id(1)])
})

test('only tasks with a time of day are shown, open or done', async () => {
  const data = await read({ tasks: [
    task(1, '2026-12-28T04:30:00+00:00', { estimated_minutes: 45 }),
    task(2, '2026-12-28T18:29:00+00:00'), // 23:59 local: a due date without a time
    task(3, '2026-12-28T05:30:00+00:00', { status: 'done' }),
    task(4, '2026-12-28T06:30:00+00:00', { status: 'cancelled' }),
    task(5, '2026-12-28T18:30:00+00:00'), // midnight at the start of the next day
    task(6, '2026-12-27T18:30:00+00:00'), // midnight at the start of this day
    task(7, null),
  ] })
  assert.deepEqual(data.items.map((item) => [item.title, item.minutes, item.done]).sort(), [['Task 1', 45, false], ['Task 3', null, true], ['Task 6', null, false]])
})

test('learning sessions are real blocks, also when they started before midnight', async () => {
  const data = await read({
    active_learning_sessions: [
      session(1, '2026-12-28T03:30:00+00:00', { subject_id: id(50) }),
      session(2, '2026-12-27T18:00:00+00:00', { topic: null, quest_id: id(70), duration_minutes: 90 }),
      session(3, '2026-12-27T17:00:00+00:00', { duration_minutes: 60 }),
      session(4, '2026-12-28T04:30:00+00:00', { topic: null }),
    ],
    subjects: [{ id: id(50), user_id: USER, name: 'Maths' }],
    side_quests: [{ id: id(70), user_id: USER, title: 'Rust' }],
  })
  assert.deepEqual(titles(data).sort(), ['Learning session', 'Rust', 'Session 1'])
  assert.deepEqual(data.items.find((item) => item.title === 'Session 1').details, ['Maths'])
  assert.equal(data.items.every((item) => item.kind === 'session'), true)
})

test('the block being edited is loaded by id for its owner only', async () => {
  const tables = () => ({ plan_blocks: [block(1, { repeat_days: [1, 3], start_time: '07:15:00' }), block(2, { user_id: 'someone-else' })] })
  assert.deepEqual((await read(tables(), id(1))).editing, { id: id(1), title: 'Block 1', date: DATE, time: '07:15', minutes: 60, subjectId: null, taskId: null, repeatDays: [1, 3], repeatUntil: null, skippedDates: [] })
  const other = await read(tables(), id(2))
  assert.deepEqual([other.editing, other.editingMissing], [null, true])
  const none = await read(tables(), null)
  assert.deepEqual([none.editing, none.editingMissing], [null, false])
})

test('the task of the edited block is offered even when it is finished', async () => {
  const data = await read({ plan_blocks: [block(1, { block_date: '2026-12-20', task_id: id(60) })], tasks: [task(60, null, { status: 'done' }), task(61, null)] }, id(1))
  assert.deepEqual(data.tasks.map((entry) => entry.id).sort(), [id(60), id(61)])
})

for (const table of ['plan_blocks', 'tasks', 'active_learning_sessions', 'subjects', 'side_quests']) {
  test(`a failed read of ${table} is reported, not shown as an empty day`, async () => {
    const client = fakeSupabase({})
    client.fail({ table })
    assert.equal((await getTimelineData(client, USER, DATE, ZONE, null)).hasLoadError, true)
  })
}

test('a failed read of the edited block is an error, not a missing block', async () => {
  const client = fakeSupabase({ plan_blocks: [block(1)] })
  client.fail({ table: 'plan_blocks' })
  const data = await getTimelineData(client, USER, DATE, ZONE, id(1))
  assert.deepEqual([data.hasLoadError, data.editingMissing], [true, false])
})
