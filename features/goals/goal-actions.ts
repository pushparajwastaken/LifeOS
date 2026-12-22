'use server'

import { zonedLocalToUtcIso } from '@/features/learning/learning-domain'
import { actionSession, field, finisher, localClock, requireId, type Finish } from '@/features/pillars/pillar-actions-kit'
import {
  GOAL_INTENTS,
  GOAL_TRANSITIONS,
  goalInputSchema,
  goalInputToRow,
  milestoneInputSchema,
  progressInputSchema,
  type GoalIntent,
} from './goal-domain'
import { getOwnedGoal } from './goal-service'

const finish: Finish = finisher('/goals', '/', '/analytics')

function parseGoal(formData: FormData) {
  return goalInputSchema.safeParse({
    title: field(formData, 'title'),
    description: field(formData, 'description'),
    pillar: field(formData, 'pillar'),
    period: field(formData, 'period') || '90_day',
    startsOn: field(formData, 'startsOn'),
    endsOn: field(formData, 'endsOn'),
    targetValue: field(formData, 'targetValue'),
    unit: field(formData, 'unit'),
  })
}

/** Resolves the goal id from the form and checks the signed-in user owns it before any child write. */
async function requireGoal(formData: FormData) {
  const goalId = requireId(formData, 'goalId', '/goals')
  const session = await actionSession()
  const goal = await getOwnedGoal(session.supabase, session.userId, goalId)
  if (!goal) finish('/goals', 'record-not-found')
  return { ...session, goal, path: `/goals/${goal.id}` }
}

export async function createGoalAction(formData: FormData): Promise<void> {
  const parsed = parseGoal(formData)
  if (!parsed.success) finish('/goals', 'goal-invalid', '#new-goal')
  const { supabase, userId } = await actionSession()
  const { data, error } = await supabase.from('goals').insert({ user_id: userId, status: 'active', ...goalInputToRow(parsed.data) }).select('id').single()
  if (error || !data) finish('/goals', 'save-failed')
  finish(`/goals/${data.id}`, 'goal-created')
}

export async function updateGoalAction(formData: FormData): Promise<void> {
  const { supabase, userId, goal, path } = await requireGoal(formData)
  const parsed = parseGoal(formData)
  if (!parsed.success) finish(path, 'goal-invalid', '#edit-goal')
  const { error } = await supabase.from('goals').update(goalInputToRow(parsed.data)).eq('id', goal.id).eq('user_id', userId)
  finish(path, error ? 'save-failed' : 'goal-updated')
}

export async function setGoalStatusAction(formData: FormData): Promise<void> {
  const { supabase, userId, goal, path } = await requireGoal(formData)
  const intent = field(formData, 'intent') as GoalIntent
  if (!(GOAL_INTENTS as readonly string[]).includes(intent)) finish(path, 'record-not-found')
  const transition = GOAL_TRANSITIONS[intent]
  if (goal.status === transition.to) finish(path, `goal-${intent}`)
  if (!transition.from.includes(goal.status)) finish(path, 'goal-unchanged')
  const { data, error } = await supabase.from('goals').update({ status: transition.to })
    .eq('id', goal.id).eq('user_id', userId).in('status', [...transition.from]).select('id').maybeSingle()
  finish(path, error ? 'save-failed' : data ? `goal-${intent}` : 'goal-unchanged')
}

export async function deleteGoalAction(formData: FormData): Promise<void> {
  const { supabase, userId, goal, path } = await requireGoal(formData)
  if (field(formData, 'confirm') !== 'delete') finish(path, 'goal-delete-confirm', '#delete-goal')
  const { error } = await supabase.from('goals').delete().eq('id', goal.id).eq('user_id', userId)
  finish(error ? path : '/goals', error ? 'save-failed' : 'goal-deleted')
}

export async function addProgressAction(formData: FormData): Promise<void> {
  const { supabase, userId, goal, path } = await requireGoal(formData)
  const parsed = progressInputSchema.safeParse({ value: field(formData, 'value'), date: field(formData, 'date'), note: field(formData, 'note') })
  const { timeZone, today } = await localClock({ supabase, userId }, path, '#log-progress')
  if (!parsed.success || parsed.data.date > today) finish(path, 'progress-invalid', '#log-progress')
  // Today keeps the real time; an earlier day is recorded at local noon so it stays on that date in every view.
  const recordedAt = parsed.data.date === today ? new Date().toISOString() : zonedLocalToUtcIso(parsed.data.date, '12:00', timeZone)
  const { error } = await supabase.from('goal_progress_entries').insert({ user_id: userId, goal_id: goal.id, value: parsed.data.value, note: parsed.data.note, recorded_at: recordedAt })
  finish(path, error ? 'save-failed' : 'progress-added')
}

export async function deleteProgressAction(formData: FormData): Promise<void> {
  const { supabase, userId, goal, path } = await requireGoal(formData)
  const entryId = requireId(formData, 'entryId', path)
  const { data, error } = await supabase.from('goal_progress_entries').delete().eq('id', entryId).eq('goal_id', goal.id).eq('user_id', userId).select('id').maybeSingle()
  finish(path, error ? 'save-failed' : data ? 'progress-deleted' : 'record-not-found')
}

export async function addGoalMilestoneAction(formData: FormData): Promise<void> {
  const { supabase, userId, goal, path } = await requireGoal(formData)
  const parsed = milestoneInputSchema.safeParse({ title: field(formData, 'title'), dueOn: field(formData, 'dueOn') })
  if (!parsed.success) finish(path, 'milestone-invalid', '#milestones')
  const { error } = await supabase.from('goal_milestones').insert({ user_id: userId, goal_id: goal.id, title: parsed.data.title, due_on: parsed.data.dueOn })
  finish(path, error ? 'save-failed' : 'goal-milestone-added', '#milestones')
}

export async function toggleGoalMilestoneAction(formData: FormData): Promise<void> {
  const { supabase, userId, goal, path } = await requireGoal(formData)
  const milestoneId = requireId(formData, 'milestoneId', path)
  const done = field(formData, 'done') === 'true'
  // Guarded on the current state so a repeated submit never moves the original completion time.
  let query = supabase.from('goal_milestones').update({ completed_at: done ? new Date().toISOString() : null })
    .eq('id', milestoneId).eq('goal_id', goal.id).eq('user_id', userId)
  query = done ? query.is('completed_at', null) : query.not('completed_at', 'is', null)
  const { error } = await query
  finish(path, error ? 'save-failed' : done ? 'goal-milestone-done' : 'goal-milestone-reopened', '#milestones')
}

export async function deleteGoalMilestoneAction(formData: FormData): Promise<void> {
  const { supabase, userId, goal, path } = await requireGoal(formData)
  const milestoneId = requireId(formData, 'milestoneId', path)
  const { data, error } = await supabase.from('goal_milestones').delete().eq('id', milestoneId).eq('goal_id', goal.id).eq('user_id', userId).select('id').maybeSingle()
  finish(path, error ? 'save-failed' : data ? 'goal-milestone-deleted' : 'record-not-found', '#milestones')
}
