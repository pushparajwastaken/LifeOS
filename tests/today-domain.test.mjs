import assert from 'node:assert/strict'
import test from 'node:test'
import { TODAY_TASKS, buildToday } from '../features/today/today-domain.ts'

const now = new Date('2026-12-29T10:00:00Z')
const task = (id, values = {}) => ({ id, title: id, status: 'todo', priority: 'medium', due_at: null, created_at: '2026-12-01T00:00:00Z', subject: null, ...values })
const habit = (id, values = {}) => ({ id, name: id, tracking: 'boolean', logged: null, ...values })
const today = (values = {}) => buildToday({ tasks: [], habits: [], cardsDue: null, exams: [], now, timeZone: 'UTC', ...values })
const names = ({ first, items }) => [first, ...items].filter(Boolean).map((item) => (item.kind === 'cards' ? 'cards' : item.id))

test('in progress, overdue and due today come before habits, cards and the other to-dos', () => {
  const result = today({
    tasks: [
      task('undated'), task('later', { due_at: '2027-01-02T23:59:00Z' }), task('today', { due_at: '2026-12-29T23:59:00Z' }),
      task('late', { due_at: '2026-12-27T23:59:00Z' }), task('started', { status: 'in_progress' }),
    ],
    habits: [habit('done', { logged: 'completed' }), habit('read')],
    cardsDue: { count: 4, subjectId: 'bio' },
  })
  assert.deepEqual(names(result), ['started', 'late', 'today', 'read', 'cards', 'later', 'undated', 'done'])
  assert.equal(result.first.id, 'started')
  assert.ok(!result.items.some((item) => item.id === 'started'), 'the first one is not repeated')
})

test('a to-do says when it is due', () => {
  const due = (due_at, timeZone = 'UTC') => today({ tasks: [task('a', { due_at })], timeZone }).first.when
  assert.equal(due(null), null)
  assert.equal(due('2026-12-28T23:59:00Z'), 'overdue')
  assert.equal(due('2026-12-29T09:00:00Z'), 'overdue')
  assert.equal(due('2026-12-29T23:59:00Z'), 'today')
  assert.equal(due('2027-01-01T18:29:00Z', 'Asia/Kolkata'), '2027-01-01')
})

test('a finished or skipped habit moves to the end, and only a finished one is ticked', () => {
  const { first, items } = today({ habits: [habit('done', { logged: 'completed' }), habit('skipped', { logged: 'skipped' }), habit('water', { tracking: 'numeric', logged: 'partial' })] })
  assert.equal(first.id, 'water')
  assert.deepEqual(items.map(({ id, state }) => [id, state]), [['done', 'done'], ['skipped', 'skipped']])
})

test('finished habits alone are never the first thing to do', () => {
  assert.equal(today({ habits: [habit('done', { logged: 'completed' })] }).first, null)
})

test('nothing at all', () => {
  assert.deepEqual(today(), { first: null, items: [], exam: null })
})

test('at most ten to-dos are shown', () => {
  assert.equal(names(today({ tasks: Array.from({ length: 30 }, (_, index) => task(`t${index}`)) })).length, TODAY_TASKS)
  assert.equal(TODAY_TASKS, 10)
})

test('the next exam is named, and one that is over is not', () => {
  const exams = [{ title: 'Early', exam_date: '2026-12-29', exam_time: '08:00:00' }, { title: 'Maths final', exam_date: '2027-01-10', exam_time: null }]
  assert.deepEqual(today({ exams }).exam, { title: 'Maths final', countdown: 'in 12 days' })
})
