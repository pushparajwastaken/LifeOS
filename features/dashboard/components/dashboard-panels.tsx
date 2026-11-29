import Link from 'next/link'
import {
  Check,
  ChevronRight,
} from 'lucide-react'
import { PillarActivityChart } from '@/features/dashboard/components/pillar-activity-chart'
import { AddPanel } from '@/components/ui/add-panel'
import { HabitCheckInForm } from '@/features/habits/components/habit-check-in-form'
import { completeTaskAction, createTaskAction } from '@/features/dashboard/dashboard-actions'
import {
  DASHBOARD_PILLARS,
  getLocalDateKey,
  type DashboardGoal,
  type DashboardHabit,
  type DashboardHabitLog,
  type DashboardPillarId,
  type DashboardTask,
} from '@/features/dashboard/dashboard-service'

const pillarIds = new Set<string>(DASHBOARD_PILLARS.map(({ id }) => id))

export function FocusPanel({
  task,
  today,
  timeZone,
}: {
  task: DashboardTask | undefined
  today: string
  timeZone: string
}) {
  return (
    <section className="home-section" aria-labelledby="home-focus-title">
      <h2 className="home-label" id="home-focus-title">focus</h2>
      {task ? (
        <div className="home-row home-focus">
          <form action={completeTaskAction} className="home-check-form">
            <input type="hidden" name="taskId" value={task.id} />
            <button className="home-check" type="submit" aria-label={`Mark ${task.title} complete`}><Check size={11} aria-hidden="true" /></button>
          </form>
          <span className="home-title">{task.title}</span>
          <TaskMeta task={task} today={today} timeZone={timeZone} />
        </div>
      ) : (
        <p className="home-empty">Nothing in your queue. Add one small next step below, or <Link href="/planner">open the planner</Link>.</p>
      )}
    </section>
  )
}

