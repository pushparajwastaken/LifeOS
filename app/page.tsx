import { pageMetadata } from '@/lib/page-metadata'
import { AppShell } from '@/components/layout/app-shell'
import { DashboardOverview, type HomeNotice } from '@/features/dashboard/components/dashboard-overview'
import { getDashboardData } from '@/features/dashboard/dashboard-service'
import { FirstVisit } from '@/features/today/components/first-visit'
import { TodayView } from '@/features/today/components/today-view'
import { isFirstVisit } from '@/features/today/suggestion-domain'
import { getSuggestion, getTodayData, hasAnyRecords } from '@/features/today/today-service'
import { getPageSession } from '@/lib/page-session'

export const generateMetadata = pageMetadata('/', {
  // The root layout's "%s | LifeOS" template does not reach the page beside it.
  title: { absolute: 'Home | LifeOS' },
  description: 'What to do now, what comes next, and today’s habits.',
})

const noticeMessages: Record<string, HomeNotice> = {
  'task-added': { text: 'Your task was added to the queue.', tone: 'info' },
  'task-completed': { text: 'Task marked complete.', tone: 'info' },
  'task-completed-repeat': { text: 'Task marked complete. The next one has been added.', tone: 'info' },
  'task-complete-repeat-failed': { text: 'Task marked complete, but the next one could not be created. Add it again if you still need it.', tone: 'error' },
  'task-unchanged': { text: 'That task had already changed, so nothing was updated. Refresh to see its current state.', tone: 'error' },
  'habit-created': { text: 'Your new habit is ready for a check-in.', tone: 'info' },
  'habit-saved': { text: 'Today’s habit check-in was saved.', tone: 'info' },
  'habit-cleared': { text: 'Today’s habit check-in was cleared.', tone: 'info' },
  'input-required': { text: 'Check the form details and try again.', tone: 'error' },
  'record-not-found': { text: 'That record could not be updated. Refresh and try again.', tone: 'error' },
  'save-failed': { text: 'That change could not be saved. Please try again.', tone: 'error' },
}

type PageProps = {
  searchParams: Promise<{ notice?: string | string[] }>
}

export default async function Page({ searchParams }: PageProps) {
  const [session, params] = await Promise.all([getPageSession(), searchParams])
  const { supabase, userId, userName, timeZone } = session
  const rawNotice = Array.isArray(params.notice) ? params.notice[0] : params.notice
  const notice = rawNotice && Object.hasOwn(noticeMessages, rawNotice) ? noticeMessages[rawNotice] : undefined

  if (session.layout === 'classic') {
    return (
      <AppShell userName={userName} userEmail={session.userEmail} layout={session.layout}>
        <DashboardOverview data={await getDashboardData(supabase, userId, timeZone)} userName={userName} notice={notice} />
      </AppShell>
    )
  }

  const { preferences } = session
  const firstVisit = !preferences.welcomed && isFirstVisit({ preferences, hasRecords: await hasAnyRecords(supabase, userId) })
  const [data, suggestion] = firstVisit
    ? [null, null]
    : await Promise.all([getTodayData(supabase, userId, timeZone), getSuggestion(supabase, userId, preferences.dismissed)])
  return (
    <AppShell userName={userName} userEmail={session.userEmail} layout={session.layout} bare={firstVisit}>
      {data
        ? <TodayView data={data} notice={notice} suggestion={suggestion} />
        : <FirstVisit userEmail={session.userEmail} problem={notice?.tone === 'error' ? notice.text : undefined} />}
    </AppShell>
  )
}
