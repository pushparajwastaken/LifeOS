import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AppShell } from '@/components/layout/app-shell'
import { PublicProfileView } from '@/features/leaderboard/components/public-profile'
import { getPublicProfile } from '@/features/leaderboard/leaderboard-service'
import { getPageSession } from '@/lib/page-session'

// The same title for every address, so it never says whether a hidden profile exists.
export const metadata: Metadata = {
  title: 'Profile',
  description: 'Focus time and places on the leaderboard.',
}

type PageProps = { params: Promise<{ profileId: string }> }

export default async function ProfilePage({ params }: PageProps) {
  const [{ profileId }, session] = await Promise.all([params, getPageSession()])
  const profile = await getPublicProfile(session.supabase, profileId)
  if (!profile) notFound()
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <PublicProfileView profile={profile} />
    </AppShell>
  )
}
