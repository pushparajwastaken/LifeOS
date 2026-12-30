import type { Metadata } from 'next'
import { AppShell } from '@/components/layout/app-shell'
import { ToolsPage } from '@/features/you/components/tools-page'
import { getToolsInUse } from '@/features/you/you-service'
import { getPageSession } from '@/lib/page-session'

export const metadata: Metadata = {
  title: 'More tools',
  description: 'Goals, notes, habits, reading, library, fitness, projects, speaking and side quests.',
}

export default async function Page() {
  const session = await getPageSession()
  // Which tools are in use only changes the order, so the page works without it.
  const used = await getToolsInUse(session.supabase, session.userId).catch(() => new Set<string>())
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <ToolsPage used={used} />
    </AppShell>
  )
}
