// What the Habits screens show, worked out with the website's own rules. No React Native imports.
import {
  addDateDays, getCommonFailureInsight, getHabitStreaks, getPeriodMetrics, getWeekStart, getWeeklySeries, isHabitEnded, isHabitScheduledOnDate, makeHabitLogMap,
  type Habit, type HabitLog,
} from '@/features/habits/habit-domain'
import type { HabitManagementData } from '@/features/habits/habit-service'
import type { ActionFields } from '../platform/run-action'

type Message = { text: string; tone: 'info' | 'error' }
const DONE: Record<string, string> = {
  'habit-created': 'Your new practice is ready. Start with a version that fits the day you have.',
  'habit-updated': 'Your habit design was saved.',
  'habit-saved': 'Your check-in was saved to its local calendar date.',
  'habit-cleared': 'The check-in was undone; the day is open again.',
  'reflection-saved': 'Reflection saved. A missed day is useful information, not a judgment.',
  'habit-archived': 'Habit archived. Its check-in history is preserved.',
  'habit-restored': 'Habit restored to your active practices.',
}
const PROBLEMS: Record<string, string> = {
  'input-invalid': 'Review the form details and try again. No records were changed.',
  'reference-invalid': 'A related habit could not be found. Try again.',
  'record-not-found': 'That habit could not be found.',
  'save-failed': 'That change could not be saved. Your existing check-ins were not replaced.',
  'date-not-available': 'That date is outside this habit’s active period.',
  'date-not-scheduled': 'That date was not scheduled for this habit, so no check-in was saved.',
  'already-logged': 'A check-in already exists for that date and was left unchanged.',
  'reason-required': 'Choose the closest reason before saving a missed-day reflection.',
  'minimum-not-set': 'Add a two-minute version in the habit design before using it.',
  'value-required': 'Enter the amount you completed.',
  'value-invalid': 'Enter a non-negative amount within one day’s limit.',
}
/** The website's messages. A code without one is shown as a failure, never as a success. */
export const habitNotice = (code: string): Message => (DONE[code] ? { text: DONE[code], tone: 'info' } : { text: PROBLEMS[code] ?? 'That could not be saved. Try again.', tone: 'error' })

export function summarizeHabits({ habits, logs, today }: HabitManagementData) {
  const active = habits.filter((habit) => habit.active && !isHabitEnded(habit, today))
  const byDay = makeHabitLogMap(logs)
  const scheduled = active.filter((habit) => isHabitScheduledOnDate(habit, today)).map((habit) => ({ habit, log: byDay.get(`${habit.id}:${today}`) }))
  return {
    active,
    archived: habits.filter((habit) => !active.includes(habit)),
    scheduled,
    doneToday: scheduled.filter(({ log }) => log?.status === 'completed').length,
    weekPercentage: getWeeklySeries(active, logs, today, 1)[0]?.percentage ?? null,
    struggling: active.flatMap((habit) => {
      const week = getPeriodMetrics(habit, logs.filter((log) => log.habit_id === habit.id), getWeekStart(today), today, today)
      return week.opportunities >= 3 && (week.percentage ?? 0) < 50 ? [{ habit, completed: week.completed, opportunities: week.opportunities }] : []
    }),
    barrier: getCommonFailureInsight(logs),
  }
}

/** Scheduled days a reflection can be written for, newest first: not logged yet, or already a reflection. */
export function reflectionDays(habit: Habit, logs: HabitLog[], today: string, days = 30): string[] {
  const byDay = makeHabitLogMap(logs)
  return Array.from({ length: days }, (_, index) => addDateDays(today, -index)).filter((date) => {
    const log = byDay.get(`${habit.id}:${date}`)
    return isHabitScheduledOnDate(habit, date) && (!log || log.status === 'skipped')
  })
}

/** What was logged, in the habit's own unit, as text for a field. Units are read the way the check-in action reads them. */
export function loggedAmount(habit: Pick<Habit, 'tracking_type' | 'unit'>, log?: Pick<HabitLog, 'value' | 'duration_seconds'>): string {
  if (habit.tracking_type !== 'duration') return log?.value == null ? '' : String(log.value)
  if (log?.duration_seconds == null) return ''
  const unit = habit.unit?.trim().toLowerCase() ?? ''
  const seconds = ['hour', 'hours', 'hr', 'hrs', 'h'].includes(unit) ? 3600 : ['second', 'seconds', 'sec', 'secs', 's'].includes(unit) ? 1 : 60
  return String(Math.round((log.duration_seconds / seconds) * 100) / 100)
}

export const habitTotals =(habit: Habit, logs: HabitLog[], today: string) => ({
  ...getHabitStreaks(habit, logs, today),
  month: getPeriodMetrics(habit, logs, addDateDays(today, -29), today, today),
})

/** Every field of the website's habit form. The action replaces the whole design, so none may be left out when editing. */
export function habitFormValues(today: string, habit?: Habit) {
  const { isKeystone = false, relatedHabitIds = [], ...texts } = habit?.schedule.behavior ?? {}
  return {
    name: habit?.name ?? '', description: habit?.description ?? '', pillar: habit?.pillar ?? 'physical', trackingType: habit?.tracking_type ?? 'boolean',
    targetValue: habit?.target_value == null ? '' : String(habit.target_value), unit: habit?.unit ?? '',
    daysOfWeek: (habit?.schedule.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]).map(String),
    startDate: habit?.schedule.startDate ?? today, endDate: habit?.schedule.endDate ?? '', timeOfDay: habit?.schedule.timeOfDay ?? '', location: habit?.schedule.location ?? '',
    identity: '', cue: '', craving: '', routine: '', reward: '', stackAfterHabitId: '', twoMinuteVersion: '', smallestCompletion: '',
    environmentPrep: '', friction: '', environmentChange: '', obvious: '', attractive: '', easy: '', satisfying: '',
    ...texts,
    isKeystone: isKeystone ? 'on' : '',
    relatedHabitIds: [...relatedHabitIds],
    ...(habit ? { habitId: habit.id } : {}),
  } satisfies ActionFields
}
export type HabitForm = ReturnType<typeof habitFormValues>
