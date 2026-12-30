import type { Metadata } from 'next'
import { AppShell } from '@/components/layout/app-shell'
import { StudyInsights } from '@/features/analytics/components/study-insights'
import { getStudyInsights } from '@/features/analytics/study-service'
import { getPageSession } from '@/lib/page-session'

export const metadata: Metadata = {
  title: 'Study insights',
  description: 'When and how long you studied: by day, week, month and subject.',
}

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function StudyInsightsPage({ searchParams }: PageProps) {
  const [session, params] = await Promise.all([getPageSession(), searchParams])
  const data = await getStudyInsights(session.supabase, session.userId, session.timeZone, params)
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <StudyInsights data={data} />
    </AppShell>
  )
}
