import assert from 'node:assert/strict'
import test from 'node:test'
import {
  HEATMAP_WEEKS,
  USUAL_MIN_DAYS,
  formatClock,
  heatmapSteps,
  heatLevel,
  localNow,
  minutesByDay,
  monthlyTotals,
  parseStudyDate,
  parseStudyView,
  periodDays,
  placeSessions,
  shiftPeriod,
  studyPeriod,
  subjectTotals,
  usualTimes,
  weekPace,
} from '../features/analytics/study-domain.ts'

const TODAY = '2026-11-26' // a Thursday

let ids = 0
const row = (started_at, duration_minutes, extra = {}) => ({ id: `s${(ids += 1)}`, subject_id: null, topic: null, started_at, duration_minutes, ...extra })
const place = (rows, timeZone = 'UTC', today = TODAY) => placeSessions(rows, timeZone, today)
/** An already placed session, for calculations that do not depend on the timezone. */
const at = (date, start, minutes, subjectId = null) => ({ id: `e${(ids += 1)}`, date, start, end: start + minutes, minutes, subjectId, topic: null })

test('the view and date from the address fall back to this week and today', () => {
  assert.equal(parseStudyView('day'), 'day')
  assert.equal(parseStudyView('month'), 'month')
  for (const value of [undefined, '', 'year', 'Week', ['day']]) assert.equal(parseStudyView(value), 'week')
  assert.equal(parseStudyDate('2026-02-28', TODAY), '2026-02-28')
  for (const value of [undefined, '', '2026-02-31', '2026-2-1', 'yesterday', '1999-12-31', '2026-11-27', ['2026-02-28']]) assert.equal(parseStudyDate(value, TODAY), TODAY)
})

test('periods are a day, a Monday to Sunday week, or a calendar month', () => {
  assert.deepEqual(studyPeriod('day', '2026-11-26'), { start: '2026-11-26', end: '2026-11-26' })
  assert.deepEqual(studyPeriod('week', '2026-11-29'), { start: '2026-11-23', end: '2026-11-29' })
  assert.deepEqual(studyPeriod('month', '2028-02-10'), { start: '2028-02-01', end: '2028-02-29' })
  assert.deepEqual(studyPeriod('month', '2026-12-31'), { start: '2026-12-01', end: '2026-12-31' })
  assert.equal(periodDays({ start: '2028-02-01', end: '2028-02-29' }).length, 29)
})

test('moving by a month never skips a short month', () => {
  assert.equal(shiftPeriod('month', '2026-01-31', 1), '2026-02-01')
  assert.equal(shiftPeriod('month', '2026-01-15', -1), '2025-12-01')
  assert.equal(shiftPeriod('week', '2026-11-26', -1), '2026-11-19')
  assert.equal(shiftPeriod('day', '2026-03-01', -1), '2026-02-28')
})

test('days and times use the profile timezone', () => {
  const [entry] = place([row('2026-11-25T20:00:00Z', 45)], 'Asia/Kolkata')
  assert.equal(entry.date, '2026-11-26')
  assert.equal(entry.start, 90)
  assert.equal(entry.end, 135)
})

test('a session across midnight counts in full on the day it started', () => {
  const [entry] = place([row('2026-11-25T23:30:00Z', 90)])
  assert.equal(entry.date, '2026-11-25')
  assert.equal(entry.end, 1500, 'the finish is 1:00 AM, counted from the starting day')
  assert.deepEqual([...minutesByDay([entry])], [['2026-11-25', 90]])
})

test('sessions dated after today are left out, as on the main analytics page', () => {
  assert.equal(place([row('2026-11-26T10:00:00Z', 30), row('2026-11-27T10:00:00Z', 30)]).length, 1)
})

test('sessions are placed in the order they started', () => {
  const entries = place([row('2026-11-26T10:00:00Z', 10), row('2026-11-24T10:00:00Z', 20), row('2026-11-26T08:00:00Z', 30)])
  assert.deepEqual(entries.map((entry) => entry.minutes), [20, 30, 10])
})

