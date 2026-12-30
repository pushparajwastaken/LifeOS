import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { getCalendarMonth } = await load('features/calendar/calendar-view-service.ts')

const USER = 'user-1'
const block = (values) => ({
  id: 'b1', user_id: USER, title: 'Revise', block_date: '2026-12-01', start_time: '18:00:00', duration_minutes: 45, subject_id: null, task_id: null,
  repeat_days: null, repeat_until: null, skipped_dates: [], ...values,
})
const december = (tables, timeZone = 'Asia/Kolkata') => getCalendarMonth(fakeSupabase(tables), USER, '2026-12', timeZone)
const datesOf = (data, kind) => data.items.filter((item) => item.kind === kind).map((item) => item.date)

test('a block that repeats shows on every one of its days in the grid', async () => {
  const data = await december({ plan_blocks: [block({ repeat_days: [2] })] }) // Tuesdays from 1 December.
  assert.deepEqual(datesOf(data, 'block'), ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29', '2027-01-05'])
  const [first] = data.items
  assert.deepEqual([first.title, first.minutes, first.at, first.href], ['Revise', 45, '2026-12-01T12:30:00.000Z', '/planner?view=timeline&date=2026-12-01'])
})

test('a skipped day and the days after the end are left out', async () => {
  const data = await december({ plan_blocks: [block({ repeat_days: [2], skipped_dates: ['2026-12-08'], repeat_until: '2026-12-22' })] })
  assert.deepEqual(datesOf(data, 'block'), ['2026-12-01', '2026-12-15', '2026-12-22'])
})

test('one-off blocks show on their day, and a series that began earlier still shows', async () => {
  const data = await december({
    plan_blocks: [block({}), block({ id: 'b2', block_date: '2026-10-01' }), block({ id: 'b3', block_date: '2026-09-01', repeat_days: [7] }), block({ id: 'b4', user_id: 'user-2' })],
  })
  assert.deepEqual(datesOf(data, 'block').sort(), ['2026-12-01', '2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27', '2027-01-03', '2027-01-10'])
})

test('an exam shows on its own date, with a time only when it has one', async () => {
  const exam = (id, values) => ({ id, user_id: USER, title: id, exam_date: '2026-12-31', exam_time: null, ...values })
  const data = await december({ exams: [exam('Maths final'), exam('Art', { exam_time: '09:30:00' }), exam('Later', { exam_date: '2027-02-01' }), exam('Secret', { user_id: 'user-2' })] })
  assert.deepEqual(data.items.map(({ kind, title, date, at }) => [kind, title, date, at]), [
    ['exam', 'Art', '2026-12-31', '2026-12-31T04:00:00.000Z'], ['exam', 'Maths final', '2026-12-31', undefined],
  ])
})

test('exams or blocks that can’t be read are reported', async () => {
  for (const table of ['exams', 'plan_blocks']) {
    const db = fakeSupabase({})
    db.fail({ table })
    assert.equal((await getCalendarMonth(db, USER, '2026-12', 'UTC')).hasLoadError, true, table)
  }
})
