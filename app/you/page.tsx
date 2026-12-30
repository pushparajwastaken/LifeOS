import type { Metadata } from 'next'
import { AppShell } from '@/components/layout/app-shell'
import { getStudyInsights } from '@/features/analytics/study-service'
import { YouPage } from '@/features/you/components/you-page'
import { getPageSession } from '@/lib/page-session'

export const metadata: Metadata = {
  title: 'You',
  description: 'Your study time this week, your friends, more tools and settings.',
}

export default async function Page() {
  const session = await getPageSession()
  const study = await getStudyInsights(session.supabase, session.userId, session.timeZone, {}).catch(() => null)
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <YouPage userName={session.userName} userEmail={session.userEmail} pace={study?.pace ?? null} />
    </AppShell>
  )
}
