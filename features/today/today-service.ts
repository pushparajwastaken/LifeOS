import 'server-only'

import { isDue } from '@/features/academic/academic-domain'
import { getLocalDateKey, isHabitScheduledOnDate, normalizeHabitSchedule, type HabitCadence } from '@/features/habits/habit-domain'
import { zonedLocalToUtcIso } from '@/features/learning/learning-domain'
import { OPEN_TASK_STATUSES } from '@/features/tasks/task-status'
import { fetchAllRows } from '@/lib/paging'
import type { createClient } from '@/lib/supabase/server'
import { nextSuggestion, type Suggestion } from './suggestion-domain'
import { buildToday, type CardsDue, type Today } from './today-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type TodayData = Today & {
  /** The local date (YYYY-MM-DD). */
  today: string
  /** Something was ticked off today, so an empty list means "all done" and not "nothing here yet". */
  finishedToday: boolean
  hasLoadError: boolean
}

type TaskRow = { id: string; title: string; status: string; priority: string; due_at: string | null; created_at: string; subject_id: string | null }
type HabitRow = { id: string; name: string; cadence_type: HabitCadence; tracking_type: string; schedule: unknown; created_at: string }
type CardRow = { subject_id: string; next_review_at: string | null; status: string }

const MAX_ROWS = 10_000

/** How many cards are due, and the subject with most of them. */
function countCards(rows: readonly CardRow[], now: Date): CardsDue | null {
  const perSubject = new Map<string, number>()
  for (const row of rows) if (isDue(row, now)) perSubject.set(row.subject_id, (perSubject.get(row.subject_id) ?? 0) + 1)
  const [most] = [...perSubject].sort((a, b) => b[1] - a[1])
  return most ? { count: [...perSubject.values()].reduce((sum, count) => sum + count, 0), subjectId: most[0] } : null
}

/** Whether a new account has anything in it yet. A failed read counts as yes: Today then says what went wrong. */
export async function hasAnyRecords(supabase: Supabase, userId: string): Promise<boolean> {
  const results = await Promise.all(['tasks', 'habits', 'exams', 'knowledge_notes', 'subjects']
    .map((table) => supabase.from(table).select('id').eq('user_id', userId).limit(1)))
  return results.some(({ data, error }) => Boolean(error) || Boolean(data?.length))
}

/** Something to try next, or null. Stopped habits count too: that person knows what a habit is. */
export async function getSuggestion(supabase: Supabase, userId: string, dismissed: readonly string[]): Promise<Suggestion | null> {
  // Asked first with the best case, so an answered suggestion costs no reads.
  if (!nextSuggestion({ dismissed, doneTasks: 1, habits: 0 })) return null
  const [done, habits] = await Promise.all([
    supabase.from('tasks').select('id').eq('user_id', userId).eq('status', 'done').limit(1),
    supabase.from('habits').select('id').eq('user_id', userId).limit(1),
  ])
  if (done.error || habits.error) return null
  return nextSuggestion({ dismissed, doneTasks: done.data.length, habits: habits.data.length })
}

export async function getTodayData(supabase: Supabase, userId: string, timeZone: string, now = new Date()): Promise<TodayData> {
  const today = getLocalDateKey(now, timeZone)
  const [tasks, finished, subjects, habits, logs, cards, exams] = await Promise.all([
    // Every open task is read: which ones matter most depends on the local date, so the database can't pick them.
    fetchAllRows(() => supabase.from('tasks').select('id,title,status,priority,due_at,created_at,subject_id').eq('user_id', userId).in('status', [...OPEN_TASK_STATUSES]), { max: MAX_ROWS }),
    supabase.from('tasks').select('id').eq('user_id', userId).eq('status', 'done').gte('completed_at', zonedLocalToUtcIso(today, '00:00', timeZone)).limit(1),
    fetchAllRows(() => supabase.from('subjects').select('id,name').eq('user_id', userId), { max: MAX_ROWS }),
    supabase.from('habits').select('id,name,cadence_type,tracking_type,schedule,created_at').eq('user_id', userId).eq('active', true).order('created_at', { ascending: true }).limit(200),
    supabase.from('habit_logs').select('habit_id,status').eq('user_id', userId).eq('log_date', today),
    fetchAllRows(() => supabase.from('revision_items').select('subject_id,next_review_at,status').eq('user_id', userId).eq('status', 'active'), { max: MAX_ROWS }),
    // More than one, because an exam earlier today is already over.
    supabase.from('exams').select('title,exam_date,exam_time').eq('user_id', userId).gte('exam_date', today).order('exam_date', { ascending: true }).limit(50),
  ])

  const subjectNames = new Map((subjects.data as Array<{ id: string; name: string }>).map(({ id, name }) => [id, name]))
  const logged = new Map(((logs.data ?? []) as Array<{ habit_id: string; status: string }>).map((log) => [log.habit_id, log.status]))
  const habitsToday = ((habits.data ?? []) as unknown as HabitRow[]).filter((row) => isHabitScheduledOnDate(
    { cadence_type: row.cadence_type, created_at: row.created_at, schedule: normalizeHabitSchedule(row.schedule, row.cadence_type, row.created_at, timeZone) }, today,
  ))
  const list = buildToday({
    tasks: (tasks.data as TaskRow[]).map((task) => ({ ...task, subject: subjectNames.get(task.subject_id ?? '') ?? null })),
    habits: habitsToday.map((row) => ({ id: row.id, name: row.name, tracking: row.tracking_type, logged: logged.get(row.id) ?? null })),
    cardsDue: countCards(cards.data as CardRow[], now),
    exams: (exams.data ?? []) as Array<{ title: string; exam_date: string; exam_time: string | null }>,
    now,
    timeZone,
  })
  return {
    ...list,
    today,
    finishedToday: Boolean(finished.data?.length) || list.items.some((item) => item.kind === 'habit' && item.state === 'done'),
    hasLoadError: [tasks, finished, subjects, habits, logs, cards, exams].some((result) => Boolean(result.error)),
  }
}
