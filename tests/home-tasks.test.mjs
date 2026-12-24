import assert from 'node:assert/strict'
import test from 'node:test'
import { rankHomeTasks } from '../features/dashboard/home-tasks.ts'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const NOW = new Date('2026-12-22T10:00:00Z')
const task = (id, priority, due_at = null, created_at = '2026-12-01T00:00:00Z') => ({ id, priority, due_at, created_at })
const rank = (tasks, options = {}) => rankHomeTasks(tasks, { now: NOW, timeZone: 'UTC', limit: 20, ...options }).map(({ id }) => id)

test('overdue first, then due today, then the rest by priority', () => {
  assert.deepEqual(rank([
    task('high undated', 'high'),
    task('low today', 'low', '2026-12-22T18:00:00Z'),
    task('low overdue', 'low', '2026-12-20T09:00:00Z'),
    task('medium tomorrow', 'medium', '2026-12-23T09:00:00Z'),
  ]), ['low overdue', 'low today', 'high undated', 'medium tomorrow'])
})

test('within a group: priority, then the earlier due date, then undated, then newest', () => {
  assert.deepEqual(rank([
    task('undated old', 'high', null, '2026-12-01T00:00:00Z'),
    task('undated new', 'high', null, '2026-12-10T00:00:00Z'),
    task('later', 'high', '2026-12-30T00:00:00Z'),
    task('sooner', 'high', '2026-12-24T00:00:00Z'),
    task('low soonest', 'low', '2026-12-23T00:00:00Z'),
  ]), ['sooner', 'later', 'undated new', 'undated old', 'low soonest'])
})

test('due today follows the local date, not the UTC date', () => {
  // 20:00 UTC on the 22nd is already the 23rd in Kolkata.
  const tasks = [task('evening', 'low', '2026-12-22T20:00:00Z'), task('undated', 'high')]
  assert.deepEqual(rank(tasks, { timeZone: 'UTC' }), ['evening', 'undated'])
  assert.deepEqual(rank(tasks, { timeZone: 'Asia/Kolkata' }), ['undated', 'evening'])
})

test('something due earlier today is overdue', () => {
  assert.deepEqual(rank([task('later today', 'high', '2026-12-22T18:00:00Z'), task('this morning', 'low', '2026-12-22T08:00:00Z')]), ['this morning', 'later today'])
})

test('unknown priorities go last and the input is not changed', () => {
  const tasks = Object.freeze([task('odd', 'someday'), task('low', 'low')])
  assert.deepEqual(rank(tasks), ['low', 'odd'])
})

test('Home keeps a high-priority undated task even behind many dated ones', async () => {
  const { getDashboardData } = await load('features/dashboard/dashboard-service.ts')
  const row = (index, extra) => ({ id: `t${index}`, user_id: 'user-1', title: `Task ${index}`, status: 'todo', priority: 'low', pillar: null, estimated_minutes: null, created_at: '2026-01-01T00:00:00Z', due_at: new Date(Date.now() + index * 86_400_000).toISOString(), ...extra })
  const tasks = Array.from({ length: 1500 }, (_, index) => row(index + 2))
  tasks.push(row(9999, { id: 'important', priority: 'high', due_at: null }))
  const data = await getDashboardData(fakeSupabase({ profiles: [], tasks }), 'user-1')
  assert.equal(data.tasks[0].id, 'important')
  assert.equal(data.tasks.length, 20)
})
