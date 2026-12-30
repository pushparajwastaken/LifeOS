import 'server-only'

import { getLocalDateKey } from '@/features/habits/habit-domain'
import { utcToZonedParts, zonedLocalToUtcIso } from '@/features/learning/learning-domain'
import { readProfile } from '@/lib/profile'
import type { createClient } from '@/lib/supabase/server'
import { nextDueDate, readRepeat } from './task-recurrence'
import { COMPLETED_TASK_STATUS, DEFAULT_TASK_STATUS, OPEN_TASK_STATUSES, getTaskStatusUpdate, isOpenTaskStatus } from './task-status'

type Supabase = Awaited<ReturnType<typeof createClient>>
type Task = { title: string; description: string | null; status: string; priority: string; pillar: string | null; due_at: string | null; estimated_minutes: number | null; recurrence: unknown; subject_id: string | null }

export type CompletionResult =
  | 'completed' // done, now or by an earlier submit
  | 'repeated' // done, and the next one was created
  | 'repeat-failed' // done, but the next one could not be created
  | 'changed' // no longer open, or changed while completing: nothing was done
  | 'not-found'
  | 'failed' // nothing was done

/** Codes PostgREST and Postgres give for a function that does not exist (its migration is not applied yet). */
const NO_FUNCTION = ['PGRST202', '42883']

/** Completes an open task. A repeating task also gets its next occurrence, only from the submit that completed it. */
export async function completeTask(supabase: Supabase, userId: string, taskId: string): Promise<CompletionResult> {
  const read = await supabase.from('tasks').select('title,description,status,priority,pillar,due_at,estimated_minutes,recurrence,subject_id').eq('id', taskId).eq('user_id', userId).maybeSingle()
  if (read.error) return 'failed'
  if (!read.data) return 'not-found'
  const task = read.data as Task
  if (!isOpenTaskStatus(task.status)) return closedResult(task.status)

  const markDone = () => supabase.from('tasks').update(getTaskStatusUpdate(COMPLETED_TASK_STATUS, new Date()))
    .eq('id', taskId).eq('user_id', userId).in('status', [...OPEN_TASK_STATUSES]).select('id').maybeSingle()

  if (readRepeat(task.recurrence) === 'none') {
    const { data, error } = await markDone()
    return error ? 'failed' : data ? 'completed' : currentResult(supabase, userId, taskId)
  }

  // Everything the next occurrence needs is worked out first, so a failure here leaves the task open.
  const profile = await readProfile(supabase, userId)
  if (!profile) return 'failed'
  const dueAt = nextDueAt(task, profile.timeZone)

  const { data: completed, error } = await supabase.rpc('lifeos_complete_repeating_task', { p_task_id: taskId, p_expected_due_at: task.due_at, p_next_due_at: dueAt })
  if (!error) return completed ? 'repeated' : currentResult(supabase, userId, taskId)
  if (!NO_FUNCTION.includes(error.code)) return 'failed'

  // Without the migration the two writes can't share a transaction, so a failure of the second one is reported.
  const { data: done, error: doneError } = await markDone()
  if (doneError) return 'failed'
  if (!done) return currentResult(supabase, userId, taskId)
  const { title, description, priority, pillar, estimated_minutes, recurrence, subject_id } = task
  const { error: insertError } = await supabase.from('tasks').insert({ user_id: userId, title, description, priority, pillar, estimated_minutes, recurrence, subject_id, status: DEFAULT_TASK_STATUS, due_at: dueAt })
  return insertError ? 'repeat-failed' : 'repeated'
}

const closedResult = (status: string): CompletionResult => (status === COMPLETED_TASK_STATUS ? 'completed' : 'changed')

/** Explains why nothing matched: another submit completed the task, or it was changed or deleted meanwhile. */
async function currentResult(supabase: Supabase, userId: string, taskId: string): Promise<CompletionResult> {
  const { data, error } = await supabase.from('tasks').select('status').eq('id', taskId).eq('user_id', userId).maybeSingle()
  return error ? 'failed' : data ? closedResult(data.status) : 'not-found'
}

/** The next due time: the following date in the repeat pattern, at the same local time of day. */
function nextDueAt(task: Task, timeZone: string): string {
  const repeat = readRepeat(task.recurrence)
  const today = getLocalDateKey(new Date(), timeZone)
  const current = task.due_at ? utcToZonedParts(task.due_at, timeZone) : { date: today, time: '23:59' }
  return zonedLocalToUtcIso(repeat === 'none' ? current.date : nextDueDate(current.date, repeat, today), current.time, timeZone)
}
