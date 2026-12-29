import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  BLOCK_LIMITS, blockInputSchema, blockInputToRow, blockLanding, blockOccurrences, dayWindow, hourMarks, layoutDay, localInstant,
  nextOccurrence, occursOn, parsePlannerView, repeatSummary, timelineHref, visibleRange,
} from '../features/planner/timeline-domain.ts'

const ID = '11111111-1111-4111-8111-111111111111'
const HOUR = 3_600_000
const iso = (ms) => new Date(ms).toISOString()
// 2026-12-28 is a Monday.
const block = (extra = {}) => ({ id: ID, title: 'Maths', date: '2026-12-28', time: '09:00', minutes: 60, subjectId: null, taskId: null, repeatDays: null, repeatUntil: null, skippedDates: [], ...extra })
const input = (extra = {}) => ({ title: 'Maths', date: '2026-12-28', time: '09:00', minutes: '60', subjectId: '', taskId: '', repeatDays: [], repeatUntil: '', ...extra })
const accepts = (extra) => blockInputSchema.safeParse(input(extra)).success

test('limits mirror the database checks', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261229100000_study_features.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const start = sql.indexOf('create table public.plan_blocks')
  const table = sql.slice(start, sql.indexOf('\n);', start))
  assert.equal(Number(/char_length\(title\) <= (\d+)/.exec(table)[1]), BLOCK_LIMITS.title)
  assert.deepEqual(/duration_minutes between (\d+) and (\d+)/.exec(table).slice(1).map(Number), [BLOCK_LIMITS.minMinutes, BLOCK_LIMITS.maxMinutes])
  assert.equal(Number(/cardinality\(skipped_dates\) <= (\d+)/.exec(table)[1]), BLOCK_LIMITS.skippedDates)
  assert.deepEqual(/repeat_days <@ array\[([^\]]+)\]/.exec(table)[1].split(',').map(Number), [1, 2, 3, 4, 5, 6, 7])
  assert.match(table, /repeat_until is null or \(repeat_days is not null and repeat_until >= block_date\)/)
})

test('a block needs a title, a real date and time, and an allowed length', () => {
  assert.equal(accepts({}), true)
  assert.equal(accepts({ title: 'x'.repeat(160), minutes: '5' }), true)
  assert.equal(accepts({ minutes: '1440' }), true)
  for (const bad of [{ title: '  ' }, { title: 'x'.repeat(161) }, { date: '2026-02-30' }, { date: '' }, { time: '24:00' }, { time: '' }, { minutes: '4' }, { minutes: '1441' }, { minutes: '' }, { minutes: '7.5' }, { subjectId: 'x' }, { taskId: 'x' }]) {
    assert.equal(accepts(bad), false, JSON.stringify(bad))
  }
})

test('weekdays are 1 to 7, sorted and without repeats', () => {
  assert.deepEqual(blockInputSchema.parse(input({ repeatDays: ['7', '1', '1'] })).repeatDays, [1, 7])
  assert.equal(blockInputSchema.parse(input()).repeatDays, null)
  for (const day of ['0', '8', 'x', '1.5']) assert.equal(accepts({ repeatDays: [day] }), false, day)
})

test('the last day must leave at least one day in the series', () => {
  assert.equal(accepts({ repeatDays: ['1'], repeatUntil: '2026-12-28' }), true)
  assert.equal(accepts({ repeatDays: ['1'], repeatUntil: '2026-12-27' }), false)
  assert.equal(accepts({ repeatDays: ['3'], repeatUntil: '2026-12-29' }), false, 'ends before the first Wednesday')
  assert.equal(accepts({ repeatDays: ['1'], repeatUntil: 'soon' }), false)
})

test('a last day without weekdays is dropped, as the database requires', () => {
  assert.equal(blockInputSchema.parse(input({ repeatUntil: '2027-01-31' })).repeatUntil, null)
})

test('the saved row uses the column names and empty choices become null', () => {
  assert.deepEqual(blockInputToRow(blockInputSchema.parse(input({ title: ' Maths ', subjectId: ID, repeatDays: ['1'] }))), {
    title: 'Maths', block_date: '2026-12-28', start_time: '09:00', duration_minutes: 60, subject_id: ID, task_id: null, repeat_days: [1], repeat_until: null,
  })
})

test('a single block happens once', () => {
  assert.equal(occursOn(block(), '2026-12-28'), true)
  assert.equal(occursOn(block(), '2027-01-04'), false)
})

