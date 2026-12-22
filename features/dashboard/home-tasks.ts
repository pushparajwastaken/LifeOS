// Which open tasks Home shows, and in what order. Pure TypeScript (node:test loads it).
import { getLocalDateKey } from '../habits/habit-domain.ts'

type RankedTask = { priority: string; due_at: string | null; created_at: string }

const PRIORITY: Record<string, number> = { high: 0, medium: 1, low: 2 }

/**
 * Overdue tasks first, then those due later today (in the user's timezone), then everything else. Within each
 * group: priority, then due date (undated last), then newest.
 */
export function rankHomeTasks<T extends RankedTask>(tasks: readonly T[], { now, timeZone, limit }: { now: Date; timeZone: string; limit: number }): T[] {
  const today = getLocalDateKey(now, timeZone)
  return tasks
    .map((task) => {
      const due = task.due_at ? Date.parse(task.due_at) : Infinity
      const group = due < now.getTime() ? 0 : due !== Infinity && getLocalDateKey(new Date(due), timeZone) === today ? 1 : 2
      return { task, due, group, priority: PRIORITY[task.priority] ?? 3 }
    })
    .sort((a, b) => a.group - b.group
      || a.priority - b.priority
      || (a.due === b.due ? 0 : a.due < b.due ? -1 : 1)
      || Date.parse(b.task.created_at) - Date.parse(a.task.created_at))
    .slice(0, limit)
    .map(({ task }) => task)
}
