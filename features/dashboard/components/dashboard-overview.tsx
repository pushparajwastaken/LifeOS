import Link from 'next/link'
import { formatMinutes } from '@/features/analytics/analytics-domain'
import { FocusPanel, GoalsPanel, HabitsPanel, TasksPanel } from '@/features/dashboard/components/dashboard-panels'
import type { DashboardData } from '@/features/dashboard/dashboard-service'
import { firstName, greetingFor } from '@/features/dashboard/home-greeting'
import { plural } from '@/features/pillars/pillar-domain'
import { Figures } from '@/components/ui/figures'
import { StatLine } from '@/components/ui/stat-line'
import page from '@/components/layout/page.module.css'
import styles from '../home.module.css'

export type HomeNotice = { text: string; tone: 'info' | 'error' }

export function DashboardOverview({
  data,
  notice,
  userName = '',
}: {
  data: DashboardData
  notice?: HomeNotice
  userName?: string
}) {
  // The task you have started comes first; otherwise the first in the queue.
  const focusTask = data.tasks.find((task) => task.status === 'in_progress') ?? data.tasks[0]
  const nextTasks = (focusTask ? data.tasks.filter((task) => task.id !== focusTask.id) : data.tasks).slice(0, 4)
  const greeting = greetingFor(new Date(), data.timeZone)
  const name = firstName(userName)
  const week = data.week

  return (
    <div className={styles.home}>
      <header className={styles.header}>
        <h1>{greeting.charAt(0).toUpperCase() + greeting.slice(1)}{name ? `, ${name}` : ''}</h1>
        <StatLine
          parts={[
            data.dateLabel,
            `${plural(week.tasksCompleted.thisWeek, 'task')} done this week`,
            plural(week.workouts.thisWeek, 'workout'),
            `${formatMinutes(week.learningMinutes.thisWeek)} learning`,
          ]}
        />
        {data.nextExam ? (
          <p className={styles.exam}>
            <Link href="/academic#exams">{data.nextExam.title}{' '}<Figures>{data.nextExam.countdown}</Figures></Link>
          </p>
        ) : null}
        {week.truncated ? <p className={styles.meta}>A very busy fortnight: some records were not counted.</p> : null}
      </header>

      {notice ? <p className={notice.tone === 'error' ? page.errorNotice : page.notice} role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.text}</p> : null}
      {data.hasLoadError ? <p className={page.errorNotice} role="alert">Some of your records could not be loaded. Refresh the page to try again.</p> : null}

      <FocusPanel task={focusTask} today={data.today} timeZone={data.timeZone} />
      <div className={styles.columns}>
        <TasksPanel tasks={nextTasks} today={data.today} timeZone={data.timeZone} addOpen={notice?.tone === 'error'} />
        <HabitsPanel habits={data.todayHabits} logs={data.habitLogs} today={data.today} />
        <GoalsPanel goals={data.goals} />
      </div>

      <p className={styles.footer}>
        <Link className={styles.link} href="/analytics">See your last 12 weeks</Link>
      </p>
    </div>
  )
}