export function HabitsPanel({
  habits,
  logs,
  today,
}: {
  habits: DashboardHabit[]
  logs: DashboardHabitLog[]
  today: string
}) {
  const logsByHabitId = new Map(logs.map((log) => [log.habit_id, log]))
  const done = habits.filter((habit) => isLoggedHabit(logsByHabitId.get(habit.id))).length
  const visibleHabits = habits.slice(0, 5)

  return (
    <section className="home-section" aria-labelledby="home-habits-title">
      <div className="home-label-row">
        <h2 className="home-label" id="home-habits-title">habits</h2>
        {habits.length ? <span className="home-faint">{done} / {habits.length}</span> : null}
      </div>
      {visibleHabits.length > 0 ? (
        <ul className="home-list">
          {visibleHabits.map((habit) => {
            const log = logsByHabitId.get(habit.id)
            const logged = isLoggedHabit(log)
            return (
              <li className="home-row" key={habit.id}>
                <Link className={`home-title${logged ? ' home-title-done' : ''}`} href={`/habits/${habit.id}`} title={habitStatusLabel(log)}>{habit.name}</Link>
                <span className="home-habit-actions"><HabitCheckInForm habit={habit} date={today} log={log} origin="dashboard" compact /></span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="home-empty">No habits scheduled today. Unscheduled days are not misses.</p>
      )}
      {habits.length > visibleHabits.length ? <p className="home-faint"><Link href="/habits">{habits.length - visibleHabits.length} more today →</Link></p> : null}
    </section>
  )
}

export function TasksPanel({
  tasks,
  today,
  timeZone,
  addOpen = false,
}: {
  tasks: DashboardTask[]
  today: string
  timeZone: string
  addOpen?: boolean
}) {
  return (
    <section className="home-section" aria-labelledby="home-next-title">
      <div className="home-label-row">
        <h2 className="home-label" id="home-next-title">next</h2>
        <Link className="home-faint" href="/tasks">all tasks →</Link>
      </div>
      {tasks.length > 0 ? (
        <ul className="home-list">
          {tasks.map((task) => (
            <li className="home-row" key={task.id}>
              <form action={completeTaskAction} className="home-check-form">
                <input type="hidden" name="taskId" value={task.id} />
                <button className="home-check" type="submit" aria-label={`Mark ${task.title} complete`}><Check size={11} aria-hidden="true" /></button>
              </form>
              <span className="home-title">{task.title}</span>
              <TaskMeta task={task} today={today} timeZone={timeZone} />
            </li>
          ))}
        </ul>
      ) : null}
      <AddPanel label="add task" open={addOpen}>
        <form action={createTaskAction} className="home-add-form">
          <label className="sr-only" htmlFor="new-task-title">New task</label>
          <input id="new-task-title" name="title" type="text" maxLength={160} required placeholder="Call the dentist" />
          <label className="sr-only" htmlFor="new-task-priority">Task priority</label>
          <select id="new-task-priority" name="priority" defaultValue="medium">
            <option value="high">high</option>
            <option value="medium">medium</option>
            <option value="low">low</option>
          </select>
          <button className="home-add-button" type="submit">add</button>
        </form>
      </AddPanel>
    </section>
  )
}

export function GoalsPanel({ goals }: { goals: DashboardGoal[] }) {
  const visible = goals.slice(0, 3)
  return (
    <section className="home-section" aria-labelledby="home-goals-title">
      <div className="home-label-row">
        <h2 className="home-label" id="home-goals-title">goals</h2>
        <Link className="home-faint" href="/goals">all goals →</Link>
      </div>
      {visible.length > 0 ? (
        <ul className="home-list">
          {visible.map((goal) => (
            <li className="home-row" key={goal.id}>
              <Link className="home-title" href={`/goals/${goal.id}`}>{goal.title}</Link>
              <span className="home-meta">ends {goalEndLabel(goal.ends_on).toLowerCase()}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-empty">No active goals yet. <Link href="/goals">Set one when you are ready.</Link></p>
      )}
    </section>
  )
}

function TaskMeta({ task, today, timeZone }: { task: DashboardTask; today: string; timeZone: string }) {
  const due = task.due_at ? taskDueLabel(task.due_at, today, timeZone) : null
  const overdue = due === 'Overdue'
  return <span className={`home-meta${overdue ? ' home-meta-overdue' : ''}`}>{[due?.toLowerCase(), task.estimated_minutes ? `${task.estimated_minutes} min` : null].filter(Boolean).join(' · ')}</span>
}

export function PillarPanel({
  items,
}: {
  items: Array<{ id: DashboardPillarId; label: string; tasks: number; habits: number; goals: number }>
}) {
  return (
    <section className="panel pillar-overview-panel" aria-labelledby="pillar-overview-title">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">FIVE WAYS TO GROW</p>
          <h2 id="pillar-overview-title">Activity across your pillars</h2>
        </div>
        <Link className="text-link" href="/analytics">
          Explore analytics <ChevronRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <p className="panel-description">A count of active saved records—not a measure of progress.</p>
      <PillarActivityChart items={items} />
    </section>
  )
}

export function getPillarCounts(data: {
  tasks: DashboardTask[]
  habits: DashboardHabit[]
  goals: DashboardGoal[]
}) {
  return DASHBOARD_PILLARS.map(({ id, label }) => ({
    id,
    label,
    tasks: data.tasks.filter((task) => normalizePillarId(task.pillar) === id).length,
    habits: data.habits.filter((habit) => normalizePillarId(habit.pillar) === id).length,
    goals: data.goals.filter((goal) => normalizePillarId(goal.pillar) === id).length,
  }))
}

export function isLoggedHabit(log: DashboardHabitLog | undefined): boolean {
  return log?.status === 'completed' || log?.status === 'complete'
}

export function habitStatusLabel(log: DashboardHabitLog | undefined): string {
  if (!log) return 'Not logged today'
  if (log.status === 'completed' || log.status === 'complete') return 'Completed today'
  if (log.status === 'partial') return 'Partially completed'
  if (log.status === 'skipped') return 'Skipped today'
  if (log.status === 'rest') return 'Rest day'
  return 'Logged today'
}

function normalizePillarId(value: string | null | undefined): DashboardPillarId | null {
  const normalized = value?.trim().toLowerCase().replaceAll('_', ' ')
  return normalized && pillarIds.has(normalized) ? normalized as DashboardPillarId : null
}

function taskDueLabel(dueAt: string, today: string, timeZone: string): string {
  const dueDate = new Date(dueAt)
  if (Number.isNaN(dueDate.getTime())) return 'Due date set'
  const dueKey = getLocalDateKey(dueDate, timeZone)
  if (dueKey === today) return 'Due today'
  if (dueKey < today) return 'Overdue'
  return `Due ${new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(dueDate)}`
}

function goalEndLabel(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return 'date not set'
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(date)
}
