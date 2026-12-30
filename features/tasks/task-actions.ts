'use server'

import { chosenSubject } from '@/features/academic/subject-options'
import { zonedLocalToUtcIso } from '@/features/learning/learning-domain'
import { actionSession, field, finisher, isUuid, localClock, requireId, type ActionSession, type Finish } from '@/features/pillars/pillar-actions-kit'
import { TASK_INTENTS, TASK_TRANSITIONS, dueWallClock, safeTasksReturn, taskInputSchema, type TaskIntent } from './task-domain'
import { getTaskStatusUpdate } from './task-status'
import { recurrenceFor } from './task-recurrence'
import { completeTask, type CompletionResult } from './task-recurrence-server'

const finish: Finish = finisher('/tasks', '/', '/analytics', '/academic')

const COMPLETION_NOTICES: Record<CompletionResult, string> = {
  completed: 'task-complete',
  repeated: 'task-complete-repeat',
  'repeat-failed': 'task-complete-repeat-failed',
  changed: 'task-unchanged',
  'not-found': 'record-not-found',
  failed: 'save-failed',
}

function parseInput(formData: FormData) {
  return taskInputSchema.safeParse({
    title: field(formData, 'title'),
    description: field(formData, 'description'),
    priority: field(formData, 'priority') || 'medium',
    pillar: field(formData, 'pillar'),
    dueDate: field(formData, 'dueDate'),
    dueTime: field(formData, 'dueTime'),
    estimatedMinutes: field(formData, 'estimatedMinutes'),
    repeat: field(formData, 'repeat') || 'none',
  })
}

/** The row to save. Only a due date needs the timezone, so an undated task is saved without reading the profile. */
async function columns(input: NonNullable<ReturnType<typeof parseInput>['data']>, session: ActionSession, returnTo: string) {
  const due = dueWallClock(input)
  return {
    title: input.title,
    description: input.description,
    priority: input.priority,
    pillar: input.pillar,
    due_at: due ? zonedLocalToUtcIso(due.date, due.time, (await localClock(session, returnTo)).timeZone) : null,
    estimated_minutes: input.estimatedMinutes,
    recurrence: recurrenceFor(input.repeat),
  }
}

export async function createTaskPageAction(formData: FormData): Promise<void> {
  const returnTo = safeTasksReturn(field(formData, 'returnTo'))
  const parsed = parseInput(formData)
  if (!parsed.success) finish(returnTo, 'task-invalid', '#add-task')
  const session = await actionSession()
  const subject = await chosenSubject(formData, session)
  if (!subject) finish(returnTo, 'record-not-found')
  const row = await columns(parsed.data, session, returnTo)
  const { error } = await session.supabase.from('tasks').insert({ user_id: session.userId, status: 'todo', ...row, ...subject })
  finish(returnTo, error ? 'save-failed' : 'task-created')
}

export async function updateTaskAction(formData: FormData): Promise<void> {
  const returnTo = safeTasksReturn(field(formData, 'returnTo'))
  const taskId = requireId(formData, 'taskId', returnTo)
  const parsed = parseInput(formData)
  if (!parsed.success) finish(returnTo, 'task-invalid')
  const session = await actionSession()
  const subject = await chosenSubject(formData, session)
  if (!subject) finish(returnTo, 'record-not-found')
  const row = await columns(parsed.data, session, returnTo)
  const { data, error } = await session.supabase.from('tasks').update({ ...row, ...subject })
    .eq('id', taskId).eq('user_id', session.userId).select('id').maybeSingle()
  finish(returnTo, error ? 'save-failed' : data ? 'task-updated' : 'record-not-found')
}

/** Start, complete, reopen or cancel. The current status must allow the move, so repeated submits change nothing. */
export async function setTaskStatusAction(formData: FormData): Promise<void> {
  const returnTo = safeTasksReturn(field(formData, 'returnTo'))
  const taskId = field(formData, 'taskId')
  const intent = field(formData, 'intent') as TaskIntent
  if (!isUuid(taskId) || !(TASK_INTENTS as readonly string[]).includes(intent)) finish(returnTo, 'record-not-found')
  const { supabase, userId } = await actionSession()
  if (intent === 'complete') finish(returnTo, COMPLETION_NOTICES[await completeTask(supabase, userId, taskId)])

  const transition = TASK_TRANSITIONS[intent]
  const { data, error } = await supabase.from('tasks').update(getTaskStatusUpdate(transition.to, new Date()))
    .eq('id', taskId).eq('user_id', userId).in('status', [...transition.from]).select('id').maybeSingle()
  if (error) finish(returnTo, 'save-failed')
  if (data) finish(returnTo, `task-${intent}`)
  // Nothing matched: a repeated submit (already in the target status) is reported as done; anything else changed meanwhile.
  const { data: current, error: readError } = await supabase.from('tasks').select('status').eq('id', taskId).eq('user_id', userId).maybeSingle()
  if (readError) finish(returnTo, 'save-failed')
  finish(returnTo, !current ? 'record-not-found' : current.status === transition.to ? `task-${intent}` : 'task-unchanged')
}

export async function deleteTaskAction(formData: FormData): Promise<void> {
  const returnTo = safeTasksReturn(field(formData, 'returnTo'))
  const taskId = requireId(formData, 'taskId', returnTo)
  if (field(formData, 'confirm') !== 'delete') finish(returnTo, 'task-delete-confirm')
  const { supabase, userId } = await actionSession()
  const { data, error } = await supabase.from('tasks').delete().eq('id', taskId).eq('user_id', userId).select('id').maybeSingle()
  finish(returnTo, error ? 'save-failed' : data ? 'task-deleted' : 'record-not-found')
}
