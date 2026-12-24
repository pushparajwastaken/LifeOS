import Link from 'next/link'
import {
  Check,
  TriangleAlert,
} from 'lucide-react'
import { AddPanel } from '@/components/ui/add-panel'
import { buttonVariants } from '@/components/ui/button'
import { Figures } from '@/components/ui/figures'
import { Input } from '@/components/ui/input'
import page from '@/components/layout/page.module.css'
import { HabitCheckInForm } from '@/features/habits/components/habit-check-in-form'
import { formatDuration } from '@/features/learning/learning-domain'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { completeTaskAction, createTaskAction } from '@/features/dashboard/dashboard-actions'
import {
  getLocalDateKey,
  type DashboardGoal,
  type DashboardHabit,
  type DashboardHabitLog,
  type DashboardTask,
} from '@/features/dashboard/dashboard-service'
import styles from '../home.module.css'


function titleLength(title: string): 'medium' | 'long' | undefined {
  if (title.length > 90) return 'long'
  if (title.length > 36) return 'medium'
  return undefined
}

export function FocusPanel({
  task,
  today,
  timeZone,
}: {
  task: DashboardTask | undefined
  today: string
  timeZone: string
}) {
  if (!task) {
    return (
      <section className={styles.now} aria-labelledby="home-focus-title">
        <h2 className={styles.nowLabel} id="home-focus-title">Now</h2>
        <p className={styles.nowTitle}>Nothing waiting</p>
        <p className={styles.nowMeta}>Add a task below, or plan the day first.</p>
        <div className={styles.nowActions}>
          <Link className={buttonVariants({ size: 'lg' })} href="/planner">Plan your day</Link>
        </div>
      </section>
    )
  }

  return (
    <section className={styles.now} aria-labelledby="home-focus-title">
      <h2 className={styles.nowLabel} id="home-focus-title">{task.status === 'in_progress' ? 'Now, in progress' : 'Now'}</h2>
      <p className={styles.nowTitle} data-length={titleLength(task.title)}>{task.title}</p>
      <TaskMeta task={task} today={today} timeZone={timeZone} className={styles.nowMeta} />
      <div className={styles.nowActions}>
        <form action={completeTaskAction}>
          <input type="hidden" name="taskId" value={task.id} />
          <SubmitButton size="lg" pendingLabel="Saving…" ariaLabel={`Mark ${task.title} done`}>
            <Check className="size-5" strokeWidth={3} aria-hidden="true" /> Mark done
          </SubmitButton>
        </form>
        <Link className={styles.link} href="/planner">Plan your day</Link>
      </div>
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
    <section className={`${styles.section} ${styles.habits}`} aria-labelledby="home-habits-title">
      <div className={styles.sectionHeader}>
        <h2 id="home-habits-title">Habits today</h2>
        {habits.length ? <span className={styles.meta}><Figures>{`${done} of ${habits.length} done`}</Figures></span> : null}
      </div>
      {visibleHabits.length > 0 ? (
        <ul className={styles.list}>
          {visibleHabits.map((habit) => {
            const log = logsByHabitId.get(habit.id)
            const logged = isLoggedHabit(log)
            return (
              <li className={`${styles.row} ${styles.habitRow}`} key={habit.id}>
                <div className={styles.rowText}>
                  <Link className={`${styles.rowTitle}${logged ? ` ${styles.rowTitleDone}` : ''}`} href={`/habits/${habit.id}`} title={habitStatusLabel(log)}>{habit.name}</Link>
                </div>
                <div className={styles.habitForm}><HabitCheckInForm habit={habit} date={today} log={log} origin="dashboard" compact /></div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={styles.empty}>No habits scheduled today. Unscheduled days are not misses.</p>
      )}
      {habits.length > visibleHabits.length ? <Link className={styles.link} href="/habits">{habits.length - visibleHabits.length} more today</Link> : null}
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
    <section className={`${styles.section} ${styles.next}`} aria-labelledby="home-next-title">
      <div className={styles.sectionHeader}>
        <h2 id="home-next-title">Next</h2>
        <Link className={styles.link} href="/tasks">All tasks</Link>
      </div>
      {tasks.length > 0 ? (
        <ul className={styles.list}>
          {tasks.map((task) => (
            <li className={styles.row} key={task.id}>
              <form action={completeTaskAction}>
                <input type="hidden" name="taskId" value={task.id} />
                <button className={styles.check} type="submit" aria-label={`Mark ${task.title} done`}><Check size={16} strokeWidth={3} aria-hidden="true" /></button>
              </form>
              <div className={styles.rowText}>
                <span className={styles.rowTitle}>{task.title}</span>
                <TaskMeta task={task} today={today} timeZone={timeZone} className={styles.meta} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>Nothing else is queued.</p>
      )}
      <div className={styles.add}>
        <AddPanel label="Add task" open={addOpen}>
          <form action={createTaskAction} className={styles.addForm}>
            <div>
              <label htmlFor="new-task-title">Task</label>
              <Input id="new-task-title" name="title" type="text" maxLength={160} required placeholder="Call the dentist" />
            </div>
            <div>
              <label htmlFor="new-task-priority">Priority</label>
              <select id="new-task-priority" name="priority" className={page.nativeSelect} defaultValue="medium">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <SubmitButton pendingLabel="Adding…">Add</SubmitButton>
          </form>
        </AddPanel>
      </div>
    </section>
  )
}

export function GoalsPanel({ goals }: { goals: DashboardGoal[] }) {
  const visible = goals.slice(0, 3)
  return (
    <section className={`${styles.section} ${styles.goals}`} aria-labelledby="home-goals-title">
      <div className={styles.sectionHeader}>
        <h2 id="home-goals-title">Goals</h2>
        <Link className={styles.link} href="/goals">All goals</Link>
      </div>
      {visible.length > 0 ? (
        <ul className={styles.list}>
          {visible.map((goal) => (
            <li className={styles.row} key={goal.id}>
              <div className={styles.rowText}>
                <Link className={styles.rowTitle} href={`/goals/${goal.id}`}>{goal.title}</Link>
                <span className={styles.meta}><Figures>{`Ends ${goalEndLabel(goal.ends_on)}`}</Figures></span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>No active goals yet. <Link href="/goals">Set a goal</Link></p>
      )}
    </section>
  )
}

function TaskMeta({ task, today, timeZone, className }: { task: DashboardTask; today: string; timeZone: string; className: string }) {
  const due = task.due_at ? taskDueLabel(task.due_at, today, timeZone) : null
  const overdue = due === 'Overdue'
  const estimate = task.estimated_minutes ? formatDuration(task.estimated_minutes) : null
  if (!due && !estimate) return null
  return (
    <p className={className}>
      {overdue ? <span className={styles.metaOverdue}><TriangleAlert size={15} strokeWidth={2.5} aria-hidden="true" />Overdue</span> : due ? <Figures>{due}</Figures> : null}
      {due && estimate ? ' · ' : null}
      {estimate ? <Figures>{estimate}</Figures> : null}
    </p>
  )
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
