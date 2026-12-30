// What LifeOS shows outside its own screens: widgets, reminders, quick add and things shared from other apps.
import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { valuesOf } from './helpers/forms.mjs'
import { USER, phone } from './helpers/local.mjs'

const { todayState, habitsState, weekState, goalsState } = await load('src/widgets/models.ts')
const { planReminders, loadReminders } = await load('src/data/reminders.ts')
const { readStart, sharedItem, addFields, addInput } = await load('src/data/incoming.ts')
const { quickAddAction } = await load('../features/quick-add/quick-add-actions.ts')

const task = (id) => ({ id, title: `Task ${id}` })
const groups = [{ id: 'overdue', tasks: [task('a')] }, { id: 'today', tasks: [task('b'), task('c')] }, { id: 'upcoming', tasks: [task('d')] }]
const NOW = { timeZone: 'Asia/Kolkata', today: '2026-12-29', nowTime: '09:00' }

test('the Today widget shows overdue then today, never later tasks, and only whole rows', () => {
  const state = todayState(groups, 400)
  assert.deepEqual(state.rows.map(({ id, alert }) => [id, alert]), [['a', true], ['b', false], ['c', false]])
  assert.equal(state.more, 0)
  const small = todayState(groups, 110)
  assert.deepEqual([small.rows.length, small.more], [1, 2])
})

test('the Habits widget ticks simple habits only, and lists open ones first', () => {
  const habit = (id, tracking_type = 'boolean') => ({ id, name: id, tracking_type })
  const { rows } = habitsState({ todayHabits: [habit('done'), habit('walk'), habit('read', 'duration'), habit('rest')], habitLogs: [{ habit_id: 'done', status: 'completed' }, { habit_id: 'rest', status: 'rest' }] }, 400)
  assert.deepEqual(rows.map(({ id, box, tick, page, detail }) => [id, box, tick ?? page, detail]), [
    ['walk', 'open', 'CHECK_HABIT', undefined], ['read', 'open', 'habits/read', undefined], ['done', 'done', 'habits/done', undefined], ['rest', 'open', 'habits/rest', 'Rest'],
  ])
})

test('the Week and Goals widgets show plain numbers', () => {
  const pair = (thisWeek, lastWeek) => ({ thisWeek, lastWeek })
  const { rows } = weekState({ week: { tasksCompleted: pair(5, 8), learningMinutes: pair(90, 0), learningDays: pair(2, 3), workouts: pair(1, 0) } }, 400)
  assert.equal(rows[0].detail, '5 (last week 8)')
  const goals = goalsState([{ id: 'a', title: 'Run', progress: { kind: 'target', current: null, target: 5, percent: 0 } }, { id: 'b', title: 'Read', progress: { kind: 'milestones', done: 1, total: 4, percent: 25 } }, { id: 'c', title: 'Rest', progress: { kind: 'none' } }], 400)
  assert.deepEqual(goals.rows.map(({ detail }) => detail), ['Not started', '25%', undefined])
})

test('reminders follow due times, mornings and habit times, and skip what is past or logged', () => {
  const habit = (id, timeOfDay, more = {}) => ({ id, name: id, active: true, cadence_type: 'daily', created_at: '2026-01-01T00:00:00Z', schedule: { startDate: '2026-01-01', endDate: '', timeOfDay, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }, ...more })
  // 10:00 in India on 29 December.
  const reminders = planReminders({
    ...NOW, logs: [{ habit_id: 'logged', log_date: '2026-12-29' }],
    habits: [habit('logged', '20:00'), habit('evening', '21:00'), habit('early', '07:00'), habit('untimed', ''), habit('old', '20:00', { active: false })],
    tasks: [{ id: 'past', title: 'Past', due_at: '2026-12-29T03:30:00Z' }, { id: 'call', title: 'Call', due_at: '2026-12-29T06:30:00Z' }, { id: 'x', title: 'X', due_at: '2026-12-30T18:29:00Z' }, { id: 'far', title: 'Far', due_at: '2027-02-01T06:30:00Z' }],
  }, new Date('2026-12-29T04:30:00Z'))
  const ids = reminders.map(({ id }) => id)
  assert.deepEqual(ids.slice(0, 4), ['task-call', 'habit-evening-2026-12-29', 'habit-early-2026-12-30', 'day-2026-12-30'])
  assert.equal(new Date(reminders[3].at).toISOString(), '2026-12-30T03:30:00.000Z')
  assert.equal(reminders[3].title, '1 task due today')
  assert.ok(ids.includes('habit-logged-2026-12-30'))
  assert.ok(!ids.some((id) => /past|far|untimed|old|logged-2026-12-29/.test(id)))
  assert.equal(new Set(ids).size, ids.length)
})

test('shared text becomes a link or a note, and other apps cannot open an unknown form', () => {
  assert.deepEqual(sharedItem('A good read (https://example.com/a?b=1).'), { kind: 'link', url: 'https://example.com/a?b=1', title: 'A good read', body: '' })
  assert.deepEqual(sharedItem('Buy milk\nand eggs'), { kind: 'note', url: '', title: 'Buy milk', body: 'Buy milk\nand eggs' })
  assert.equal(sharedItem('  '), null)
  assert.deepEqual(readStart({ kind: 'admin', title: ['a'] }), { kind: 'task', title: '', url: '', body: '' })
})

test('each kind can be added, and a day at the end of a task sets its due date', async () => {
  const { client, rows } = await phone()
  const start = readStart({})
  const add = (kind, typed) => quickAddAction(addInput(kind, { ...valuesOf(addFields(kind, NOW, start)), ...typed }, NOW.today).input)
  assert.equal((await add('task', { title: 'Pay rent tomorrow' })).title, 'Pay rent')
  assert.equal(rows('tasks')[0].due_at.slice(0, 10), '2026-12-30')
  assert.equal(addInput('task', { title: 'Pay rent tomorrow', dueDate: '2027-01-05' }, NOW.today).input.title, 'Pay rent tomorrow')
  for (const [kind, typed] of [['note', { title: 'Idea' }], ['session', { topic: 'Algebra', durationMinutes: '30' }], ['link', { url: 'https://example.com' }]]) assert.equal((await add(kind, typed)).ok, true, kind)
  assert.equal((await add('link', { url: 'https://example.com' })).existed, true)
  assert.equal((await add('session', { durationMinutes: '30' })).message, 'Enter a topic.')
  assert.ok(Array.isArray(await loadReminders(client, USER)))
})
