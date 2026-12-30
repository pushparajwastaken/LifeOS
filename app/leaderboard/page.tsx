import type { Metadata } from 'next'
import { AppShell } from '@/components/layout/app-shell'
import { LeaderboardBoard } from '@/features/leaderboard/components/leaderboard-board'
import { parseKind, parsePeriod } from '@/features/leaderboard/leaderboard-domain'
import { getLeaderboard } from '@/features/leaderboard/leaderboard-service'
import { getSharingProfile } from '@/features/settings/settings-service'
import { getPageSession } from '@/lib/page-session'

export const metadata: Metadata = {
  title: 'Leaderboard',
  description: 'Timed focus of the people who chose to take part, by day, week, month and year.',
}

type PageProps = { searchParams: Promise<{ period?: string | string[]; kind?: string | string[] }> }

export default async function LeaderboardPage({ searchParams }: PageProps) {
  const [params, session] = await Promise.all([searchParams, getPageSession()])
  const period = parsePeriod(params.period)
  const kind = parseKind(params.kind)
  const [board, sharing] = await Promise.all([
    getLeaderboard(session.supabase, period, kind),
    getSharingProfile(session.supabase, session.userId),
  ])
  return (
    <AppShell userName={session.userName} userEmail={session.userEmail} layout={session.layout}>
      <LeaderboardBoard board={board} period={period} kind={kind} sharing={sharing?.onLeaderboard ?? false} now={new Date()} timeZone={session.timeZone} />
    </AppShell>
  )
}
