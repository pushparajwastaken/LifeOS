import { pageMetadata } from '@/lib/page-metadata'
import { AppShell } from '@/components/layout/app-shell'
import { getSubjectOptions } from '@/features/academic/subject-options'
import { getLocalDateKey } from '@/features/habits/habit-domain'
import { TasksPage } from '@/features/tasks/components/tasks-page'
import { parseTaskFilters } from '@/features/tasks/task-domain'
import { getTasksPageData } from '@/features/tasks/task-service'
import { getPageSession } from '@/lib/page-session'

export const generateMetadata = pageMetadata('/tasks', {
  title: 'Tasks',
  description: 'Every task in one place: due dates, priorities, search and an honest history of what got done.',
})

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

export default async function TasksRoute({ searchParams }: PageProps) {
  const [session, params] = await Promise.all([getPageSession(), searchParams])
  const filters = parseTaskFilters({ view: first(params.view), pillar: first(params.pillar), q: first(params.q) })
  const [data, subjects] = await Promise.all([
    getTasksPageData(session.supabase, session.userId, filters, session.timeZone),
    getSubjectOptions(session.supabase, session.userId),
  ])
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <TasksPage data={data} subjects={subjects} newSubjectId={first(params.subject)} filters={filters} today={getLocalDateKey(new Date(), session.timeZone)} timeZone={session.timeZone} notice={first(params.notice)} />
    </AppShell>
  )
}
