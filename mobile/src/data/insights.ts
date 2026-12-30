// What Weekly review, Analytics and Calendar show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { METRICS, formatMinutes, type MetricId } from '@/features/analytics/analytics-domain'
import type { AnalyticsGroupData, EventMetric } from '@/features/analytics/analytics-service'
import { monthGrid, parseSelectedDay, type CalendarItem } from '@/features/calendar/calendar-view-domain'
import { getCalendarMonth } from '@/features/calendar/calendar-view-service'
import { addDays, weekStartOf } from '@/features/pillars/pillar-domain'
import { REVIEW_FIELDS, REVIEW_LIMITS, parseReviewWeek } from '@/features/reviews/review-domain'
import { getWeeklyReviewData, type WeeklyReviewRow } from '@/features/reviews/review-service'
import { clock } from './clock'
import { asText, type FormField } from './form-fields'

/** `week` is null for the current week, so a new week starts on its own. */
export async function loadReview(client: SupabaseClient, userId: string, week: string | null) {
  const now = await clock(client, userId)
  const shown = parseReviewWeek(week, now.today)
  return { ...now, week: shown, current: shown === weekStartOf(now.today), before: addDays(shown, -7), after: addDays(shown, 7), ...(await getWeeklyReviewData(client, userId, shown, now.timeZone)) }
}
export const reviewFields = (review: WeeklyReviewRow | null): FormField[] =>
  REVIEW_FIELDS.map(({ field, label, prompt }) => ({ name: field, label, kind: 'long', max: REVIEW_LIMITS.field, hint: prompt, value: asText(review?.[field]) }))

const unitOf = (id: MetricId) => (METRICS[id] as { unit?: 'minutes' | 'percent' }).unit ?? 'count'
export function metricText(id: MetricId, value: number | null): string {
  if (value === null) return 'nothing to measure'
  const unit = unitOf(id)
  return unit === 'percent' ? `${value}%` : unit === 'minutes' ? formatMinutes(Math.round(value)) : value.toLocaleString('en-US')
}
export function metricTitle({ id, summary }: EventMetric): string {
  const { label, kind } = METRICS[id]
  return `${label}${kind === 'event_approximate' ? ' *' : ''}: ${metricText(id, summary)}${summary === null ? '' : unitOf(id) === 'percent' ? ' over 12 weeks' : ' in 12 weeks'}`
}
export function comparisonText({ id, comparison }: EventMetric): string | null {
  if (!comparison) return null
  const usual = metricText(id, comparison.usual)
  return `Last full week ${metricText(id, comparison.lastWeek)}, ${comparison.direction === 'similar' ? `about the same as the usual ${usual}` : `${comparison.direction} than the usual ${usual}`} (4 weeks before)`
}
export const EMPTY_LINKS: Record<AnalyticsGroupData['group'], { href: string; label: string }> = {
  productivity: { href: '/tasks', label: 'Add a task' }, habits: { href: '/habits', label: 'Set up a habit' }, learning_effort: { href: '/learning', label: 'Log a learning session' },
  collection: { href: '/library', label: 'Save a resource' }, learning_progress: { href: '/quests', label: 'Start a side quest' },
}

/** `month` is null for the current month and `day` null for the day the website would open. */
export async function loadMonth(client: SupabaseClient, userId: string, month: string | null) {
  const now = await clock(client, userId)
  const shown = month ?? now.today.slice(0, 7)
  return { ...now, month: shown, ...(await getCalendarMonth(client, userId, shown, now.timeZone)) }
}
export const shownDay = (day: string | null, month: string, today: string) => parseSelectedDay(day && monthGrid(month).includes(day) ? day : undefined, month, today)
const KIND_ORDER: CalendarItem['kind'][] = ['goal_end', 'goal_milestone', 'quest_milestone', 'task_due', 'workout', 'run', 'rest', 'learning', 'task_done']
export const itemsOn = (items: readonly CalendarItem[], day: string) => items.filter(({ date }) => date === day)
  .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.at && b.at ? Date.parse(a.at) - Date.parse(b.at) : 0))
/** The app's own page for a website address. */
export const appPath = (href: string) => href.split(/[?#]/)[0]
