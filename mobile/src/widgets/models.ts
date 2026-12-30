// What each widget shows. No React Native imports, so node:test loads it.
import { formatMinutes } from '@/features/analytics/analytics-domain'
import type { DashboardData, WeekPair } from '@/features/dashboard/dashboard-service'
import type { GoalSummary } from '@/features/goals/goal-service'

export type Row = {
  id: string
  title: string
  detail?: string
  alert?: boolean
  /** A box to tick, or one that is ticked already. */
  box?: 'open' | 'done'
  /** What a tap does. Without either, a tap opens the widget's own page. */
  tick?: 'COMPLETE_TASK' | 'CHECK_HABIT'
  page?: string
}
export type ListState = { kind: 'signed-out' } | { kind: 'unavailable' } | { kind: 'ready'; rows: Row[]; more: number; empty: string }

const HEADER_DP = 56
export const ROW_DP = 48

/** As many as fit whole, so the last row is never cut off. */
function fit(rows: Row[], heightDp: number, empty: string): ListState {
  const room = Math.max(1, Math.floor((heightDp - HEADER_DP) / ROW_DP))
  return { kind: 'ready', rows: rows.slice(0, room), more: Math.max(0, rows.length - room), empty }
}

/** Overdue tasks, then today's. */
export function todayState(groups: ReadonlyArray<{ id: string; tasks: ReadonlyArray<{ id: string; title: string }> }>, heightDp: number): ListState {
  return fit(groups.filter(({ id }) => id === 'overdue' || id === 'today').flatMap(({ id, tasks }) => tasks.map((task): Row => ({
    id: task.id, title: id === 'overdue' ? `Overdue: ${task.title}` : task.title, alert: id === 'overdue', box: 'open', tick: 'COMPLETE_TASK',
  }))), heightDp, 'Nothing due today.')
}

const LOGGED: Record<string, string> = { partial: 'Partly done', skipped: 'Missed', rest: 'Rest' }

/** Habits still open, then the logged ones. An amount can't be typed on a widget, so those habits open their page. */
export function habitsState({ todayHabits, habitLogs }: Pick<DashboardData, 'todayHabits' | 'habitLogs'>, heightDp: number): ListState {
  const all = todayHabits.map((habit) => ({ habit, status: habitLogs.find((log) => log.habit_id === habit.id)?.status }))
  return fit([...all.filter(({ status }) => !status), ...all.filter(({ status }) => status)].map(({ habit, status }): Row => ({
    id: habit.id, title: habit.name, ...(status && LOGGED[status] ? { detail: LOGGED[status] } : {}), box: status === 'completed' ? 'done' : 'open',
    ...(habit.tracking_type === 'boolean' && !status ? { tick: 'CHECK_HABIT' } : { page: `habits/${habit.id}` }),
  })), heightDp, 'No habits scheduled today.')
}

export function weekState({ week }: Pick<DashboardData, 'week'>, heightDp: number): ListState {
  const line = (id: string, title: string, { thisWeek, lastWeek }: WeekPair, show: (value: number) => string = String): Row => ({ id, title, detail: `${show(thisWeek)} (last week ${show(lastWeek)})` })
  return fit([
    line('tasks', 'Tasks done', week.tasksCompleted), line('learning', 'Learning', week.learningMinutes, formatMinutes),
    line('days', 'Learning days', week.learningDays), line('workouts', 'Workouts', week.workouts),
  ], heightDp, '')
}

export function goalsState(goals: ReadonlyArray<Pick<GoalSummary, 'id' | 'title' | 'progress'>>, heightDp: number): ListState {
  return fit(goals.map(({ id, title, progress }): Row => ({
    id, title, page: `goals/${id}`,
    ...(progress.kind === 'none' ? {} : { detail: progress.kind === 'target' && progress.current === null ? 'Not started' : `${progress.percent}%` }),
  })), heightDp, 'No active goals.')
}
