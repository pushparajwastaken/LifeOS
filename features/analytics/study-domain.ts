// Study insights: pure calculations over learning sessions. No scores and no judgements, only times and totals.
// Days are local dates in the profile timezone and weeks run Monday to Sunday, as in analytics-domain.ts.
//
// A session belongs, with all its minutes, to the day it started. That is how the main analytics page counts, so a
// session across midnight never makes the two pages disagree. Times are minutes after midnight of that day, so a
// finish after midnight is 1440 or more.

import { addDays, weekStartOf } from './analytics-domain.ts'

/** A full year, plus the week in progress. */
export const HEATMAP_WEEKS = 53
/** Fewer studied days than this say little about what is usual. */
export const USUAL_MIN_DAYS = 5

const DAY_MINUTES = 1440
const FIRST_DATE = '2000-01-01'

export type StudySessionRow = { id: string; subject_id: string | null; topic: string | null; started_at: string; duration_minutes: number }

export type StudyEntry = {
  id: string
  /** The local day the session started. */
  date: string
  /** Clock time of the start and finish, in minutes after midnight of `date`. */
  start: number
  end: number
  minutes: number
  subjectId: string | null
  topic: string | null
}

// ---------------------------------------------------------------------------
// Views and periods
// ---------------------------------------------------------------------------

export const STUDY_VIEWS = ['day', 'week', 'month'] as const
export type StudyView = (typeof STUDY_VIEWS)[number]
export type StudyPeriod = { start: string; end: string }

export function parseStudyView(raw: unknown): StudyView {
  return STUDY_VIEWS.find((view) => view === raw) ?? 'week'
}

/** A real date from 2000 up to today, else today. */
export function parseStudyDate(raw: unknown, today: string): string {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return today
  const date = new Date(`${raw}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return today
  return raw >= FIRST_DATE && raw <= today ? raw : today
}

function firstOfMonth(date: string, shift: number): string {
  const [year, month] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 + shift, 1)).toISOString().slice(0, 10)
}

export function studyPeriod(view: StudyView, date: string): StudyPeriod {
  if (view === 'day') return { start: date, end: date }
  if (view === 'week') return { start: weekStartOf(date), end: addDays(weekStartOf(date), 6) }
  return { start: firstOfMonth(date, 0), end: addDays(firstOfMonth(date, 1), -1) }
}

/** A date inside the previous (-1) or next (1) period. */
export function shiftPeriod(view: StudyView, date: string, direction: 1 | -1): string {
  if (view === 'month') return firstOfMonth(date, direction)
  return addDays(date, direction * (view === 'week' ? 7 : 1))
}

export function periodDays({ start, end }: StudyPeriod): string[] {
  const days: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day)
  return days
}

// ---------------------------------------------------------------------------
// Local dates and times
// ---------------------------------------------------------------------------

/** One formatter for all sessions: creating one per session is slow on a long history. */
function localReader(timeZone: string): (instant: number) => { date: string; minutes: number } {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  return (instant) => {
    const parts = Object.fromEntries(format.formatToParts(instant).map(({ type, value }) => [type, value]))
    return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
  }
}

export function localNow(now: Date, timeZone: string): { today: string; minutes: number } {
  const { date, minutes } = localReader(timeZone)(now.getTime())
  return { today: date, minutes }
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** Sessions with their local day and clock times, oldest first. Sessions dated after today are left out. */
export function placeSessions(rows: readonly StudySessionRow[], timeZone: string, today: string): StudyEntry[] {
  const local = localReader(timeZone)
  return rows
    .map((row) => ({ row, instant: Date.parse(row.started_at) }))
    .sort((a, b) => a.instant - b.instant)
    .map(({ row, instant }) => {
      const from = local(instant)
      const to = local(instant + row.duration_minutes * 60_000)
      // When clocks go back during a session, the finish can read earlier than the start.
      const end = Math.max(from.minutes, daysBetween(from.date, to.date) * DAY_MINUTES + to.minutes)
      return { id: row.id, date: from.date, start: from.minutes, end, minutes: row.duration_minutes, subjectId: row.subject_id, topic: row.topic }
    })
    .filter((entry) => entry.date <= today)
}

/** "9:05 AM", or "1:00 AM the next day" for a finish after midnight. */
export function formatClock(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24
  const time = `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
  return minutes < DAY_MINUTES ? time : `${time} the next day`
}

// ---------------------------------------------------------------------------
// Totals
// ---------------------------------------------------------------------------

export function minutesByDay(entries: readonly StudyEntry[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const { date, minutes } of entries) totals.set(date, (totals.get(date) ?? 0) + minutes)
  return totals
}

export type MonthTotal = { month: string; minutes: number; days: number }

/** One row per calendar month from `from` to `today`, newest first, including months with no study. */
export function monthlyTotals(byDay: ReadonlyMap<string, number>, from: string, today: string): MonthTotal[] {
  const months: MonthTotal[] = []
  for (let first = firstOfMonth(today, 0); first >= firstOfMonth(from, 0); first = firstOfMonth(first, -1)) {
    months.push({ month: first.slice(0, 7), minutes: 0, days: 0 })
  }
  const byMonth = new Map(months.map((item) => [item.month, item]))
  for (const [date, minutes] of byDay) {
    const item = byMonth.get(date.slice(0, 7))
    if (!item) continue
    item.minutes += minutes
    item.days += 1
  }
  return months
}

export type SubjectTotal = { key: string; name: string; minutes: number }

/**
 * Minutes per subject, largest first. With more than `limit` rows the smallest subjects are added together in a
 * last row. Sessions without a subject always keep their own row.
 */
export function subjectTotals(entries: readonly StudyEntry[], names: ReadonlyMap<string, string>, limit = 8): SubjectTotal[] {
  const totals = new Map<string, number>()
  for (const { subjectId, minutes } of entries) totals.set(subjectId ?? 'none', (totals.get(subjectId ?? 'none') ?? 0) + minutes)
  const rows = [...totals]
    .map(([key, minutes]) => ({ key, name: key === 'none' ? 'No subject' : names.get(key) ?? 'Unnamed subject', minutes }))
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name))
  if (rows.length <= limit) return rows
  const named = rows.filter((row) => row.key !== 'none')
  const folded = new Set(named.slice(limit - 1 - (rows.length - named.length)))
  const rest = [...folded].reduce((sum, row) => sum + row.minutes, 0)
  return [...rows.filter((row) => !folded.has(row)), { key: 'other', name: `${folded.size} other subjects`, minutes: rest }]
}

