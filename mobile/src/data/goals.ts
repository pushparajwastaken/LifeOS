// What the Goals screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  GOAL_LIMITS, GOAL_PERIODS, GOAL_PERIOD_LABELS, GOAL_PILLARS, GOAL_PILLAR_LABELS, formatGoalValue, periodPosition, type GoalIntent, type GoalStatus,
} from '@/features/goals/goal-domain'
import { getGoalDetail, getGoalsList, type GoalRow, type GoalSummary, type GoalsFilter } from '@/features/goals/goal-service'
import { clock } from './clock'
import { asText, optionsFrom, readableDate, type FormField } from './form-fields'

export const loadGoals = async (client: SupabaseClient, userId: string, filter: GoalsFilter) => ({ ...(await getGoalsList(client, userId, filter)), ...(await clock(client, userId)) })
export const loadGoal = async (client: SupabaseClient, userId: string, goalId: string) => ({ detail: await getGoalDetail(client, userId, goalId), ...(await clock(client, userId)) })

export const GOAL_MOVES: Record<GoalStatus, Array<{ intent: GoalIntent; label: string }>> = {
  active: [{ intent: 'complete', label: 'Mark achieved' }, { intent: 'pause', label: 'Pause' }, { intent: 'abandon', label: 'Let it go' }],
  paused: [{ intent: 'resume', label: 'Resume' }, { intent: 'complete', label: 'Mark achieved' }, { intent: 'abandon', label: 'Let it go' }],
  completed: [{ intent: 'reopen', label: 'Reopen' }],
  abandoned: [{ intent: 'reopen', label: 'Reopen' }],
}

export const goalFields = (today: string, goal?: GoalRow): FormField[] => [
  { name: 'title', label: 'Goal', required: true, max: GOAL_LIMITS.title, placeholder: 'Run 300 km this quarter', value: asText(goal?.title) },
  { name: 'pillar', label: 'Pillar', kind: 'choice', options: optionsFrom(GOAL_PILLARS, GOAL_PILLAR_LABELS), value: goal?.pillar ?? 'personal' },
  { name: 'period', label: 'Length', kind: 'choice', options: optionsFrom(GOAL_PERIODS, GOAL_PERIOD_LABELS), value: goal?.period ?? '90_day' },
  { name: 'startsOn', label: 'Starts', kind: 'date', required: true, value: goal?.starts_on ?? today },
  { name: 'endsOn', label: 'Ends (custom dates only)', kind: 'date', value: goal?.period === 'custom' ? goal.ends_on : '' },
  { name: 'targetValue', label: 'Target (optional)', kind: 'number', max: 14, placeholder: '300', value: asText(goal?.target_value), hint: 'Without a target, progress comes from milestones.' },
  { name: 'unit', label: 'Unit', max: GOAL_LIMITS.unit, placeholder: 'km', value: asText(goal?.unit) },
  { name: 'description', label: 'Why it matters (optional)', kind: 'long', max: GOAL_LIMITS.description, value: asText(goal?.description) },
]

export function goalProgressText({ progress, unit }: Pick<GoalSummary, 'progress' | 'unit'>): string {
  if (progress.kind === 'target') {
    return progress.current === null ? `No progress logged yet, target ${formatGoalValue(progress.target, unit)}`
      : `${formatGoalValue(progress.current, unit)} of ${formatGoalValue(progress.target, unit)}, ${progress.percent}%`
  }
  return progress.kind === 'milestones' ? `${progress.done} of ${progress.total} milestones, ${progress.percent}%` : 'No target or milestones yet'
}

export function goalPeriodText({ starts_on: start, ends_on: end }: Pick<GoalRow, 'starts_on' | 'ends_on'>, today: string): string {
  const position = periodPosition(start, end, today)
  if (position.state === 'upcoming') return `Starts ${readableDate(start)}, ends ${readableDate(end)}`
  return position.state === 'ended' ? `Ended ${readableDate(end)}` : `Day ${position.day} of ${position.totalDays}, ends ${readableDate(end)}`
}