test('finish times follow the clock when it changes during a session', () => {
  // New York 2026: clocks go forward on March 8 at 2:00 and back on November 1 at 2:00.
  const [spring] = place([row('2026-03-08T06:30:00Z', 60)], 'America/New_York')
  assert.deepEqual([spring.start, spring.end, spring.minutes], [90, 210, 60], '1:30 AM to 3:30 AM on the clock, 60 minutes studied')
  const [autumn] = place([row('2026-11-01T05:30:00Z', 90)], 'America/New_York')
  assert.deepEqual([autumn.start, autumn.end, autumn.minutes], [90, 120, 90], '1:30 AM to the second 2:00 AM')
  const [backwards] = place([row('2026-11-01T05:50:00Z', 20)], 'America/New_York')
  assert.deepEqual([backwards.start, backwards.end], [110, 110], 'a finish never reads as earlier than its start')
})

test('the current local day and time come from the profile timezone', () => {
  assert.deepEqual(localNow(new Date('2026-11-26T20:15:00Z'), 'Asia/Tokyo'), { today: '2026-11-27', minutes: 315 })
  assert.deepEqual(localNow(new Date('2026-11-26T00:00:00Z'), 'UTC'), { today: '2026-11-26', minutes: 0 })
})

test('heatmap steps grow with the usual amount of study and ignore one very long day', () => {
  assert.deepEqual(heatmapSteps([]), [15, 30, 60])
  assert.deepEqual(heatmapSteps([20, 30, 45, 50]), [15, 30, 60])
  assert.deepEqual(heatmapSteps([60, 90, 120, 120]), [30, 60, 120])
  assert.deepEqual(heatmapSteps([600, 600, 600]), [120, 240, 480])
  assert.deepEqual(heatmapSteps([20, 30, 30, 40, 600]), [15, 30, 60])
})

test('every studied day is at least level 1 and no study is level 0', () => {
  const steps = [30, 60, 120]
  assert.deepEqual([0, 1, 30, 31, 60, 61, 120, 121, 900].map((minutes) => heatLevel(minutes, steps)), [0, 1, 1, 2, 2, 3, 3, 4, 4])
})

test('time by subject keeps sessions without a subject and folds the smallest into one row', () => {
  const names = new Map([['a', 'Maths'], ['b', 'Physics'], ['c', 'Art']])
  const entries = [at(TODAY, 0, 60, 'a'), at(TODAY, 100, 60, 'a'), at(TODAY, 200, 30), at(TODAY, 300, 20, 'b'), at(TODAY, 400, 10, 'c')]
  assert.deepEqual(subjectTotals(entries, names), [
    { key: 'a', name: 'Maths', minutes: 120 },
    { key: 'none', name: 'No subject', minutes: 30 },
    { key: 'b', name: 'Physics', minutes: 20 },
    { key: 'c', name: 'Art', minutes: 10 },
  ])
  assert.deepEqual(subjectTotals(entries, names, 3).at(-1), { key: 'other', name: '2 other subjects', minutes: 30 })
  assert.deepEqual(subjectTotals([], names), [])
  assert.equal(subjectTotals([at(TODAY, 0, 5, 'gone')], names)[0].name, 'Unnamed subject')
})

test('sessions without a subject keep their own row however small they are', () => {
  const names = new Map([['a', 'Maths'], ['b', 'Physics'], ['c', 'Art']])
  const entries = [at(TODAY, 0, 60, 'a'), at(TODAY, 100, 40, 'b'), at(TODAY, 200, 20, 'c'), at(TODAY, 300, 5)]
  assert.deepEqual(subjectTotals(entries, names, 3).map((item) => item.name), ['Maths', 'No subject', '2 other subjects'])
})