// ---------------------------------------------------------------------------
// Heatmap
// ---------------------------------------------------------------------------

/** Upper limits of levels 1 to 3 in minutes; anything above the last one is level 4. */
export type HeatmapSteps = readonly [number, number, number]
const STEP_CHOICES: readonly HeatmapSteps[] = [[15, 30, 60], [30, 60, 120], [60, 120, 240], [120, 240, 480]]

/** The first set of round limits that covers three quarters of the studied days, so one long day changes nothing. */
export function heatmapSteps(dailyMinutes: readonly number[]): HeatmapSteps {
  const sorted = [...dailyMinutes].sort((a, b) => a - b)
  const typical = sorted[Math.ceil(sorted.length * 0.75) - 1] ?? 0
  return STEP_CHOICES.find((steps) => typical <= steps[2]) ?? STEP_CHOICES[STEP_CHOICES.length - 1]
}

export function heatLevel(minutes: number, steps: HeatmapSteps): number {
  if (minutes <= 0) return 0
  const index = steps.findIndex((limit) => minutes <= limit)
  return index === -1 ? 4 : index + 1
}

// ---------------------------------------------------------------------------
// Usual times and pace
// ---------------------------------------------------------------------------

export type UsualTimes = { days: number; start: number; finish: number }

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

/** The middle first start and last finish over the days studied, or null when there are too few days. */
export function usualTimes(entries: readonly StudyEntry[]): UsualTimes | null {
  const days = new Map<string, { start: number; finish: number }>()
  for (const { date, start, end } of entries) {
    const day = days.get(date)
    if (!day) days.set(date, { start, finish: end })
    else Object.assign(day, { start: Math.min(day.start, start), finish: Math.max(day.finish, end) })
  }
  if (days.size < USUAL_MIN_DAYS) return null
  const values = [...days.values()]
  return { days: days.size, start: median(values.map((day) => day.start)), finish: median(values.map((day) => day.finish)) }
}

export type WeekPace = { thisWeek: number; lastWeekByNow: number; lastWeekTotal: number }

/**
 * This week so far, and last week up to the same weekday and clock time. A session that was under way at that
 * moment last week counts only up to it.
 */
export function weekPace(entries: readonly StudyEntry[], today: string, nowMinutes: number): WeekPace {
  const thisStart = weekStartOf(today)
  const lastStart = addDays(thisStart, -7)
  const now = daysBetween(thisStart, today) * DAY_MINUTES + nowMinutes
  const pace: WeekPace = { thisWeek: 0, lastWeekByNow: 0, lastWeekTotal: 0 }
  for (const { date, start, end, minutes } of entries) {
    if (date >= thisStart && date <= today) pace.thisWeek += minutes
    if (date < lastStart || date >= thisStart) continue
    pace.lastWeekTotal += minutes
    const offset = daysBetween(lastStart, date) * DAY_MINUTES
    if (offset + end <= now) pace.lastWeekByNow += minutes
    else pace.lastWeekByNow += Math.min(minutes, Math.max(0, now - offset - start))
  }
  return pace
}
