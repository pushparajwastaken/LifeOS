import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AppShell } from '@/components/layout/app-shell'
import { DashboardOverview, type HomeNotice } from '@/features/dashboard/components/dashboard-overview'
import { getDashboardData } from '@/features/dashboard/dashboard-service'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  // The root layout's "%s | LifeOS" template does not reach the page beside it.
  title: { absolute: 'Home | LifeOS' },
  description: 'What to do now, what comes next, and today’s habits.',
}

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
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [data, params] = await Promise.all([
    getDashboardData(supabase, user.id),
    searchParams,
  ])
  const rawNotice = Array.isArray(params.notice) ? params.notice[0] : params.notice
  const metadataName = user.user_metadata?.display_name
  const fallbackName = typeof metadataName === 'string' && metadataName.trim()
    ? metadataName.trim()
    : 'Your space'
  const userName = data.profileName && data.profileName !== 'Your space'
    ? data.profileName
    : fallbackName

  return (
    <AppShell userName={userName} userEmail={user.email ?? ''}>
      <DashboardOverview data={data} userName={userName} notice={rawNotice && Object.hasOwn(noticeMessages, rawNotice) ? noticeMessages[rawNotice] : undefined} />
    </AppShell>
  )
}
