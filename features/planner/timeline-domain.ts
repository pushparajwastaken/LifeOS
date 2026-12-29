// Day timeline domain: planned blocks and their repeats, one local day as real time, and where items are drawn.
// Pure TypeScript (node:test). Values mirror plan_blocks in supabase/migrations/20261229100000_study_features.sql;
// tests/timeline-domain.test.mjs checks them.
import { z } from 'zod'
import { utcToZonedParts } from '../learning/learning-domain.ts'
import { dateKey, optionalDateKey, requiredText, wholeNumber } from '../pillars/pillar-domain.ts'
import { uuidSchema } from '../quests/quest-domain.ts'
import { addDays } from './planner-domain.ts'

export const BLOCK_LIMITS = {
  title: 160,
  minMinutes: 5,
  maxMinutes: 1440,
  skippedDates: 400,
  /** Shorter items are drawn this tall, so their title stays readable. */
  minDrawnMinutes: 30,
} as const

const MINUTE = 60_000
const DAY_MS = 1440 * MINUTE

export const BLOCK_WEEKDAYS = [
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
  { value: 7, short: 'Sun', label: 'Sunday' },
] as const

/** When a block happens. Dates and `time` (HH:MM) are local to the profile timezone. */
export type BlockSchedule = { date: string; repeatDays: number[] | null; repeatUntil: string | null; skippedDates: string[] }
export type PlanBlock = BlockSchedule & { id: string; title: string; time: string; minutes: number; subjectId: string | null; taskId: string | null }

// ---------------------------------------------------------------------------
// Repeats
// ---------------------------------------------------------------------------

/** 1 = Monday to 7 = Sunday, as stored in repeat_days. */
function isoWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay() || 7
}

export function occursOn(block: BlockSchedule, date: string): boolean {
  if (!block.repeatDays) return block.date === date
  return date >= block.date && (!block.repeatUntil || date <= block.repeatUntil)
    && block.repeatDays.includes(isoWeekday(date)) && !block.skippedDates.includes(date)
}

/** The first day on or after `from` with this block, or null when there is none. */
export function nextOccurrence(block: BlockSchedule, from: string): string | null {
  if (!block.repeatDays) return block.date >= from ? block.date : null
  let date = from > block.date ? from : block.date
  // Every skipped day can push the answer back by at most a week.
  const last = addDays(date, 7 * (block.skippedDates.length + 1))
  for (; date <= last; date = addDays(date, 1)) if (occursOn(block, date)) return date
  return null
}

/** The day to show after saving: the day being viewed when the block is on it, else the nearest one that has it. */
export function blockLanding(block: BlockSchedule, viewed: string): string {
  return nextOccurrence(block, viewed) ?? nextOccurrence(block, block.date) ?? block.date
}

