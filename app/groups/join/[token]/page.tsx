import type { Metadata } from 'next'
import { AppShell } from '@/components/layout/app-shell'
import { Invitation } from '@/features/groups/components/invitation'
import { getInvitation } from '@/features/groups/group-service'
import { getPageSession } from '@/lib/page-session'

export const metadata: Metadata = {
  title: 'Group invitation',
  description: 'An invitation to a LifeOS study group.',
  robots: { index: false, follow: false },
}

type PageProps = { params: Promise<{ token: string }>; searchParams: Promise<{ notice?: string | string[] }> }

export default async function InvitationPage({ params, searchParams }: PageProps) {
  const [{ token }, search, session] = await Promise.all([params, searchParams, getPageSession()])
  const { group, profile } = await getInvitation(session.supabase, session.userId, token)
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <Invitation token={token} group={group} profile={profile} notice={Array.isArray(search.notice) ? search.notice[0] : search.notice} />
    </AppShell>
  )
}
