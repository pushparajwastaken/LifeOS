import Link from 'next/link'
import { formatMinutes } from '@/features/analytics/analytics-domain'
import { FocusPanel, GoalsPanel, HabitsPanel, TasksPanel } from '@/features/dashboard/components/dashboard-panels'
import type { DashboardData } from '@/features/dashboard/dashboard-service'
import { firstName, greetingFor } from '@/features/dashboard/home-greeting'
import { plural } from '@/features/pillars/pillar-domain'
import { StatLine } from '@/components/ui/stat-line'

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
  const focusTask = data.tasks[0]
  const nextTasks = (focusTask ? data.tasks.filter((task) => task.id !== focusTask.id) : data.tasks).slice(0, 3)
  const name = firstName(userName)
  const week = data.week

  return (
    <div className="home">
      <header className="home-header">
        <h1>{greetingFor(new Date(), data.timeZone)}{name ? <>, <span className="home-name">{name}</span></> : null}</h1>
        <StatLine
          parts={[
            data.dateLabel.toLowerCase(),
            `this week: ${plural(week.tasksCompleted.thisWeek, 'task')} done`,
            plural(week.workouts.thisWeek, 'workout'),
            `${formatMinutes(week.learningMinutes.thisWeek)} learning`,
          ]}
        />
        {week.truncated ? <p className="home-faint">A very busy fortnight: some records were not counted.</p> : null}
      </header>

      {notice ? <p className={`home-notice${notice.tone === 'error' ? ' home-notice-error' : ''}`} role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.text}</p> : null}
      {data.hasLoadError ? <p className="home-notice home-notice-error" role="alert">Some of your records could not be loaded. Refresh the page to try again.</p> : null}

      <FocusPanel task={focusTask} today={data.today} timeZone={data.timeZone} />
      <HabitsPanel habits={data.todayHabits} logs={data.habitLogs} today={data.today} />
      <TasksPanel tasks={nextTasks} today={data.today} timeZone={data.timeZone} addOpen={notice?.tone === 'error'} />
      <GoalsPanel goals={data.goals} />

      <p className="home-faint home-footer"><Link href="/planner">plan your day</Link> · <Link href="/analytics">patterns over 12 weeks</Link></p>
    </div>
  )
}