test('subjects with equal time keep name order', () => {
  const names = new Map([['a', 'Zoology'], ['b', 'Art']])
  assert.deepEqual(subjectTotals([at(TODAY, 0, 5, 'a'), at(TODAY, 9, 5, 'b')], names).map((item) => item.name), ['Art', 'Zoology'])
})

test('usual times are the middle first start and last finish of the days studied', () => {
  const days = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24']
  const starts = [480, 540, 600, 540, 1200]
  const entries = days.flatMap((date, index) => [at(date, starts[index], 30), at(date, starts[index] + 100, 60)])
  assert.deepEqual(usualTimes(entries), { days: 5, start: 540, finish: 700 })
})

test('usual times need enough days', () => {
  assert.equal(USUAL_MIN_DAYS, 5)
  assert.equal(usualTimes([]), null)
  assert.equal(usualTimes(Array.from({ length: 20 }, () => at(TODAY, 60, 10))), null, 'many sessions on one day are one day')
})

test('late finishes stay after midnight instead of turning into early mornings', () => {
  const entries = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24'].map((date) => at(date, 1380, 120))
  assert.equal(usualTimes(entries).finish, 1500)
  assert.equal(formatClock(1500), '1:00 AM the next day')
})

test('clock times are written like the rest of the app', () => {
  assert.equal(formatClock(0), '12:00 AM')
  assert.equal(formatClock(545), '9:05 AM')
  assert.equal(formatClock(720), '12:00 PM')
  assert.equal(formatClock(1439), '11:59 PM')
  assert.equal(formatClock(1440), '12:00 AM the next day')
})

test('the pace compares both weeks up to the same weekday and time', () => {
  const entries = [
    at('2026-11-16', 600, 60), // last Monday
    at('2026-11-19', 600, 60), // last Thursday, finished before the time now
    at('2026-11-19', 900, 45), // last Thursday, later than now
    at('2026-11-21', 600, 100), // last Saturday
    at('2026-11-23', 600, 30), // this Monday
    at('2026-11-26', 600, 20), // today
    at('2026-11-15', 600, 500), // two weeks ago
  ]
  assert.deepEqual(weekPace(entries, TODAY, 720), { thisWeek: 50, lastWeekByNow: 120, lastWeekTotal: 265 })
})

test('a session under way at the same point last week counts only up to that point', () => {
  assert.deepEqual(weekPace([at('2026-11-19', 700, 60)], TODAY, 720), { thisWeek: 0, lastWeekByNow: 20, lastWeekTotal: 60 })
  // Started Wednesday 11 PM and ran to 2 AM on Thursday; the point is Thursday 1 AM.
  assert.equal(weekPace([at('2026-11-18', 1380, 180)], TODAY, 60).lastWeekByNow, 120)
})

test('a Sunday session that runs into Monday belongs to the week it started in', () => {
  const pace = weekPace([at('2026-11-22', 1410, 60)], '2026-11-23', 600)
  assert.deepEqual(pace, { thisWeek: 0, lastWeekByNow: 0, lastWeekTotal: 60 })
})

test('monthly totals cover every month shown, including empty ones', () => {
  const byDay = new Map([['2026-09-30', 30], ['2026-11-02', 60], ['2026-11-03', 90]])
  assert.deepEqual(monthlyTotals(byDay, '2026-09-28', TODAY), [
    { month: '2026-11', minutes: 150, days: 2 },
    { month: '2026-10', minutes: 0, days: 0 },
    { month: '2026-09', minutes: 30, days: 1 },
  ])
})

test('a very long history is placed completely', () => {
  const rows = Array.from({ length: 20000 }, (_, index) => row(new Date(Date.UTC(2010, 0, 1) + index * 6 * 3_600_000).toISOString(), 30))
  const entries = place(rows, 'Europe/London')
  assert.equal(entries.length, 20000)
  assert.equal([...minutesByDay(entries).values()].reduce((sum, value) => sum + value, 0), 600000)
  assert.equal(HEATMAP_WEEKS, 53)
})