test('a repeating block happens on its weekdays, from its start to its last day', () => {
  const series = block({ date: '2026-12-29', repeatDays: [1, 7], repeatUntil: '2027-01-10' })
  const days = ['2026-12-27', '2026-12-28', '2026-12-29', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-10', '2027-01-11']
  assert.deepEqual(days.filter((day) => occursOn(series, day)), ['2027-01-03', '2027-01-04', '2027-01-10'])
})

test('a skipped day is left out and the series goes on', () => {
  const series = block({ repeatDays: [1], skippedDates: ['2027-01-04'] })
  assert.equal(occursOn(series, '2027-01-04'), false)
  assert.equal(occursOn(series, '2027-01-11'), true)
})

test('the next occurrence is found, or null when there is none', () => {
  assert.equal(nextOccurrence(block({ repeatDays: [3] }), '2026-01-01'), '2026-12-30')
  assert.equal(nextOccurrence(block({ repeatDays: [3] }), '2026-12-31'), '2027-01-06')
  assert.equal(nextOccurrence(block({ repeatDays: [3], repeatUntil: '2027-01-05' }), '2026-12-31'), null)
  assert.equal(nextOccurrence(block({ repeatDays: [3], skippedDates: ['2026-12-30'] }), '2026-12-28'), '2027-01-06')
  assert.equal(nextOccurrence(block(), '2026-12-28'), '2026-12-28')
  assert.equal(nextOccurrence(block(), '2026-12-29'), null)
})

test('after saving, the page stays on a day that shows the block', () => {
  assert.equal(blockLanding(block({ repeatDays: [1] }), '2027-01-04'), '2027-01-04')
  assert.equal(blockLanding(block({ repeatDays: [2] }), '2027-01-04'), '2027-01-05')
  assert.equal(blockLanding(block(), '2027-01-04'), '2026-12-28')
  assert.equal(blockLanding(block({ repeatDays: [1], repeatUntil: '2026-12-31' }), '2027-01-04'), '2026-12-28')
})

test('repeat days are described in words', () => {
  assert.equal(repeatSummary(null, null), null)
  assert.equal(repeatSummary([1, 3], null), 'Repeats Mon, Wed')
  assert.equal(repeatSummary([1, 2, 3, 4, 5], null), 'Repeats on weekdays')
  assert.equal(repeatSummary([1, 2, 3, 4, 5, 6, 7], '2027-01-31'), 'Repeats every day until Jan 31, 2027')
})

test('local times become the right instant, also when clocks change', () => {
  const at = (date, time, zone) => iso(localInstant(date, time, zone))
  assert.equal(at('2026-12-28', '09:30', 'Asia/Kolkata'), '2026-12-28T04:00:00.000Z')
  assert.equal(at('2026-03-08', '02:30', 'America/New_York'), '2026-03-08T07:30:00.000Z', 'a skipped time moves forward')
  assert.equal(at('2026-03-29', '02:30', 'Europe/Berlin'), '2026-03-29T01:30:00.000Z', 'a skipped time moves forward')
  assert.equal(at('2026-11-01', '01:30', 'America/New_York'), '2026-11-01T05:30:00.000Z', 'a repeated time is the first one')
  assert.equal(at('2026-10-25', '02:30', 'Europe/Berlin'), '2026-10-25T00:30:00.000Z', 'a repeated time is the first one')
})

test('a day runs from its first moment to the next day’s', () => {
  const day = (date, zone) => {
    const { startMs, endMs } = dayWindow(date, zone)
    return [iso(startMs), (endMs - startMs) / HOUR]
  }
  assert.deepEqual(day('2026-12-28', 'Asia/Kolkata'), ['2026-12-27T18:30:00.000Z', 24])
  assert.deepEqual(day('2026-03-08', 'America/New_York'), ['2026-03-08T05:00:00.000Z', 23])
  assert.deepEqual(day('2026-11-01', 'America/New_York'), ['2026-11-01T04:00:00.000Z', 25])
  // Clocks change at midnight itself.
  assert.deepEqual(day('2026-09-06', 'America/Santiago'), ['2026-09-06T04:00:00.000Z', 23])
  assert.deepEqual(day('2026-04-05', 'America/Santiago'), ['2026-04-05T04:00:00.000Z', 24])
  assert.deepEqual(day('2026-04-04', 'America/Santiago'), ['2026-04-04T03:00:00.000Z', 25])
})

test('hour marks leave out a skipped hour and show a repeated one twice', () => {
  const hours = (date, zone) => hourMarks(dayWindow(date, zone), zone).map((mark) => mark.time)
  assert.equal(hours('2026-12-28', 'Asia/Kolkata').length, 24)
  assert.deepEqual(hours('2026-03-08', 'America/New_York').slice(0, 4), ['00:00', '01:00', '03:00', '04:00'])
  assert.deepEqual(hours('2026-11-01', 'America/New_York').slice(0, 4), ['00:00', '01:00', '01:00', '02:00'])
  assert.deepEqual(hourMarks(dayWindow('2026-12-28', 'UTC'), 'UTC').slice(0, 2).map((mark) => mark.minute), [0, 60])
})

const occurrences = (blocks, date, zone = 'UTC') => blockOccurrences(blocks, date, zone).map((item) => [item.date, iso(item.startMs), iso(item.endMs)])

test('blocks that start the day before are found, with their own date', () => {
  const night = block({ date: '2026-12-27', time: '23:00', minutes: 120 })
  assert.deepEqual(occurrences([night], '2026-12-28'), [['2026-12-27', '2026-12-27T23:00:00.000Z', '2026-12-28T01:00:00.000Z']])
  assert.deepEqual(occurrences([block({ date: '2026-12-27', time: '23:00', minutes: 60 })], '2026-12-28'), [], 'it ends at midnight')
})

test('a nightly block shows its end in the morning and its start in the evening', () => {
  const night = block({ date: '2026-12-01', time: '23:00', minutes: 480, repeatDays: [1, 2, 3, 4, 5, 6, 7] })
  assert.deepEqual(occurrences([night], '2026-12-28').map(([date]) => date), ['2026-12-27', '2026-12-28'])
  assert.deepEqual(occurrences([{ ...night, skippedDates: ['2026-12-27'] }], '2026-12-28').map(([date]) => date), ['2026-12-28'])
})

test('a 24-hour block over a 23-hour day reaches the day after', () => {
  const long = block({ date: '2026-03-07', time: '23:30', minutes: 1440 })
  assert.deepEqual(occurrences([long], '2026-03-09', 'America/New_York'), [['2026-03-07', '2026-03-08T04:30:00.000Z', '2026-03-09T04:30:00.000Z']])
})

const DAY = { startMs: 0, endMs: 24 * HOUR }
const item = (id, start, end) => ({ id, startMs: start * HOUR, endMs: end * HOUR })
const lanes = (items, window = DAY) => Object.fromEntries(layoutDay(items, window).map(({ item: { id }, lane, lanes: count }) => [id, `${lane}/${count}`]))

test('items that overlap sit side by side, others use the full width', () => {
  assert.deepEqual(lanes([item('a', 9, 11), item('b', 10, 12), item('c', 13, 14)]), { a: '0/2', b: '1/2', c: '0/1' })
  assert.deepEqual(lanes([item('a', 9, 10), item('b', 10, 11)]), { a: '0/1', b: '0/1' }, 'touching is not overlapping')
})

test('a free lane is used again within a group', () => {
  assert.deepEqual(lanes([item('a', 9, 12), item('b', 9, 10), item('c', 10, 11)]), { a: '0/2', b: '1/2', c: '1/2' })
})

test('short items are drawn tall enough to read, and count as overlapping when they would touch', () => {
  const placed = layoutDay([item('a', 9, 9.1), item('b', 9.2, 10)], DAY)
  assert.equal(placed[0].height, BLOCK_LIMITS.minDrawnMinutes)
  assert.deepEqual(placed.map(({ lane, lanes: count }) => [lane, count]), [[0, 2], [1, 2]])
})

test('an item at the end of the day stays inside it', () => {
  const [placed] = layoutDay([item('a', 23.9, 24)], DAY)
  assert.equal(placed.top + placed.height, 1440)
})

test('items are cut at the edges of the day and say so', () => {
  const [before, after] = layoutDay([item('a', -2, 1), item('b', 23, 26)], DAY)
  assert.deepEqual([before.top, before.height, before.startsBefore, before.endsAfter], [0, 60, true, false])
  assert.deepEqual([after.top, after.height, after.startsBefore, after.endsAfter], [1380, 60, false, true])
  assert.deepEqual(layoutDay([item('c', -3, 0), item('d', 24, 25)], DAY), [], 'outside the day')
})

test('items come in time order, for reading and for the Tab key', () => {
  assert.deepEqual(layoutDay([item('c', 15, 16), item('a', 8, 9), item('b', 9, 10)], DAY).map((placed) => placed.item.id), ['a', 'b', 'c'])
})

test('the drawn hours cover the usual day and everything in it', () => {
  const range = (items, now = null) => visibleRange(layoutDay(items, DAY), DAY, now)
  assert.deepEqual(range([]), { from: 420, to: 1320 })
  assert.deepEqual(range([item('a', 5.5, 6), item('b', 22, 23.2)]), { from: 300, to: 1440 })
  assert.deepEqual(range([], 2.5 * HOUR), { from: 120, to: 1320 })
  assert.deepEqual(visibleRange([], { startMs: 0, endMs: 23 * HOUR }, null), { from: 420, to: 1320 })
  assert.deepEqual(range([], 30 * HOUR), { from: 420, to: 1320 }, 'now is another day')
})

test('the view is kept in the address; the list stays the default', () => {
  assert.equal(parsePlannerView('timeline'), 'timeline')
  for (const other of [undefined, '', 'list', 'TIMELINE']) assert.equal(parsePlannerView(other), 'list')
  assert.equal(timelineHref('2026-12-29', '2026-12-29'), '/planner?view=timeline')
  assert.equal(timelineHref('2026-12-28', '2026-12-29'), '/planner?view=timeline&date=2026-12-28')
  assert.equal(timelineHref('2026-12-28', '2026-12-29', ID), `/planner?view=timeline&date=2026-12-28&block=${ID}`)
})
