import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { getStudyInsights } = await load('features/analytics/study-service.ts')

const NOW = new Date('2026-11-26T12:00:00Z') // a Thursday
const USER = 'user-1'
let ids = 0
const session = (started_at, duration_minutes, extra = {}) => ({ id: `s${String((ids += 1)).padStart(6, '0')}`, user_id: USER, subject_id: null, topic: 'Reading', started_at, duration_minutes, ...extra })
const read = (tables, params = {}, timeZone = 'UTC') => getStudyInsights(fakeSupabase(tables), USER, timeZone, params, NOW)

test('an account with no sessions gets empty figures, not an error', async () => {
  const data = await read({})
  assert.equal(data.today, '2026-11-26')
  assert.equal(data.view, 'week')
  assert.equal(data.hasRecentStudy, false)
  assert.deepEqual(data.entries, [])
  assert.equal(data.usual, null)
  assert.deepEqual(data.pace, { thisWeek: 0, lastWeekByNow: 0, lastWeekTotal: 0 })
  assert.equal(data.heatmapWeeks.length, 53)
  assert.equal(data.subjectsFailed, false)
})

test('only the signed-in user\'s sessions and subjects are read', async () => {
  const data = await read({
    active_learning_sessions: [session('2026-11-25T10:00:00Z', 30, { subject_id: 'a' }), session('2026-11-25T10:00:00Z', 99, { user_id: 'user-2' })],
    subjects: [{ id: 'a', user_id: 'user-2', name: 'Private' }],
  })
  assert.equal(data.entries.length, 1)
  assert.equal(data.subjects[0].name, 'Unnamed subject')
})

test('more sessions than one request returns are all counted', async () => {
  const rows = Array.from({ length: 2500 }, (_, index) => session(new Date(Date.parse('2026-11-25T00:00:00Z') - index * 3_600_000).toISOString(), 10))
  const data = await read({ active_learning_sessions: rows })
  assert.equal([...data.byDay.values()].reduce((sum, value) => sum + value, 0), 25000)
  assert.equal(data.truncated, false)
})

test('a period older than the heatmap is loaded for its own view and kept out of the recent figures', async () => {
  const data = await read({ active_learning_sessions: [session('2023-05-10T10:00:00Z', 40)] }, { view: 'month', date: '2023-05-20' })
  assert.equal(data.periodMinutes, 40)
  assert.equal(data.byDay.size, 0)
  assert.equal(data.hasRecentStudy, false)
})

test('a period that starts before the heatmap and ends inside it counts each session once', async () => {
  // The heatmap starts on Monday 2025-11-24, so November 2025 is split across both reads.
  const rows = ['2025-11-03', '2025-11-22', '2025-11-23', '2025-11-24', '2025-11-30'].map((date) => session(`${date}T10:00:00Z`, 10))
  const data = await read({ active_learning_sessions: rows }, { view: 'month', date: '2025-11-15' })
  assert.equal(data.heatmapWeeks[0], '2025-11-24')
  assert.equal(data.periodMinutes, 50)
  assert.equal(data.entries.length, 5)
  assert.deepEqual([...data.byDay.keys()], ['2025-11-24', '2025-11-30'])
})

test('sessions near midnight at the edge of a period use the profile timezone', async () => {
  // 2023-05-01 00:30 in Auckland and 2023-05-31 23:30 in Honolulu.
  const auckland = await read({ active_learning_sessions: [session('2023-04-30T12:30:00Z', 10)] }, { view: 'month', date: '2023-05-01' }, 'Pacific/Auckland')
  assert.equal(auckland.periodMinutes, 10)
  const honolulu = await read({ active_learning_sessions: [session('2023-06-01T09:30:00Z', 10)] }, { view: 'month', date: '2023-05-01' }, 'Pacific/Honolulu')
  assert.equal(honolulu.periodMinutes, 10)
})

test('sessions that cannot be read fail the page instead of showing as no study', async () => {
  const client = fakeSupabase({})
  client.fail({ table: 'active_learning_sessions' })
  await assert.rejects(getStudyInsights(client, USER, 'UTC', {}, NOW), /could not be read/)
})

test('subject names that cannot be read leave the study time in place', async () => {
  const client = fakeSupabase({ active_learning_sessions: [session('2026-11-25T10:00:00Z', 30, { subject_id: 'a' })] })
  client.fail({ table: 'subjects' })
  const data = await getStudyInsights(client, USER, 'UTC', {}, NOW)
  assert.equal(data.subjectsFailed, true)
  assert.equal(data.periodMinutes, 30)
})

test('when there are too many sessions the newest are kept and the page is told', async () => {
  const rows = Array.from({ length: 20001 }, (_, index) => session(new Date(Date.parse('2026-11-25T12:00:00Z') - index * 60_000).toISOString(), 1))
  const data = await read({ active_learning_sessions: rows })
  assert.equal(data.truncated, true)
  assert.equal(data.byDay.get('2026-11-25'), 721)
})