export function repeatSummary(repeatDays: readonly number[] | null, repeatUntil: string | null): string | null {
  if (!repeatDays) return null
  const days = repeatDays.length === 7 ? 'every day'
    : repeatDays.join() === '1,2,3,4,5' ? 'on weekdays'
      : BLOCK_WEEKDAYS.filter(({ value }) => repeatDays.includes(value)).map(({ short }) => short).join(', ')
  const until = repeatUntil
    ? ` until ${new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${repeatUntil}T00:00:00Z`))}`
    : ''
  return `Repeats ${days}${until}`
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const optionalId = z.union([uuidSchema, z.literal('')]).transform((value) => value || null)

export const blockInputSchema = z
  .object({
    title: requiredText(BLOCK_LIMITS.title),
    date: dateKey,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid time'),
    minutes: wholeNumber(BLOCK_LIMITS.minMinutes, BLOCK_LIMITS.maxMinutes),
    subjectId: optionalId,
    taskId: optionalId,
    repeatDays: z.array(z.string().regex(/^[1-7]$/)).transform((days) => (days.length ? [...new Set(days.map(Number))].sort((a, b) => a - b) : null)),
    repeatUntil: optionalDateKey,
  })
  // A last day means nothing without weekdays, and the database refuses it.
  .transform((value) => ({ ...value, repeatUntil: value.repeatDays ? value.repeatUntil : null }))
  .refine((value) => nextOccurrence({ ...value, skippedDates: [] }, value.date) !== null, { path: ['repeatUntil'], message: 'The series ends before its first day' })

export type BlockInput = z.output<typeof blockInputSchema>

export function blockInputToRow(input: BlockInput) {
  return {
    title: input.title,
    block_date: input.date,
    start_time: input.time,
    duration_minutes: input.minutes,
    subject_id: input.subjectId,
    task_id: input.taskId,
    repeat_days: input.repeatDays,
    repeat_until: input.repeatUntil,
  }
}

// ---------------------------------------------------------------------------
// One local day as real time
// ---------------------------------------------------------------------------

/** Start and end of a day or an item, as instants in milliseconds. */
export type TimeSpan = { startMs: number; endMs: number }

const wallClockMs = (date: string, time: string) => Date.parse(`${date}T${time}:00Z`)

/**
 * The instant of a local date and time. A time that the clocks skip moves forward by the skipped amount; a time
 * that happens twice is the first of the two.
 */
export function localInstant(date: string, time: string, timeZone: string): number {
  const wall = wallClockMs(date, time)
  const local = (instant: number) => {
    const parts = utcToZonedParts(new Date(instant).toISOString(), timeZone)
    return wallClockMs(parts.date, parts.time)
  }
  // The offsets in use a day before and a day after: they differ only around a clock change.
  const [before, after] = [wall - DAY_MS, wall + DAY_MS].map((instant) => wall - (local(instant) - instant))
  const matches = [before, after].filter((instant) => local(instant) === wall)
  return matches.length ? Math.min(...matches) : before
}

export function dayWindow(date: string, timeZone: string): TimeSpan {
  return { startMs: localInstant(date, '00:00', timeZone), endMs: localInstant(addDays(date, 1), '00:00', timeZone) }
}

/** Whole local hours of the day, with their distance from its start in real minutes. */
export function hourMarks(day: TimeSpan, timeZone: string): Array<{ minute: number; time: string }> {
  const marks = []
  // Quarter hours, because some clocks change by half an hour.
  for (let instant = day.startMs; instant < day.endMs; instant += 15 * MINUTE) {
    const { time } = utcToZonedParts(new Date(instant).toISOString(), timeZone)
    if (time.endsWith(':00')) marks.push({ minute: (instant - day.startMs) / MINUTE, time })
  }
  return marks
}

export type BlockOccurrence = TimeSpan & { block: PlanBlock; date: string }

/** Every occurrence that covers part of `date`. `date` in the result is the day the occurrence starts on. */
export function blockOccurrences(blocks: readonly PlanBlock[], date: string, timeZone: string): BlockOccurrence[] {
  const day = dayWindow(date, timeZone)
  // Two days back: 24 hours that start late in the evening and cross a 23-hour day end on the day after it.
  return [addDays(date, -2), addDays(date, -1), date].flatMap((start) => blocks.filter((block) => occursOn(block, start)).map((block) => {
    const startMs = localInstant(start, block.time, timeZone)
    return { block, date: start, startMs, endMs: startMs + block.minutes * MINUTE }
  })).filter((occurrence) => occurrence.startMs < day.endMs && occurrence.endMs > day.startMs)
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

export type Placed<T> = {
  item: T
  /** Real minutes from the start of the day, and drawn length in minutes. */
  top: number
  height: number
  /** Column, counted from 0, and how many columns its group of overlapping items needs. */
  lane: number
  lanes: number
  startsBefore: boolean
  endsAfter: boolean
}

/** Cuts items to the day and puts overlapping ones side by side. The result is in time order. */
export function layoutDay<T extends TimeSpan>(items: readonly T[], day: TimeSpan): Array<Placed<T>> {
  const length = (day.endMs - day.startMs) / MINUTE
  const placed = items
    .filter((item) => item.startMs < day.endMs && item.endMs > day.startMs)
    .map((item): Placed<T> => {
      const start = Math.max(0, (item.startMs - day.startMs) / MINUTE)
      const end = Math.min(length, (item.endMs - day.startMs) / MINUTE)
      const height = Math.max(end - start, BLOCK_LIMITS.minDrawnMinutes)
      return { item, top: Math.min(start, length - height), height, lane: 0, lanes: 1, startsBefore: item.startMs < day.startMs, endsAfter: item.endMs > day.endMs }
    })
    .sort((a, b) => a.top - b.top || a.item.startMs - b.item.startMs || b.height - a.height)

  let group: Array<Placed<T>> = []
  let laneEnds: number[] = []
  const closeGroup = () => {
    for (const entry of group) entry.lanes = laneEnds.length
    group = []
    laneEnds = []
  }
  for (const entry of placed) {
    if (laneEnds.every((end) => end <= entry.top)) closeGroup()
    const free = laneEnds.findIndex((end) => end <= entry.top)
    entry.lane = free === -1 ? laneEnds.length : free
    laneEnds[entry.lane] = entry.top + entry.height
    group.push(entry)
  }
  closeGroup()
  return placed
}

const USUAL_DAY = { from: 7 * 60, to: 22 * 60 } as const

/** The hours to draw, in minutes from the start of the day: 7 to 22, and whatever is needed to show every item and now. */
export function visibleRange(placed: ReadonlyArray<{ top: number; height: number }>, day: TimeSpan, nowMs: number | null): { from: number; to: number } {
  const length = (day.endMs - day.startMs) / MINUTE
  const now = nowMs !== null && nowMs >= day.startMs && nowMs < day.endMs ? [(nowMs - day.startMs) / MINUTE] : []
  const from = Math.min(USUAL_DAY.from, ...placed.map((entry) => entry.top), ...now)
  const to = Math.max(USUAL_DAY.to, ...placed.map((entry) => entry.top + entry.height), ...now)
  return { from: Math.floor(from / 60) * 60, to: Math.min(length, Math.ceil(to / 60) * 60) }
}

// ---------------------------------------------------------------------------
// Address
// ---------------------------------------------------------------------------

export type PlannerView = 'list' | 'timeline'

export function parsePlannerView(raw: unknown): PlannerView {
  return raw === 'timeline' ? 'timeline' : 'list'
}

export function timelineHref(date: string, today: string, blockId?: string): string {
  return `/planner?view=timeline${date === today ? '' : `&date=${date}`}${blockId ? `&block=${blockId}` : ''}`
}
