// What Today shows, and in what order. Pure TypeScript (node:test loads it).
import { countdownLabel, examClock, nextExam } from '../academic/exam-domain.ts'
import { rankHomeTasks } from '../dashboard/home-tasks.ts'
import { getLocalDateKey } from '../habits/habit-domain.ts'

/** To-dos on Today, the first thing to do included. The rest are on "All to-dos". */
export const TODAY_TASKS = 10

type TaskInput = { id: string; title: string; status: string; priority: string; due_at: string | null; created_at: string; subject: string | null }
/** `logged` is the status of today's log, or null without one. */
type HabitInput = { id: string; name: string; tracking: string; logged: string | null }
type ExamInput = { title: string; exam_date: string; exam_time: string | null }
export type CardsDue = { count: number; subjectId: string }

/** `when` is "overdue", "today", or the date (YYYY-MM-DD) of a later day. */
export type TodayTask = { kind: 'task'; id: string; title: string; when: string | null; started: boolean; subject: string | null }
/** `tick` is false for a habit with an amount, which is filled in on its own page. */
export type TodayHabit = { kind: 'habit'; id: string; title: string; tick: boolean; state: 'open' | 'done' | 'skipped' }
export type TodayItem = TodayTask | TodayHabit | ({ kind: 'cards' } & CardsDue)

export type Today = { first: TodayItem | null; items: TodayItem[]; exam: { title: string; countdown: string } | null }

type TodayInput = { tasks: readonly TaskInput[]; habits: readonly HabitInput[]; cardsDue: CardsDue | null; exams: readonly ExamInput[]; now: Date; timeZone: string }

function habitState(logged: string | null): TodayHabit['state'] {
  if (logged === 'completed' || logged === 'complete') return 'done'
  return logged === null || logged === 'partial' ? 'open' : 'skipped'
}

/** To-dos in progress, overdue and due today; habits still to do; cards to revise; the other to-dos; then the habits that are finished. */
export function buildToday({ tasks, habits, cardsDue, exams, now, timeZone }: TodayInput): Today {
  const today = getLocalDateKey(now, timeZone)
  const rank = (some: readonly TaskInput[]) => rankHomeTasks(some, { now, timeZone, limit: TODAY_TASKS })
  const taskRows = [...rank(tasks.filter((task) => task.status === 'in_progress')), ...rank(tasks.filter((task) => task.status !== 'in_progress'))]
    .slice(0, TODAY_TASKS)
    .map((task): TodayTask => {
      const day = task.due_at ? getLocalDateKey(new Date(task.due_at), timeZone) : null
      const when = task.due_at && Date.parse(task.due_at) < now.getTime() ? 'overdue' : day === today ? 'today' : day
      return { kind: 'task', id: task.id, title: task.title, when, started: task.status === 'in_progress', subject: task.subject }
    })
  const pressing = (task: TodayTask) => task.started || task.when === 'overdue' || task.when === 'today'
  const habitRows = habits.map((habit): TodayHabit => ({ kind: 'habit', id: habit.id, title: habit.name, tick: habit.tracking === 'boolean', state: habitState(habit.logged) }))

  const open: TodayItem[] = [
    ...taskRows.filter(pressing),
    ...habitRows.filter((habit) => habit.state === 'open'),
    ...(cardsDue ? [{ kind: 'cards' as const, ...cardsDue }] : []),
    ...taskRows.filter((task) => !pressing(task)),
  ]
  const exam = nextExam(exams, examClock(now, timeZone))
  return {
    first: open[0] ?? null,
    items: [...open.slice(1), ...habitRows.filter((habit) => habit.state === 'done'), ...habitRows.filter((habit) => habit.state === 'skipped')],
    exam: exam ? { title: exam.title, countdown: countdownLabel(exam.exam_date, today) } : null,
  }
}
