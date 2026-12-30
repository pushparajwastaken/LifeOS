import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { getTodayData } = await load('features/today/today-service.ts')

const USER = 'user-1'
const NOW = new Date('2026-12-29T10:00:00Z') // A Tuesday.
const habit = (id, values = {}) => ({ id, user_id: USER, name: id, cadence_type: 'daily', tracking_type: 'boolean', schedule: { startDate: '2026-12-01' }, active: true, created_at: '2026-12-01T00:00:00Z', ...values })
const card = (id, subject_id, values = {}) => ({ id, user_id: USER, subject_id, status: 'active', next_review_at: null, ...values })
const read = (tables) => getTodayData(fakeSupabase(tables), USER, 'UTC', NOW)

test('reads only the user’s open to-dos, with their subject', async () => {
  const { first, items, hasLoadError } = await read({
    subjects: [{ id: 'bio', user_id: USER, name: 'Biology' }],
    tasks: [
      { id: 'mine', user_id: USER, title: 'Essay', status: 'todo', priority: 'medium', due_at: null, created_at: '2026-12-01T00:00:00Z', subject_id: 'bio' },
      { id: 'done', user_id: USER, title: 'Done', status: 'done', priority: 'medium', due_at: null, completed_at: '2026-12-20T00:00:00Z' },
      { id: 'theirs', user_id: 'user-2', title: 'Secret', status: 'todo', priority: 'high', due_at: null, created_at: '2026-12-01T00:00:00Z' },
    ],
  })
  assert.deepEqual([first.id, first.subject, items, hasLoadError], ['mine', 'Biology', [], false])
})

test('shows the habits of this weekday, with what was logged today', async () => {
  const { first, items } = await read({
    habits: [habit('read'), habit('run'), habit('monday', { cadence_type: 'custom', schedule: { startDate: '2026-12-01', daysOfWeek: [1] } }), habit('old', { active: false })],
    habit_logs: [
      { id: '1', user_id: USER, habit_id: 'run', status: 'completed', log_date: '2026-12-29' },
      { id: '2', user_id: USER, habit_id: 'read', status: 'completed', log_date: '2026-12-28' },
    ],
  })
  assert.deepEqual([first.id, first.state], ['read', 'open'])
  assert.deepEqual(items.map(({ id, state }) => [id, state]), [['run', 'done']])
})

test('counts the cards due and points at the subject with most of them', async () => {
  const { first } = await read({
    revision_items: [card('1', 'bio'), card('2', 'maths'), card('3', 'maths', { next_review_at: '2026-12-29T09:00:00Z' }), card('4', 'bio', { next_review_at: '2027-01-05T00:00:00Z' }), card('5', 'bio', { status: 'mastered' })],
  })
  assert.deepEqual(first, { kind: 'cards', count: 3, subjectId: 'maths' })
})

test('knows whether anything was finished today', async () => {
  const finished = (completed_at) => read({ tasks: [{ id: 'a', user_id: USER, title: 'a', status: 'done', completed_at }] })
  assert.equal((await finished('2026-12-29T08:00:00Z')).finishedToday, true)
  assert.equal((await finished('2026-12-28T08:00:00Z')).finishedToday, false)
  assert.equal((await read({ habits: [habit('read')], habit_logs: [{ id: '1', user_id: USER, habit_id: 'read', status: 'completed', log_date: '2026-12-29' }] })).finishedToday, true)
})

test('a failed read is reported, and the rest still shows', async () => {
  for (const table of ['tasks', 'habits', 'habit_logs', 'revision_items', 'exams', 'subjects']) {
    const client = fakeSupabase({ habits: [habit('read')], revision_items: [card('1', 'bio')] })
    client.fail({ table })
    const data = await getTodayData(client, USER, 'UTC', NOW)
    assert.equal(data.hasLoadError, true, table)
    assert.ok(data.first, table)
  }
})
