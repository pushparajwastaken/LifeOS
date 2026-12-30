import type { Metadata } from 'next'
import { AppShell } from '@/components/layout/app-shell'
import { GroupsList } from '@/features/groups/components/groups-list'
import { getMyGroups, getSharingProfile } from '@/features/groups/group-service'
import { getPageSession } from '@/lib/page-session'

export const metadata: Metadata = {
  title: 'Study groups',
  description: 'Small groups that see each other’s focus time.',
}

type PageProps = { searchParams: Promise<{ notice?: string | string[] }> }

export default async function GroupsPage({ searchParams }: PageProps) {
  const [session, params] = await Promise.all([getPageSession(), searchParams])
  const [groups, profile] = await Promise.all([getMyGroups(session.supabase), getSharingProfile(session.supabase, session.userId)])
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <GroupsList groups={groups} hasName={profile !== null} notice={Array.isArray(params.notice) ? params.notice[0] : params.notice} />
    </AppShell>
  )
}
